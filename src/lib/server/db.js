import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import mysql from 'mysql2/promise'
import { CATEGORIES, MATERIALS } from './catalog.js'

const DATA_DIR = process.env.DB_DATA_DIR
  ? path.resolve(process.env.DB_DATA_DIR)
  : path.resolve(process.cwd(), 'data')
const SQLITE_PATH = path.join(DATA_DIR, 'atelier_wall.db')

let sqliteDb = null
let mysqlPool = null
let storageMode = 'sqlite'
let dbName = 'atelier_wall.db'

const SQLITE_MIGRATIONS = [
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    tagline TEXT NOT NULL,
    description TEXT NOT NULL,
    subcategories_json TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS material_catalog (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL,
    subcategory TEXT NOT NULL,
    material_name TEXT NOT NULL,
    material_type TEXT NOT NULL,
    finish_type TEXT NOT NULL,
    color TEXT NOT NULL,
    texture_type TEXT NOT NULL,
    design_style TEXT NOT NULL,
    dimensions TEXT,
    price_tier TEXT DEFAULT 'Premium',
    reference_image TEXT,
    material_properties TEXT NOT NULL,
    featured INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS wall_projects (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    room_label TEXT,
    original_image TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'uploaded',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS wall_analysis (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    analysis_json TEXT NOT NULL,
    segmentation_mask TEXT,
    walls_json TEXT NOT NULL,
    exclusions_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'analyzed',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS design_generations (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    material_id TEXT NOT NULL,
    generated_image TEXT NOT NULL,
    generation_provider TEXT NOT NULL DEFAULT 'gemini',
    model_name TEXT,
    variation TEXT DEFAULT 'natural',
    status TEXT NOT NULL DEFAULT 'completed',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS favorites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    material_id TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (session_id, material_id)
  )`,
  `CREATE TABLE IF NOT EXISTS visualizations (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    material_id TEXT NOT NULL,
    engine_mode TEXT NOT NULL DEFAULT 'gemini',
    wall_quad TEXT NOT NULL,
    variation_config TEXT NOT NULL,
    room_label TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS ai_usage_stats (
    metric_key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS room_projects (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    room_name TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS room_walls (
    id TEXT PRIMARY KEY,
    room_project_id TEXT NOT NULL,
    wall_name TEXT NOT NULL,
    original_image TEXT NOT NULL,
    image_hash TEXT,
    analysis_id TEXT,
    walls_json TEXT NOT NULL DEFAULT '[]',
    exclusions_json TEXT NOT NULL DEFAULT '[]',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_project_id) REFERENCES room_projects(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS wall_designs (
    id TEXT PRIMARY KEY,
    wall_id TEXT NOT NULL UNIQUE,
    material_id TEXT,
    grid_rows INTEGER NOT NULL DEFAULT 4,
    grid_columns INTEGER NOT NULL DEFAULT 8,
    grout_gap INTEGER NOT NULL DEFAULT 3,
    tile_width_mm INTEGER NOT NULL DEFAULT 600,
    tile_height_mm INTEGER NOT NULL DEFAULT 1200,
    grid_mode TEXT NOT NULL DEFAULT 'custom',
    show_grid INTEGER NOT NULL DEFAULT 1,
    show_grid_lines INTEGER NOT NULL DEFAULT 1,
    texture_scale REAL NOT NULL DEFAULT 1.0,
    texture_rotation REAL NOT NULL DEFAULT 0.0,
    variation TEXT NOT NULL DEFAULT 'natural',
    saved_preview TEXT,
    design_status TEXT NOT NULL DEFAULT 'draft',
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (wall_id) REFERENCES room_walls(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS custom_materials (
    id TEXT PRIMARY KEY,
    room_project_id TEXT NOT NULL,
    name TEXT NOT NULL,
    material_type TEXT NOT NULL DEFAULT 'Custom Design',
    reference_image TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (room_project_id) REFERENCES room_projects(id) ON DELETE CASCADE
  )`,
]

function ensureColumn(db, table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all()
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

function runAdditiveMigrations(db) {
  ensureColumn(db, 'wall_projects', 'image_hash', 'TEXT')
  ensureColumn(db, 'wall_projects', 'selected_material_id', 'TEXT')
  ensureColumn(db, 'wall_projects', 'final_saved_image', 'TEXT')
  ensureColumn(db, 'wall_analysis', 'ai_provider', "TEXT DEFAULT 'gemini'")
  ensureColumn(db, 'wall_analysis', 'ai_model', 'TEXT')
  ensureColumn(db, 'wall_analysis', 'perspective_info', 'TEXT')
  ensureColumn(db, 'room_projects', 'room_width_m', 'REAL DEFAULT 4.8')
  ensureColumn(db, 'room_projects', 'room_depth_m', 'REAL DEFAULT 4.2')
  ensureColumn(db, 'room_projects', 'room_height_m', 'REAL DEFAULT 2.9')
  ensureColumn(db, 'room_projects', 'camera_preset', "TEXT DEFAULT 'perspective'")
  ensureColumn(db, 'room_walls', 'wall_slot', "TEXT DEFAULT 'front'")
  ensureColumn(db, 'room_walls', 'scan_json', 'TEXT')
  ensureColumn(db, 'room_walls', 'scan_status', "TEXT DEFAULT 'unscanned'")
  ensureColumn(db, 'room_walls', 'segmentation_mask', 'TEXT')
  ensureColumn(db, 'room_walls', 'ai_generated_preview', 'TEXT')
  ensureColumn(db, 'wall_designs', 'texture_offset_x', 'REAL DEFAULT 0.0')
  ensureColumn(db, 'wall_designs', 'texture_offset_y', 'REAL DEFAULT 0.0')
  ensureColumn(db, 'wall_designs', 'texture_brightness', 'REAL DEFAULT 1.0')
  ensureColumn(db, 'wall_designs', 'texture_repeat', 'INTEGER DEFAULT 1')
  ensureColumn(db, 'wall_designs', 'grout_color', "TEXT DEFAULT '#DCD5CA'")
  ensureColumn(db, 'wall_designs', 'grout_opacity', 'REAL DEFAULT 0.85')
  ensureColumn(db, 'wall_designs', 'grout_style', "TEXT DEFAULT 'solid'")
  ensureColumn(db, 'wall_designs', 'tile_pattern', "TEXT DEFAULT 'straight'")
  ensureColumn(db, 'wall_designs', 'wall_width_mm', 'INTEGER DEFAULT 3600')
  ensureColumn(db, 'wall_designs', 'wall_height_mm', 'INTEGER DEFAULT 2700')
  ensureColumn(db, 'wall_designs', 'has_wall_measurements', 'INTEGER DEFAULT 0')
  ensureColumn(db, 'wall_designs', 'surface_type', "TEXT DEFAULT 'wall'")
  ensureColumn(db, 'wall_designs', 'layout_mode', "TEXT DEFAULT 'auto'")
  ensureColumn(db, 'wall_designs', 'material_type', 'TEXT')
  ensureColumn(db, 'wall_designs', 'orientation', "TEXT DEFAULT 'horizontal'")
  ensureColumn(db, 'wall_designs', 'slab_width_mm', 'INTEGER DEFAULT 1600')
  ensureColumn(db, 'wall_designs', 'slab_height_mm', 'INTEGER DEFAULT 3200')
  ensureColumn(db, 'wall_designs', 'panel_gap_mm', 'INTEGER DEFAULT 4')
  ensureColumn(db, 'wall_designs', 'slab_mode', "TEXT DEFAULT 'full_slab'")
  db.exec('CREATE INDEX IF NOT EXISTS idx_wall_projects_hash ON wall_projects(image_hash)')

  const initStat = db.prepare('INSERT OR IGNORE INTO ai_usage_stats (metric_key, count) VALUES (?, 0)')
  initStat.run('total_analysis_requests')
  initStat.run('cached_analysis_reuse_count')
  initStat.run('image_generation_requests')
}

function seedCatalogSqlite(db) {
  const insertCat = db.prepare(`
    INSERT OR IGNORE INTO categories (id, code, name, tagline, description, subcategories_json, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  CATEGORIES.forEach((cat, idx) => {
    insertCat.run(
      cat.id,
      cat.code,
      cat.name,
      cat.tagline,
      cat.description,
      JSON.stringify(cat.subcategories),
      idx
    )
  })

  const insertMat = db.prepare(`
    INSERT OR IGNORE INTO material_catalog (
      id, category_id, subcategory, material_name, material_type, finish_type,
      color, texture_type, design_style, dimensions, price_tier, reference_image,
      material_properties, featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  MATERIALS.forEach((mat) => {
    insertMat.run(
      mat.id,
      mat.categoryId,
      mat.subcategory,
      mat.name,
      mat.materialType,
      mat.finishType,
      mat.color,
      mat.textureType,
      mat.designStyle,
      mat.dimensions || null,
      mat.priceTier || 'Premium',
      null,
      JSON.stringify(mat.patternConfig),
      mat.featured ? 1 : 0
    )
  })
}

export async function ensureDbReady() {
  if (sqliteDb || mysqlPool) {
    return { mode: storageMode, dbName }
  }
  const g = globalThis
  if (!g.__atelierDbInitPromise) {
    g.__atelierDbInitPromise = initDatabase().catch((err) => {
      g.__atelierDbInitPromise = null
      throw err
    })
  }
  return g.__atelierDbInitPromise
}

export async function initDatabase() {
  const host = process.env.MYSQL_HOST
  const url = process.env.MYSQL_URL

  if (host || url) {
    try {
      mysqlPool = url
        ? mysql.createPool(url)
        : mysql.createPool({
            host,
            port: Number(process.env.MYSQL_PORT || 3306),
            user: process.env.MYSQL_USER || 'root',
            password: process.env.MYSQL_PASSWORD || '',
            database: process.env.MYSQL_DATABASE || 'atelier_wall',
            waitForConnections: true,
            connectionLimit: 10,
          })
      await mysqlPool.query('SELECT 1')
      storageMode = 'mysql'
      dbName = process.env.MYSQL_DATABASE || 'atelier_wall'
      return { mode: storageMode, dbName }
    } catch (err) {
      console.warn('[DB] MySQL unavailable, using persistent SQLite:', err.message)
      mysqlPool = null
    }
  }

  fs.mkdirSync(DATA_DIR, { recursive: true })
  sqliteDb = new DatabaseSync(SQLITE_PATH)
  sqliteDb.exec('PRAGMA journal_mode = WAL;')
  sqliteDb.exec('PRAGMA foreign_keys = ON;')
  for (const ddl of SQLITE_MIGRATIONS) {
    sqliteDb.exec(ddl)
  }
  runAdditiveMigrations(sqliteDb)
  seedCatalogSqlite(sqliteDb)
  storageMode = 'sqlite'
  dbName = SQLITE_PATH
  return { mode: storageMode, dbName }
}

export function getDatabaseInfo() {
  return { mode: storageMode, dbName }
}

export async function getAllCategoriesFromDb() {
  if (sqliteDb) {
    const rows = sqliteDb.prepare('SELECT * FROM categories ORDER BY sort_order ASC').all()
    const counts = sqliteDb
      .prepare('SELECT category_id, COUNT(*) AS cnt FROM material_catalog GROUP BY category_id')
      .all()
    const countMap = new Map(counts.map((c) => [c.category_id, c.cnt]))
    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      tagline: r.tagline,
      description: r.description,
      subcategories: JSON.parse(r.subcategories_json || '[]'),
      designCount: countMap.get(r.id) || 0,
    }))
  }
  return CATEGORIES.map((cat) => ({
    ...cat,
    designCount: MATERIALS.filter((m) => m.categoryId === cat.id).length,
  }))
}

export async function getAllMaterialsFromDb() {
  if (sqliteDb) {
    const rows = sqliteDb.prepare('SELECT * FROM material_catalog').all()
    return rows.map((r) => ({
      id: r.id,
      categoryId: r.category_id,
      subcategory: r.subcategory,
      name: r.material_name,
      materialType: r.material_type,
      finishType: r.finish_type,
      color: r.color,
      textureType: r.texture_type,
      designStyle: r.design_style,
      dimensions: r.dimensions,
      priceTier: r.price_tier,
      referenceImage: r.reference_image,
      featured: Boolean(r.featured),
      patternConfig: JSON.parse(r.material_properties || '{}'),
    }))
  }
  return MATERIALS
}

export async function getMaterialByIdFromDb(id) {
  const all = await getAllMaterialsFromDb()
  return all.find((m) => m.id === id) || null
}

export async function createWallProject({
  id,
  sessionId,
  roomLabel,
  originalImage,
  imageHash = null,
  status = 'uploaded',
}) {
  if (sqliteDb) {
    sqliteDb
      .prepare(
        `INSERT INTO wall_projects (id, session_id, room_label, original_image, image_hash, status)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, sessionId, roomLabel || 'Room Photograph', originalImage, imageHash, status)
  }
  return { id, sessionId, roomLabel, originalImage, imageHash, status }
}

export async function findAnalyzedProjectByHash(imageHash) {
  if (!sqliteDb || !imageHash) return null
  const project = sqliteDb
    .prepare(
      `SELECT * FROM wall_projects
       WHERE image_hash = ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(imageHash)
  if (project) {
    const latestAnalysis = sqliteDb
      .prepare(
        `SELECT * FROM wall_analysis
         WHERE project_id = ? AND status IN ('analyzed', 'segmented')
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(project.id)
    if (latestAnalysis) {
      return {
        project,
        analysisRecord: {
          ...latestAnalysis,
          analysis: JSON.parse(latestAnalysis.analysis_json || '{}'),
          walls: JSON.parse(latestAnalysis.walls_json || '[]'),
          exclusions: JSON.parse(latestAnalysis.exclusions_json || '[]'),
        },
      }
    }
  }

  // Fallback shared cache: check room_walls for any already-completed valid AI scan with this exact image hash
  const roomWall = sqliteDb
    .prepare(
      `SELECT * FROM room_walls
       WHERE image_hash = ?
         AND scan_status IN ('scan_completed', 'cached_scan_reused', 'scanned', 'cached')
         AND length(walls_json) > 5
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(imageHash)
  if (!roomWall) return null
  const parsedWalls = JSON.parse(roomWall.walls_json || '[]')
  if (!Array.isArray(parsedWalls) || parsedWalls.length === 0) return null
  return {
    project: { id: roomWall.room_project_id, image_hash: imageHash },
    analysisRecord: {
      id: roomWall.analysis_id || roomWall.id,
      ai_provider: 'gemini',
      ai_model: process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3.5-flash',
      analysis: roomWall.scan_json ? JSON.parse(roomWall.scan_json) : { walls: parsedWalls },
      walls: parsedWalls,
      exclusions: JSON.parse(roomWall.exclusions_json || '[]'),
    },
  }
}

export async function updateWallProjectStatus(id, status) {
  if (sqliteDb) {
    sqliteDb.prepare('UPDATE wall_projects SET status = ? WHERE id = ?').run(status, id)
  }
}

export async function saveWallAnalysis({
  id,
  projectId,
  analysisJson,
  segmentationMask = null,
  wallsJson = [],
  exclusionsJson = [],
  aiProvider = 'gemini',
  aiModel = null,
  perspectiveInfo = null,
  status = 'analyzed',
}) {
  if (sqliteDb) {
    sqliteDb
      .prepare(
        `INSERT INTO wall_analysis (
          id, project_id, analysis_json, segmentation_mask, walls_json, exclusions_json,
          ai_provider, ai_model, perspective_info, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        projectId,
        JSON.stringify(analysisJson || {}),
        segmentationMask,
        JSON.stringify(wallsJson),
        JSON.stringify(exclusionsJson),
        aiProvider,
        aiModel,
        perspectiveInfo,
        status
      )
    sqliteDb.prepare('UPDATE wall_projects SET status = ? WHERE id = ?').run(status, projectId)
  }
  return { id, projectId, status }
}

export async function saveFinalProjectDesign({
  id,
  projectId,
  materialId,
  finalSavedImage,
  provider = 'local-canvas',
  modelName = 'perspective-mapper',
  variation = 'natural',
}) {
  if (sqliteDb) {
    sqliteDb
      .prepare(
        `UPDATE wall_projects
         SET selected_material_id = ?, final_saved_image = ?, status = 'saved'
         WHERE id = ?`
      )
      .run(materialId, finalSavedImage, projectId)
    sqliteDb
      .prepare(
        `INSERT INTO design_generations (
          id, project_id, material_id, generated_image, generation_provider, model_name, variation, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'saved')`
      )
      .run(id, projectId, materialId, finalSavedImage, provider, modelName, variation)
  }
  return { id, projectId, materialId, provider, status: 'saved' }
}

export function incrementUsageStat(metricKey) {
  if (!sqliteDb) return
  sqliteDb
    .prepare(
      `INSERT INTO ai_usage_stats (metric_key, count) VALUES (?, 1)
       ON CONFLICT(metric_key) DO UPDATE SET count = count + 1`
    )
    .run(metricKey)
}

export function getUsageStats() {
  if (!sqliteDb) {
    return {
      totalAnalysisRequests: 0,
      successfulWallScans: 0,
      cachedAnalysisReuseCount: 0,
      failedWallScans: 0,
      localPreviewRenderCount: 0,
      imageGenerationRequests: 0,
    }
  }
  const rows = sqliteDb.prepare('SELECT metric_key, count FROM ai_usage_stats').all()
  const map = new Map(rows.map((r) => [r.metric_key, r.count]))
  return {
    totalAnalysisRequests: map.get('total_analysis_requests') || 0,
    successfulWallScans: map.get('successful_wall_scans') || 0,
    cachedAnalysisReuseCount: map.get('cached_analysis_reuse_count') || 0,
    failedWallScans: map.get('failed_wall_scans') || 0,
    localPreviewRenderCount: map.get('local_preview_render_count') || 0,
    imageGenerationRequests: map.get('image_generation_requests') || 0,
  }
}

export async function saveDesignGeneration({
  id,
  projectId,
  materialId,
  generatedImage,
  generationProvider = 'gemini',
  modelName = null,
  variation = 'natural',
  status = 'completed',
}) {
  if (sqliteDb) {
    sqliteDb
      .prepare(
        `INSERT INTO design_generations (
          id, project_id, material_id, generated_image, generation_provider, model_name, variation, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, projectId, materialId, generatedImage, generationProvider, modelName, variation, status)
    sqliteDb.prepare('UPDATE wall_projects SET status = ? WHERE id = ?').run('designed', projectId)
  }
  return { id, projectId, materialId, generationProvider, modelName, variation, status }
}

export async function getWallProjectWithDetails(projectId) {
  if (!sqliteDb) return null
  const project = sqliteDb.prepare('SELECT * FROM wall_projects WHERE id = ?').get(projectId)
  if (!project) return null
  const analyses = sqliteDb
    .prepare('SELECT * FROM wall_analysis WHERE project_id = ? ORDER BY created_at DESC')
    .all(projectId)
    .map((a) => ({
      ...a,
      analysis: JSON.parse(a.analysis_json || '{}'),
      walls: JSON.parse(a.walls_json || '[]'),
      exclusions: JSON.parse(a.exclusions_json || '[]'),
    }))
  const generations = sqliteDb
    .prepare('SELECT * FROM design_generations WHERE project_id = ? ORDER BY created_at DESC')
    .all(projectId)
  return { ...project, analyses, generations }
}

export async function getDesignGenerationById(id) {
  if (!sqliteDb) return null
  return sqliteDb.prepare('SELECT * FROM design_generations WHERE id = ?').get(id) || null
}

export async function getFavorites(sessionId) {
  if (sqliteDb) {
    const rows = sqliteDb
      .prepare('SELECT material_id FROM favorites WHERE session_id = ? ORDER BY created_at DESC')
      .all(sessionId)
    return rows.map((r) => r.material_id)
  }
  return []
}

export async function toggleFavorite(sessionId, materialId) {
  if (sqliteDb) {
    const existing = sqliteDb
      .prepare('SELECT id FROM favorites WHERE session_id = ? AND material_id = ?')
      .get(sessionId, materialId)
    if (existing) {
      sqliteDb
        .prepare('DELETE FROM favorites WHERE session_id = ? AND material_id = ?')
        .run(sessionId, materialId)
    } else {
      sqliteDb
        .prepare('INSERT INTO favorites (session_id, material_id) VALUES (?, ?)')
        .run(sessionId, materialId)
    }
    return getFavorites(sessionId)
  }
  return []
}

export async function saveShareRecord(record) {
  if (sqliteDb) {
    sqliteDb
      .prepare(
        `INSERT INTO visualizations (id, session_id, material_id, engine_mode, wall_quad, variation_config, room_label)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.id,
        record.sessionId,
        record.materialId,
        record.engineMode,
        JSON.stringify(record.wallQuad),
        JSON.stringify(record.variationConfig),
        record.roomLabel || null
      )
  }
  return record
}

export async function getShareRecord(id) {
  if (sqliteDb) {
    return sqliteDb.prepare('SELECT * FROM visualizations WHERE id = ?').get(id) || null
  }
  return null
}

// --- MULTI-WALL ROOM PROJECT REPOSITORY ---

export function createRoomProject({ id, sessionId, roomName }) {
  if (!sqliteDb) return null
  sqliteDb
    .prepare(
      `INSERT INTO room_projects (id, session_id, room_name) VALUES (?, ?, ?)`
    )
    .run(id, sessionId, roomName || 'Untitled Room')
  return getRoomProjectWithWalls(id)
}

export function listRoomProjects(sessionId) {
  if (!sqliteDb) return []
  const rooms = sqliteDb
    .prepare(
      `SELECT r.*, COUNT(w.id) AS wall_count
       FROM room_projects r
       LEFT JOIN room_walls w ON w.room_project_id = r.id
       WHERE r.session_id = ?
       GROUP BY r.id
       ORDER BY r.updated_at DESC`
    )
    .all(sessionId)
  return rooms
}

export function renameRoomProject(id, roomName, dims = {}) {
  if (!sqliteDb) return null
  const cur = sqliteDb.prepare('SELECT * FROM room_projects WHERE id = ?').get(id)
  if (!cur) return null
  sqliteDb
    .prepare(
      `UPDATE room_projects
       SET room_name = ?, room_width_m = ?, room_depth_m = ?, room_height_m = ?,
           camera_preset = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    )
    .run(
      roomName || cur.room_name,
      dims.roomWidthM ?? cur.room_width_m ?? 4.8,
      dims.roomDepthM ?? cur.room_depth_m ?? 4.2,
      dims.roomHeightM ?? cur.room_height_m ?? 2.9,
      dims.cameraPreset ?? cur.camera_preset ?? 'perspective',
      id
    )
  return getRoomProjectWithWalls(id)
}

export function addWallToRoom({
  wallId,
  designId,
  roomProjectId,
  wallName,
  wallSlot = null,
  originalImage,
  imageHash = null,
  analysisId = null,
  wallsJson = [],
  exclusionsJson = [],
  materialId = null,
}) {
  if (!sqliteDb) return null
  const countRow = sqliteDb
    .prepare('SELECT COUNT(*) AS cnt FROM room_walls WHERE room_project_id = ?')
    .get(roomProjectId)
  const sortOrder = countRow?.cnt || 0
  const defaultSlots = ['front', 'left', 'right', 'back']
  const assignedSlot = wallSlot || defaultSlots[sortOrder % 4]

  sqliteDb
    .prepare(
      `INSERT INTO room_walls (
        id, room_project_id, wall_name, wall_slot, original_image, image_hash, analysis_id,
        walls_json, exclusions_json, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      wallId,
      roomProjectId,
      wallName || `Wall ${String(sortOrder + 1).padStart(2, '0')}`,
      assignedSlot,
      originalImage,
      imageHash,
      analysisId,
      JSON.stringify(wallsJson),
      JSON.stringify(exclusionsJson),
      sortOrder
    )

  sqliteDb
    .prepare(
      `INSERT INTO wall_designs (id, wall_id, material_id, design_status)
       VALUES (?, ?, ?, ?)`
    )
    .run(designId, wallId, materialId, materialId ? 'designed' : 'draft')

  sqliteDb
    .prepare(`UPDATE room_projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .run(roomProjectId)

  return getRoomWallById(wallId)
}

export function getRoomWallById(wallId) {
  if (!sqliteDb) return null
  const row = sqliteDb
    .prepare(
      `SELECT w.*,
        d.id AS design_id, d.material_id, d.grid_rows, d.grid_columns, d.grout_gap,
        d.tile_width_mm, d.tile_height_mm, d.wall_width_mm, d.wall_height_mm, d.has_wall_measurements,
        d.grout_color, d.grout_opacity, d.grout_style, d.tile_pattern,
        d.grid_mode, d.show_grid, d.show_grid_lines,
        d.texture_scale, d.texture_rotation, d.texture_offset_x, d.texture_offset_y,
        d.texture_brightness, d.texture_repeat, d.variation, d.saved_preview, d.design_status,
        d.surface_type, d.layout_mode, d.material_type, d.orientation,
        d.slab_width_mm, d.slab_height_mm, d.panel_gap_mm, d.slab_mode, d.updated_at AS design_updated_at
       FROM room_walls w
       LEFT JOIN wall_designs d ON d.wall_id = w.id
       WHERE w.id = ?`
    )
    .get(wallId)
  if (!row) return null
  return formatRoomWallRow(row)
}

function formatRoomWallRow(r) {
  return {
    id: r.id,
    roomProjectId: r.room_project_id,
    wallName: r.wall_name,
    wallSlot: r.wall_slot || 'front',
    originalImage: r.original_image,
    imageHash: r.image_hash,
    analysisId: r.analysis_id,
    walls: JSON.parse(r.walls_json || '[]'),
    exclusions: JSON.parse(r.exclusions_json || '[]'),
    scan: r.scan_json ? JSON.parse(r.scan_json) : null,
    scanStatus: r.scan_status || 'unscanned',
    segmentationMask: r.segmentation_mask || null,
    aiGeneratedPreview: r.ai_generated_preview || null,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
    design: {
      id: r.design_id,
      materialId: r.material_id || null,
      gridRows: r.grid_rows ?? 4,
      gridColumns: r.grid_columns ?? 8,
      groutGap: r.grout_gap ?? 3,
      tileWidthMm: r.tile_width_mm ?? 600,
      tileHeightMm: r.tile_height_mm ?? 1200,
      wallWidthMm: r.wall_width_mm ?? 3600,
      wallHeightMm: r.wall_height_mm ?? 2700,
      hasWallMeasurements: Boolean(r.has_wall_measurements ?? 0),
      groutColor: r.grout_color || '#DCD5CA',
      groutOpacity: r.grout_opacity ?? 0.85,
      groutStyle: r.grout_style || 'solid',
      tilePattern: r.tile_pattern || 'straight',
      gridMode: r.grid_mode || 'custom',
      showGrid: Boolean(r.show_grid ?? 1),
      showGridLines: Boolean(r.show_grid_lines ?? 1),
      textureScale: r.texture_scale ?? 1.0,
      textureRotation: r.texture_rotation ?? 0.0,
      textureOffsetX: r.texture_offset_x ?? 0.0,
      textureOffsetY: r.texture_offset_y ?? 0.0,
      textureBrightness: r.texture_brightness ?? 1.0,
      textureRepeat: r.texture_repeat ?? 1,
      variation: r.variation || 'natural',
      savedPreview: r.saved_preview || null,
      designStatus: r.design_status || 'draft',
      surfaceType: r.surface_type || (r.wall_slot === 'floor' ? 'floor' : 'wall'),
      layoutMode: r.layout_mode || 'auto',
      materialType: r.material_type || null,
      orientation: r.orientation || 'horizontal',
      slabWidthMm: r.slab_width_mm ?? 1600,
      slabHeightMm: r.slab_height_mm ?? 3200,
      panelGapMm: r.panel_gap_mm ?? 4,
      slabMode: r.slab_mode || 'full_slab',
      updatedAt: r.design_updated_at || null,
    },
  }
}

export function getRoomProjectWithWalls(roomId) {
  if (!sqliteDb) return null
  const room = sqliteDb.prepare('SELECT * FROM room_projects WHERE id = ?').get(roomId)
  if (!room) return null
  const rows = sqliteDb
    .prepare(
      `SELECT w.*,
        d.id AS design_id, d.material_id, d.grid_rows, d.grid_columns, d.grout_gap,
        d.tile_width_mm, d.tile_height_mm, d.wall_width_mm, d.wall_height_mm, d.has_wall_measurements,
        d.grout_color, d.grout_opacity, d.grout_style, d.tile_pattern,
        d.grid_mode, d.show_grid, d.show_grid_lines,
        d.texture_scale, d.texture_rotation, d.texture_offset_x, d.texture_offset_y,
        d.texture_brightness, d.texture_repeat, d.variation, d.saved_preview, d.design_status,
        d.surface_type, d.layout_mode, d.material_type, d.orientation,
        d.slab_width_mm, d.slab_height_mm, d.panel_gap_mm, d.slab_mode, d.updated_at AS design_updated_at
       FROM room_walls w
       LEFT JOIN wall_designs d ON d.wall_id = w.id
       WHERE w.room_project_id = ?
       ORDER BY w.sort_order ASC, w.created_at ASC`
    )
    .all(roomId)
  return {
    id: room.id,
    sessionId: room.session_id,
    roomName: room.room_name,
    roomWidthM: room.room_width_m ?? 4.8,
    roomDepthM: room.room_depth_m ?? 4.2,
    roomHeightM: room.room_height_m ?? 2.9,
    cameraPreset: room.camera_preset || 'perspective',
    createdAt: room.created_at,
    updatedAt: room.updated_at,
    walls: rows.map(formatRoomWallRow),
    customMaterials: listCustomMaterialsForRoom(roomId),
  }
}

export function listCustomMaterialsForRoom(roomProjectId) {
  if (!sqliteDb) return []
  const rows = sqliteDb
    .prepare('SELECT * FROM custom_materials WHERE room_project_id = ? ORDER BY created_at DESC')
    .all(roomProjectId)
  return rows.map((r) => ({
    id: r.id,
    roomProjectId: r.room_project_id,
    categoryId: 'custom',
    subcategory: r.material_type,
    name: r.name,
    materialType: r.material_type,
    finishType: 'Custom',
    color: 'Custom',
    textureType: 'Custom',
    designStyle: 'Custom',
    referenceImage: r.reference_image,
    isCustom: true,
    patternConfig: {},
    createdAt: r.created_at,
  }))
}

export function addCustomMaterialToRoom({ id, roomProjectId, name, materialType, referenceImage }) {
  if (!sqliteDb) return null
  sqliteDb
    .prepare(
      `INSERT INTO custom_materials (id, room_project_id, name, material_type, reference_image)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(id, roomProjectId, name || 'Custom Design', materialType || 'Custom Design', referenceImage)
  return listCustomMaterialsForRoom(roomProjectId)
}

export function updateRoomWallAndDesign(wallId, patch = {}) {
  if (!sqliteDb) return null
  const existing = getRoomWallById(wallId)
  if (!existing) return null

  if (
    patch.wallName !== undefined ||
    patch.wallSlot !== undefined ||
    patch.originalImage !== undefined ||
    patch.imageHash !== undefined ||
    patch.analysisId !== undefined ||
    patch.walls !== undefined ||
    patch.exclusions !== undefined ||
    patch.scan !== undefined ||
    patch.scanStatus !== undefined ||
    patch.segmentationMask !== undefined ||
    patch.aiGeneratedPreview !== undefined
  ) {
    sqliteDb
      .prepare(
        `UPDATE room_walls
         SET wall_name = ?, wall_slot = ?, original_image = ?, image_hash = ?, analysis_id = ?,
             walls_json = ?, exclusions_json = ?, scan_json = ?, scan_status = ?,
             segmentation_mask = ?, ai_generated_preview = ?
         WHERE id = ?`
      )
      .run(
        patch.wallName ?? existing.wallName,
        patch.wallSlot ?? existing.wallSlot,
        patch.originalImage ?? existing.originalImage,
        patch.imageHash ?? existing.imageHash,
        patch.analysisId ?? existing.analysisId,
        JSON.stringify(patch.walls ?? existing.walls),
        JSON.stringify(patch.exclusions ?? existing.exclusions),
        patch.scan !== undefined ? JSON.stringify(patch.scan) : existing.scan ? JSON.stringify(existing.scan) : null,
        patch.scanStatus ?? existing.scanStatus,
        patch.segmentationMask !== undefined ? patch.segmentationMask : existing.segmentationMask,
        patch.aiGeneratedPreview !== undefined ? patch.aiGeneratedPreview : existing.aiGeneratedPreview,
        wallId
      )
  }

  const d = patch.design || {}
  const cur = existing.design
  sqliteDb
    .prepare(
      `UPDATE wall_designs
       SET material_id = ?, grid_rows = ?, grid_columns = ?, grout_gap = ?,
           tile_width_mm = ?, tile_height_mm = ?, wall_width_mm = ?, wall_height_mm = ?,
           has_wall_measurements = ?, grout_color = ?, grout_opacity = ?, grout_style = ?,
           tile_pattern = ?, grid_mode = ?, show_grid = ?, show_grid_lines = ?,
           texture_scale = ?, texture_rotation = ?, texture_offset_x = ?, texture_offset_y = ?,
           texture_brightness = ?, texture_repeat = ?, variation = ?, saved_preview = ?,
           design_status = ?, surface_type = ?, layout_mode = ?, material_type = ?,
           orientation = ?, slab_width_mm = ?, slab_height_mm = ?, panel_gap_mm = ?,
           slab_mode = ?, updated_at = CURRENT_TIMESTAMP
       WHERE wall_id = ?`
    )
    .run(
      d.materialId !== undefined ? d.materialId : cur.materialId,
      d.gridRows ?? cur.gridRows,
      d.gridColumns ?? cur.gridColumns,
      d.groutGap ?? cur.groutGap,
      d.tileWidthMm ?? cur.tileWidthMm,
      d.tileHeightMm ?? cur.tileHeightMm,
      d.wallWidthMm ?? cur.wallWidthMm,
      d.wallHeightMm ?? cur.wallHeightMm,
      d.hasWallMeasurements !== undefined
        ? d.hasWallMeasurements
          ? 1
          : 0
        : cur.hasWallMeasurements
          ? 1
          : 0,
      d.groutColor ?? cur.groutColor,
      d.groutOpacity ?? cur.groutOpacity,
      d.groutStyle ?? cur.groutStyle,
      d.tilePattern ?? cur.tilePattern,
      d.gridMode ?? cur.gridMode,
      d.showGrid !== undefined ? (d.showGrid ? 1 : 0) : cur.showGrid ? 1 : 0,
      d.showGridLines !== undefined ? (d.showGridLines ? 1 : 0) : cur.showGridLines ? 1 : 0,
      d.textureScale ?? cur.textureScale,
      d.textureRotation ?? cur.textureRotation,
      d.textureOffsetX ?? cur.textureOffsetX,
      d.textureOffsetY ?? cur.textureOffsetY,
      d.textureBrightness ?? cur.textureBrightness,
      d.textureRepeat ?? cur.textureRepeat,
      d.variation ?? cur.variation,
      d.savedPreview !== undefined ? d.savedPreview : cur.savedPreview,
      d.designStatus ?? (d.materialId ? 'designed' : cur.designStatus),
      d.surfaceType ?? cur.surfaceType,
      d.layoutMode ?? cur.layoutMode,
      d.materialType !== undefined ? d.materialType : cur.materialType,
      d.orientation ?? cur.orientation,
      d.slabWidthMm ?? cur.slabWidthMm,
      d.slabHeightMm ?? cur.slabHeightMm,
      d.panelGapMm ?? cur.panelGapMm,
      d.slabMode ?? cur.slabMode,
      wallId
    )

  sqliteDb
    .prepare(`UPDATE room_projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .run(existing.roomProjectId)

  return getRoomWallById(wallId)
}

export function deleteRoomWall(wallId) {
  if (!sqliteDb) return false
  const existing = getRoomWallById(wallId)
  if (!existing) return false
  sqliteDb.prepare('DELETE FROM room_walls WHERE id = ?').run(wallId)
  sqliteDb
    .prepare(`UPDATE room_projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .run(existing.roomProjectId)
  return true
}

export function bulkApplyMaterialToRoomWalls({ roomId, wallIds = [], materialId, gridPatch = null }) {
  if (!sqliteDb) return null
  const room = getRoomProjectWithWalls(roomId)
  if (!room) return null
  const targetIds = wallIds.length > 0 ? new Set(wallIds) : new Set(room.walls.map((w) => w.id))

  for (const w of room.walls) {
    if (!targetIds.has(w.id)) continue
    const designPatch = {
      materialId,
      designStatus: 'designed',
    }
    if (gridPatch) {
      if (gridPatch.gridRows !== undefined) designPatch.gridRows = gridPatch.gridRows
      if (gridPatch.gridColumns !== undefined) designPatch.gridColumns = gridPatch.gridColumns
      if (gridPatch.groutGap !== undefined) designPatch.groutGap = gridPatch.groutGap
    }
    updateRoomWallAndDesign(w.id, { design: designPatch })
  }
  return getRoomProjectWithWalls(roomId)
}
