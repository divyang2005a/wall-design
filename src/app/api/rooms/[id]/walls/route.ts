import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  addWallToRoom,
  createWallProject,
  ensureDbReady,
  findAnalyzedProjectByHash,
  getRoomProjectWithWalls,
  getUsageStats,
  incrementUsageStat,
  saveWallAnalysis,
  updateRoomWallAndDesign,
} from '@/lib/server/db'
import { getSessionId, parseDataUrl } from '@/lib/server/apiHelpers'
import { analyzeRoomWithGemini, classifyGeminiError } from '@/lib/server/geminiService'

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id } = await context.params
  const room = getRoomProjectWithWalls(id)
  if (!room) {
    return NextResponse.json({ error: 'Room project not found.' }, { status: 404 })
  }

  const body = await req.json().catch(() => ({}))
  const incoming = Array.isArray(body?.walls)
    ? body.walls
    : body?.imageDataUrl
      ? [body]
      : []

  if (incoming.length === 0) {
    return NextResponse.json({ error: 'At least one wall image is required.' }, { status: 400 })
  }

  const sessionId = getSessionId(req)
  const createdWalls = []
  const analysisLogs = []

  for (let i = 0; i < incoming.length; i++) {
    const item = incoming[i]
    const parsed = parseDataUrl(item.imageDataUrl)
    if (!parsed || 'error' in parsed) {
      return NextResponse.json(
        { error: parsed?.error || `Invalid image at index ${i}.` },
        { status: 400 }
      )
    }

    const imageHash = crypto.createHash('sha256').update(parsed.buffer).digest('hex')
    let wallsJson = Array.isArray(item.walls) ? item.walls : []
    let exclusionsJson = Array.isArray(item.exclusions) ? item.exclusions : []
    let analysisId = null
    let analysisStatus = 'pending'

    const cached = await findAnalyzedProjectByHash(imageHash)
    if (
      cached &&
      Array.isArray(cached.analysisRecord.walls) &&
      cached.analysisRecord.walls.length > 0
    ) {
      incrementUsageStat('cached_analysis_reuse_count')
      wallsJson = cached.analysisRecord.walls
      exclusionsJson = cached.analysisRecord.exclusions || []
      analysisId = cached.analysisRecord.id
      analysisStatus = 'cached'
    } else if (item.analyzeWithAi) {
      try {
        incrementUsageStat('total_analysis_requests')
        const { model, analysis } = await analyzeRoomWithGemini({
          imageBase64: parsed.base64Data,
          mimeType: parsed.mimeType,
          width: item.width,
          height: item.height,
        })
        wallsJson = Array.isArray(analysis?.walls) ? analysis.walls : []
        exclusionsJson = Array.isArray(analysis?.exclusions) ? analysis.exclusions : []
        const projId = `proj_${crypto.randomBytes(6).toString('hex')}`
        analysisId = `ana_${crypto.randomBytes(6).toString('hex')}`
        await createWallProject({
          id: projId,
          sessionId,
          roomLabel: item.wallName || room.roomName,
          originalImage: item.imageDataUrl,
          imageHash,
          status: 'analyzed',
        })
        await saveWallAnalysis({
          id: analysisId,
          projectId: projId,
          analysisJson: analysis,
          wallsJson,
          exclusionsJson,
          aiProvider: 'gemini',
          aiModel: model,
          status: wallsJson.length > 0 ? 'analyzed' : 'uncertain',
        })
        analysisStatus = wallsJson.length > 0 ? 'analyzed' : 'uncertain'
      } catch (err) {
        const classified = classifyGeminiError(
          err,
          process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3.5-flash'
        )
        analysisStatus = classified.classification
      }
    }

    const wallId = `rw_${crypto.randomBytes(6).toString('hex')}`
    const designId = `wd_${crypto.randomBytes(6).toString('hex')}`
    let created = addWallToRoom({
      wallId,
      designId,
      roomProjectId: room.id,
      wallName: item.wallName,
      wallSlot: item.wallSlot || null,
      originalImage: item.imageDataUrl,
      imageHash,
      analysisId,
      wallsJson,
      exclusionsJson,
      materialId: item.materialId || null,
    })
    if (item.wallSlot === 'floor') {
      created = updateRoomWallAndDesign(wallId, {
        scanStatus: 'floor_surface',
        design: { surfaceType: 'floor' },
      })
    }
    createdWalls.push(created)
    analysisLogs.push({ wallId, imageHash, analysisStatus })
  }

  const updatedRoom = getRoomProjectWithWalls(room.id)
  return NextResponse.json(
    {
      room: updatedRoom,
      addedWalls: createdWalls,
      analysisLogs,
      usage: getUsageStats(),
    },
    { status: 201 }
  )
}
