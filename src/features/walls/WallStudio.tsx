"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookmarkCheck,
  Box,
  Check,
  CheckCircle2,
  Download,
  Expand,
  Eye,
  FolderPlus,
  Grid3X3,
  Heart,
  ImagePlus,
  Loader2,
  Maximize2,
  Minus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import RoomCube3D from '@/features/room-3d/RoomCube3D'
import StudioStepper, { type StudioStep } from '@/features/walls/StudioStepper'
import WallUploadStep, {
  isWallScanned,
  type SequentialScanStatus,
} from '@/features/walls/WallUploadStep'
import MaterialPreviewModal from '@/features/walls/MaterialPreviewModal'
import SavedProjectsModal, { type SavedRoomSummary } from '@/features/walls/SavedProjectsModal'
import WallPreviewModal from '@/features/walls/WallPreviewModal'
import RemovePhotoConfirmModal from '@/features/walls/RemovePhotoConfirmModal'
import { apiUrl } from '@/lib/api'
import {
  computeSurfaceLayout,
  detectMaterialLayoutMode,
  getSurfacePhysicalDimensionsMm,
} from '@/features/walls/layoutEngine'
import { getSampleRooms } from '@/features/room-3d/sampleRooms'
import {
  buildWallEditMaskDataUrl,
  computePerspectiveGridLines,
  extractWallTextureFor3D,
  getMaterialPreviewDataUrl,
  imageElementToPngDataUrl,
  loadImageElement,
  orderQuadCorners,
  renderPolygonDemoWallVisualization,
} from '@/features/materials/textureEngine'
import type {
  Category,
  ExclusionObject,
  GridConfig,
  GroutStyle,
  LayoutMode,
  Material,
  Orientation,
  Point2D,
  RoomAnalysis,
  RoomProject,
  RoomWall,
  RoomWallDesign,
  SlabMode,
  TilePattern,
  VariationPreset,
  WallPolygon,
  WallSlot,
} from '@/types/studio'

const PIPELINE_STAGES = [
  { id: 1, label: 'Photograph uploaded' },
  { id: 2, label: 'Analyzing room' },
  { id: 3, label: 'Detecting walls' },
  { id: 4, label: 'Preparing material' },
  { id: 5, label: 'Rendering preview' },
  { id: 6, label: 'Saving result' },
  { id: 7, label: 'Completed' },
]

const VARIATIONS: VariationPreset[] = [
  { id: 'natural', label: 'Natural Daylight', scale: 1, warmth: 0, contrast: 1, opacity: 0.9 },
  { id: 'warm', label: 'Warm Evening', scale: 1, warmth: 18, contrast: 1.06, opacity: 0.92 },
  { id: 'bold', label: 'Large Scale', scale: 1.38, warmth: 4, contrast: 1.08, opacity: 0.94 },
  { id: 'subtle', label: 'Soft Architectural', scale: 0.8, warmth: -6, contrast: 0.96, opacity: 0.86 },
]

const CATEGORY_SHORT_LABELS: Record<string, string> = {
  'wall-tiles': 'Tiles',
  'wooden-wall': 'Wooden Panels',
  'marble-stone': 'Marble',
  wallpaper: 'Wallpaper',
  'decorative-panels': 'Decorative Panels',
  'wall-textures': 'Wall Textures',
}

const LAST_PROJECT_KEY = 'atelier_last_project_id'
const LAST_ROOM_KEY = 'atelier_last_room_id'
const REQUIRED_WALL_SLOTS: WallSlot[] = ['front', 'left', 'right', 'back']

const DEFAULT_GRID_CONFIG: GridConfig = {
  showGrid: true,
  showGridLines: true,
  mode: 'auto',
  layoutMode: 'auto',
  slabMode: 'full_slab',
  orientation: 'horizontal',
  cols: 8,
  rows: 4,
  tileWidthMm: 600,
  tileHeightMm: 1200,
  slabWidthMm: 1600,
  slabHeightMm: 3200,
  panelGapMm: 4,
  groutMm: 3,
  groutColor: '#DCD5CA',
  groutOpacity: 0.85,
  groutStyle: 'solid',
  tilePattern: 'straight',
  wallWidthMm: 3600,
  wallHeightMm: 2700,
  hasWallMeasurements: false,
  textureScale: 1,
  textureRotation: 0,
  textureOffsetX: 0,
  textureOffsetY: 0,
  textureBrightness: 1,
  textureRepeat: 1,
}

interface WallStudioProps {
  categories: Category[]
  materials: Material[]
  selectedMaterial: Material | null
  onSelectMaterial: (material: Material | null) => void
  favorites: string[]
  onToggleFavorite: (materialId: string) => void
}

interface OriginalImageState {
  url: string
  name: string
  isObjectUrl: boolean
  isCustom: boolean
  naturalWidth: number
  naturalHeight: number
}

interface CustomDesignDraft {
  rawUrl: string
  name: string
  materialType: string
  cropZoom: number
}

export default function WallStudio({
  categories,
  materials,
  selectedMaterial,
  onSelectMaterial,
  favorites,
  onToggleFavorite,
}: WallStudioProps) {
  const sampleRooms = useMemo(() => getSampleRooms(), [])

  const [originalImage, setOriginalImage] = useState<OriginalImageState>(() => ({
    url: sampleRooms[0]?.dataUrl || '',
    name: sampleRooms[0]?.name || 'Sample Room',
    isObjectUrl: false,
    isCustom: false,
    naturalWidth: 1280,
    naturalHeight: 840,
  }))
  const [designedImage, setDesignedImage] = useState<string | null>(null)

  const [projectId, setProjectId] = useState<string | null>(null)
  const [imageHash, setImageHash] = useState('sample-0')
  const [, setRoomAnalysis] = useState<RoomAnalysis | null>(() => ({
    roomType: sampleRooms[0]?.name,
    lighting: 'Natural daylight',
  }))
  const [walls, setWalls] = useState<WallPolygon[]>(() => [
    {
      id: 'wall-1',
      label: 'Main Feature Wall',
      selected: true,
      polygon: sampleRooms[0]?.wallQuad || [],
    },
  ])
  const [exclusions, setExclusions] = useState<ExclusionObject[]>(() =>
    (sampleRooms[0]?.exclusionRects || []).map((r, i) => ({
      id: `excl-${i + 1}`,
      type: 'furniture',
      label: `Excluded Object ${i + 1}`,
      polygon: [
        { x: r.x, y: r.y },
        { x: r.x + r.w, y: r.y },
        { x: r.x + r.w, y: r.y + r.h },
        { x: r.x, y: r.y + r.h },
      ],
    }))
  )

  const [drawMode, setDrawMode] = useState<'none' | 'wall-poly' | 'exclusion-box'>('none')
  const [draftPoints, setDraftPoints] = useState<Point2D[]>([])
  const [exclStart, setExclStart] = useState<Point2D | null>(null)
  const [showMaskOverlay, setShowMaskOverlay] = useState(true)
  const [draggingVertex, setDraggingVertex] = useState<{ wallIdx: number; ptIdx: number } | null>(
    null
  )

  const [currentStage, setCurrentStage] = useState(0)
  const [isBusy, setIsBusy] = useState(false)
  const [aiModel] = useState('gemini-3.1-flash-image')
  const [activeVariation, setActiveVariation] = useState<VariationPreset>(VARIATIONS[0])
  const [viewMode, setViewMode] = useState<'original' | 'compare' | 'designed'>('compare')
  const [sliderPos, setSliderPos] = useState(50)
  const [zoom, setZoom] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)
  const [apiError, setApiError] = useState('')
  const [polygonToast, setPolygonToast] = useState('')
  const [resultMode, setResultMode] = useState<'local' | 'ai' | null>(null)
  const [statusMessage, setStatusMessage] = useState('')
  const [isDraggingFile, setIsDraggingFile] = useState(false)

  const [studioCategory, setStudioCategory] = useState('all')
  const [colorFilter, setColorFilter] = useState('all')
  const [textureFilter, setTextureFilter] = useState('all')
  const [finishFilter, setFinishFilter] = useState('all')
  const [pendingMaterial, setPendingMaterial] = useState<Material | null>(selectedMaterial)
  const [gridConfig, setGridConfig] = useState<GridConfig>(DEFAULT_GRID_CONFIG)

  const [roomProject, setRoomProject] = useState<RoomProject | null>(null)
  const [roomNameDraft, setRoomNameDraft] = useState('Living Room')
  const [activeRoomWallId, setActiveRoomWallId] = useState<string | null>(null)
  const [activeWallSlot, setActiveWallSlot] = useState<WallSlot>('front')
  const [selectedWallIds, setSelectedWallIds] = useState<string[]>([])
  const [studioWorkspaceView, setStudioWorkspaceView] = useState<'3d' | 'wall'>('wall')
  const [workflowStep, setWorkflowStep] = useState<StudioStep>(1)
  const [isRestoringRoom, setIsRestoringRoom] = useState(true)
  const [is3DCreated, setIs3DCreated] = useState(false)
  const [show3DGrid, setShow3DGrid] = useState(true)
  const [roomNeedsUpdate, setRoomNeedsUpdate] = useState(false)
  const [wallPreviewTarget, setWallPreviewTarget] = useState<{
    wall: RoomWall
    title: string
  } | null>(null)
  const [removePhotoTarget, setRemovePhotoTarget] = useState<{
    wall: RoomWall
    title: string
  } | null>(null)
  const [advancedMode, setAdvancedMode] = useState(false)
  const [scanQueueState, setScanQueueState] = useState<Record<string, SequentialScanStatus>>({})
  const [isScanningAll, setIsScanningAll] = useState(false)
  const [scanProgressText, setScanProgressText] = useState('')
  const [previewModalMaterial, setPreviewModalMaterial] = useState<Material | null>(null)
  const [savedProjectsOpen, setSavedProjectsOpen] = useState(false)
  const [savedProjectsLoading, setSavedProjectsLoading] = useState(false)
  const [savedRoomsList, setSavedRoomsList] = useState<SavedRoomSummary[]>([])
  const [undoStack, setUndoStack] = useState<string[]>([])
  const [redoStack, setRedoStack] = useState<string[]>([])
  const [autoSaveStatus, setAutoSaveStatus] = useState('')
  const snapshot3DFnRef = useRef<(() => string | null) | null>(null)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [roomPreviewMap, setRoomPreviewMap] = useState<Record<string, string>>({})
  const [room3DTextureMap, setRoom3DTextureMap] = useState<Record<string, string>>({})
  const [pendingBulkAction, setPendingBulkAction] = useState<{
    targetIds?: string[]
    material?: Material
    scope?: string
  } | null>(null)

  const [customMaterials, setCustomMaterials] = useState<Material[]>([])
  const [customDesignDraft, setCustomDesignDraft] = useState<CustomDesignDraft | null>(null)
  const customDesignInputRef = useRef<HTMLInputElement | null>(null)
  const [quotaExhausted, setQuotaExhausted] = useState(false)
  const [quotaNoticeDismissed, setQuotaNoticeDismissed] = useState(false)
  const quotaNoticeShownRef = useRef(false)
  const [imageLoadVersion, setImageLoadVersion] = useState(0)

  // Ensure client-side sample room canvas dataUrl is populated after SSR
  useEffect(() => {
    const rooms = getSampleRooms()
    if (!originalImage.url && rooms[0]?.dataUrl) {
      setOriginalImage((prev) => ({
        ...prev,
        url: rooms[0].dataUrl,
        name: rooms[0].name,
      }))
    }
  }, [originalImage.url])

  useEffect(() => {
    if (quotaExhausted) {
      if (!quotaNoticeShownRef.current) {
        quotaNoticeShownRef.current = true
        setQuotaNoticeDismissed(false)
      }
    } else {
      quotaNoticeShownRef.current = false
      setQuotaNoticeDismissed(false)
    }
  }, [quotaExhausted])

  const detectedLayoutMode = useMemo(
    () => detectMaterialLayoutMode(pendingMaterial, gridConfig.layoutMode),
    [pendingMaterial, gridConfig.layoutMode]
  )

  const surfaceDimsMm = useMemo(
    () =>
      getSurfacePhysicalDimensionsMm({
        slot: activeWallSlot,
        roomWidthM: roomProject?.roomWidthM ?? 4.8,
        roomDepthM: roomProject?.roomDepthM ?? 4.2,
        roomHeightM: roomProject?.roomHeightM ?? 2.9,
        customWidthMm: gridConfig.wallWidthMm,
        customHeightMm: gridConfig.wallHeightMm,
        hasMeasurements: gridConfig.hasWallMeasurements,
      }),
    [
      activeWallSlot,
      roomProject?.roomWidthM,
      roomProject?.roomDepthM,
      roomProject?.roomHeightM,
      gridConfig.wallWidthMm,
      gridConfig.wallHeightMm,
      gridConfig.hasWallMeasurements,
    ]
  )

  const activeLayout = useMemo(
    () =>
      computeSurfaceLayout({
        surfaceWidthMm: surfaceDimsMm.surfaceWidthMm,
        surfaceHeightMm: surfaceDimsMm.surfaceHeightMm,
        materialWidthMm: gridConfig.tileWidthMm,
        materialHeightMm: gridConfig.tileHeightMm,
        slabWidthMm: gridConfig.slabWidthMm,
        slabHeightMm: gridConfig.slabHeightMm,
        groutMm: gridConfig.groutMm,
        panelGapMm: gridConfig.panelGapMm,
        orientation: gridConfig.orientation,
        layoutMode: detectedLayoutMode,
        slabMode: gridConfig.slabMode,
        tilePattern: gridConfig.tilePattern,
      }),
    [
      surfaceDimsMm,
      gridConfig.tileWidthMm,
      gridConfig.tileHeightMm,
      gridConfig.slabWidthMm,
      gridConfig.slabHeightMm,
      gridConfig.groutMm,
      gridConfig.panelGapMm,
      gridConfig.orientation,
      detectedLayoutMode,
      gridConfig.slabMode,
      gridConfig.tilePattern,
    ]
  )

  const effectiveCols = gridConfig.mode === 'custom' ? gridConfig.cols : activeLayout.columns
  const effectiveRows = gridConfig.mode === 'custom' ? gridConfig.rows : activeLayout.rows
  const effectiveShowGrid =
    detectedLayoutMode === 'wallpaper'
      ? false
      : detectedLayoutMode === 'marble_slab' && gridConfig.slabMode === 'full_slab'
        ? activeLayout.showGrid && gridConfig.showGrid
        : gridConfig.showGrid && activeLayout.showGrid
  const effectiveGroutMm =
    detectedLayoutMode === 'wallpaper' ? 0 : activeLayout.effectiveGroutMm

  const stepHorizontalGrid = (delta: number) => {
    setGridConfig((g) => {
      const base = g.mode === 'custom' ? g.cols : effectiveCols
      const nextCols = Math.min(100, Math.max(1, base + delta))
      return {
        ...g,
        mode: 'custom',
        cols: nextCols,
        rows: g.mode === 'custom' ? g.rows : effectiveRows,
        tileWidthMm: Math.max(50, Math.round(surfaceDimsMm.surfaceWidthMm / nextCols)),
      }
    })
  }

  const setHorizontalGridExact = (val: number) => {
    const clamped = Math.min(100, Math.max(1, Math.round(Number(val) || 1)))
    setGridConfig((g) => ({
      ...g,
      mode: 'custom',
      cols: clamped,
      rows: g.mode === 'custom' ? g.rows : effectiveRows,
      tileWidthMm: Math.max(50, Math.round(surfaceDimsMm.surfaceWidthMm / clamped)),
    }))
  }

  const stepVerticalGrid = (delta: number) => {
    setGridConfig((g) => {
      const base = g.mode === 'custom' ? g.rows : effectiveRows
      const nextRows = Math.min(100, Math.max(1, base + delta))
      return {
        ...g,
        mode: 'custom',
        cols: g.mode === 'custom' ? g.cols : effectiveCols,
        rows: nextRows,
        tileHeightMm: Math.max(50, Math.round(surfaceDimsMm.surfaceHeightMm / nextRows)),
      }
    })
  }

  const setVerticalGridExact = (val: number) => {
    const clamped = Math.min(100, Math.max(1, Math.round(Number(val) || 1)))
    setGridConfig((g) => ({
      ...g,
      mode: 'custom',
      cols: g.mode === 'custom' ? g.cols : effectiveCols,
      rows: clamped,
      tileHeightMm: Math.max(50, Math.round(surfaceDimsMm.surfaceHeightMm / clamped)),
    }))
  }

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const loadedImageRef = useRef<HTMLImageElement | null>(null)
  const loadedImageMetaRef = useRef<{ wallId: string | null; url: string }>({
    wallId: null,
    url: '',
  })
  const isHydratingWallRef = useRef(false)
  const restoreRequestIdRef = useRef(0)
  const activeObjectUrlRef = useRef<string | null>(null)
  const inFlightWallScansRef = useRef<Set<string>>(new Set())
  const scanAbortControllerRef = useRef<AbortController | null>(null)
  const [scanningWallId, setScanningWallId] = useState<string | null>(null)
  const previewCacheRef = useRef<Map<string, string>>(new Map())

  const refreshUsageStats = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/usage'))
      if (!res.ok) return
      const data = await res.json()
      if (data.quotaState) setQuotaExhausted(Boolean(data.quotaState.dailyQuotaExhausted))
    } catch {
      // ignore when backend is not running
    }
  }, [])

  const allMaterials = useMemo(
    () => [...customMaterials, ...materials],
    [customMaterials, materials]
  )

  const build3DTextureForWall = useCallback(
    async (rw: RoomWall, designedUrl: string | null = null): Promise<string | null> => {
      const srcUrl = designedUrl || rw.design?.savedPreview || rw.originalImage
      if (!srcUrl) return null
      if (rw.wallSlot === 'floor') return srcUrl
      const wallPolys = (rw.walls || []).filter((w) => w.selected).map((w) => w.polygon)
      if (wallPolys.length === 0) return null
      const img = await loadImageElement(srcUrl)
      if (!img) return null
      const floorPoly = rw.scan?.floor?.detected ? rw.scan.floor.polygon : []
      return extractWallTextureFor3D({
        sourceImage: img,
        wallPolygons: wallPolys,
        floorPolygon: floorPoly,
      })
    },
    []
  )

  const renderRoomWallPreview = useCallback(
    async (
      rw: RoomWall,
      mat: Material,
      gridOverride: RoomWallDesign | null = null,
      includeGridLines = true
    ) => {
      if (mat?.isCustom && mat?.referenceImage) {
        await loadImageElement(mat.referenceImage)
      }
      return new Promise<string | null>((resolve) => {
        if (!rw || !mat || !rw.walls?.some((w) => w.selected && w.polygon?.length >= 3)) {
          resolve(null)
          return
        }
        const img = new Image()
        img.onload = () => {
          const d = gridOverride || rw.design || {}
          const out = renderPolygonDemoWallVisualization({
            sourceImage: img,
            wallPolygons: (rw.walls || []).filter((w) => w.selected).map((w) => w.polygon),
            exclusions: rw.exclusions || [],
            material: mat,
            variation: VARIATIONS.find((v) => v.id === (d.variation || 'natural')) || VARIATIONS[0],
            gridConfig: {
              showGrid: includeGridLines ? (d.showGrid ?? true) : false,
              showGridLines: includeGridLines ? (d.showGridLines ?? true) : false,
              cols: d.gridColumns ?? 8,
              rows: d.gridRows ?? 4,
              groutMm: d.groutGap ?? 3,
              groutColor: d.groutColor || '#DCD5CA',
              groutOpacity: d.groutOpacity ?? 0.85,
              groutStyle: d.groutStyle || 'solid',
              tilePattern: d.tilePattern || 'straight',
              textureScale: d.textureScale ?? 1,
              textureRotation: d.textureRotation ?? 0,
              textureOffsetX: d.textureOffsetX ?? 0,
              textureOffsetY: d.textureOffsetY ?? 0,
              textureBrightness: d.textureBrightness ?? 1,
              textureRepeat: d.textureRepeat ?? 1,
            },
          })
          resolve(out.toDataURL('image/png'))
        }
        img.onerror = () => resolve(null)
        img.src = rw.originalImage
      })
    },
    []
  )

  const loadRoomWallIntoEditor = useCallback(
    (rw: RoomWall, materialsPool: Material[] | null = null, roomIdOverride: string | null = null) => {
      if (!rw) return
      isHydratingWallRef.current = true
      loadedImageRef.current = null
      loadedImageMetaRef.current = { wallId: rw.id, url: '' }
      setActiveRoomWallId(rw.id)
      setActiveWallSlot(rw.wallSlot || 'front')
      setImageHash(rw.imageHash || rw.id)
      const targetRoomId = roomIdOverride || roomProject?.id
      if (targetRoomId && typeof window !== 'undefined') {
        localStorage.setItem(`atelier_last_wall_${targetRoomId}`, rw.id)
      }
      setOriginalImage({
        url: rw.originalImage,
        name: rw.wallName,
        isObjectUrl: false,
        isCustom: true,
        naturalWidth: 16,
        naturalHeight: 10,
      })
      const wallPolys = Array.isArray(rw.walls) ? rw.walls : []
      setWalls(wallPolys)
      setExclusions(rw.exclusions || [])

      const d = rw.design || {}
      setGridConfig((prev) => ({
        ...prev,
        mode: d.gridMode || 'auto',
        layoutMode: d.layoutMode || 'auto',
        slabMode: d.slabMode || 'full_slab',
        orientation: d.orientation || 'horizontal',
        cols: d.gridColumns ?? 8,
        rows: d.gridRows ?? 4,
        groutMm: d.groutGap ?? 3,
        groutColor: d.groutColor || '#DCD5CA',
        groutOpacity: d.groutOpacity ?? 0.85,
        groutStyle: (d.groutStyle as GroutStyle) || 'solid',
        tilePattern: (d.tilePattern as TilePattern) || 'straight',
        tileWidthMm: d.tileWidthMm ?? 600,
        tileHeightMm: d.tileHeightMm ?? 1200,
        slabWidthMm: d.slabWidthMm ?? 1600,
        slabHeightMm: d.slabHeightMm ?? 3200,
        panelGapMm: d.panelGapMm ?? 4,
        wallWidthMm: d.wallWidthMm ?? 3600,
        wallHeightMm: d.wallHeightMm ?? 2700,
        hasWallMeasurements: Boolean(d.hasWallMeasurements ?? false),
        showGrid: d.showGrid ?? true,
        showGridLines: d.showGridLines ?? true,
        textureScale: d.textureScale ?? 1,
        textureRotation: d.textureRotation ?? 0,
        textureOffsetX: d.textureOffsetX ?? 0,
        textureOffsetY: d.textureOffsetY ?? 0,
        textureBrightness: d.textureBrightness ?? 1,
        textureRepeat: d.textureRepeat ?? 1,
      }))
      const vObj = VARIATIONS.find((v) => v.id === (d.variation || 'natural')) || VARIATIONS[0]
      setActiveVariation(vObj)

      const pool = materialsPool || allMaterials
      const mat = pool.find((m) => m.id === d.materialId) || null
      const hasValidMask = wallPolys.some((w) => w.selected && w.polygon?.length >= 3)
      const existingPreview = roomPreviewMap[rw.id] || d.savedPreview || null
      setDesignedImage(hasValidMask && mat ? existingPreview : null)
      setResultMode(hasValidMask && mat && existingPreview ? 'local' : null)
      setViewMode(hasValidMask && mat && existingPreview ? 'compare' : 'original')

      if (mat && hasValidMask) {
        if (mat.isCustom && mat.referenceImage) {
          loadImageElement(mat.referenceImage).then(() => {
            setPendingMaterial(mat)
            onSelectMaterial(mat)
          })
        } else {
          setPendingMaterial(mat)
          onSelectMaterial(mat)
        }
      } else {
        setPendingMaterial(null)
        onSelectMaterial(null)
      }
      setTimeout(() => {
        isHydratingWallRef.current = false
      }, 0)
    },
    [allMaterials, onSelectMaterial, roomPreviewMap, roomProject?.id]
  )

  const missingRequirements = useMemo(() => {
    const wallsList = roomProject?.walls || []
    const missing: string[] = []
    const slotNames: Record<WallSlot, string> = {
      front: 'Front Wall',
      left: 'Left Wall',
      right: 'Right Wall',
      back: 'Back Wall',
      floor: 'Floor',
    }
    for (const slot of REQUIRED_WALL_SLOTS) {
      const rw = wallsList.find((w) => w.wallSlot === slot)
      if (!rw) {
        missing.push(`${slotNames[slot]} photo`)
      } else if (!isWallScanned(rw)) {
        missing.push(`${slotNames[slot]} scan`)
      }
    }
    return missing
  }, [roomProject])

  const uploadedRequiredCount = useMemo(() => {
    const wallsList = roomProject?.walls || []
    return REQUIRED_WALL_SLOTS.filter((slot) => wallsList.some((w) => w.wallSlot === slot)).length
  }, [roomProject])

  const scannedRequiredCount = useMemo(() => {
    const wallsList = roomProject?.walls || []
    return REQUIRED_WALL_SLOTS.filter((slot) =>
      isWallScanned(wallsList.find((w) => w.wallSlot === slot))
    ).length
  }, [roomProject])

  const canCreate3DRoom = uploadedRequiredCount === 4 && scannedRequiredCount === 4

  const computeWorkflowFromRoom = useCallback((room: RoomProject) => {
    const wallsList = room.walls || []
    const uploaded = REQUIRED_WALL_SLOTS.filter((slot) =>
      wallsList.some((w) => w.wallSlot === slot)
    ).length
    const scanned = REQUIRED_WALL_SLOTS.filter((slot) =>
      isWallScanned(wallsList.find((w) => w.wallSlot === slot))
    ).length
    const saved3D =
      typeof window !== 'undefined' &&
      localStorage.getItem(`atelier_3d_created_${room.id}`) === '1'
    const savedGrid3D =
      typeof window === 'undefined'
        ? true
        : localStorage.getItem(`atelier_3d_show_grid_${room.id}`) !== '0'
    setShow3DGrid(savedGrid3D)

    if (uploaded < 4) {
      setIs3DCreated(false)
      setStudioWorkspaceView('wall')
      setWorkflowStep(1)
    } else if (scanned < 4) {
      setIs3DCreated(false)
      setStudioWorkspaceView('wall')
      setWorkflowStep(2)
    } else if (!saved3D) {
      setIs3DCreated(false)
      setStudioWorkspaceView('wall')
      setWorkflowStep(3)
    } else {
      setIs3DCreated(true)
      setStudioWorkspaceView('3d')
      setWorkflowStep(5)
    }
  }, [])

  useEffect(() => {
    refreshUsageStats()
    const savedRoomId = localStorage.getItem(LAST_ROOM_KEY)
    if (!savedRoomId) {
      setIsRestoringRoom(false)
      return
    }
    const reqId = ++restoreRequestIdRef.current
    fetch(apiUrl(`/api/rooms/${savedRoomId}`))
      .then((r) => (r.ok ? r.json() : null))
      .then(async (data) => {
        if (reqId !== restoreRequestIdRef.current) return
        const room: RoomProject | undefined = data?.room
        if (!room) return
        setRoomProject(room)
        setRoomNameDraft(room.roomName)
        if (Array.isArray(room.customMaterials)) {
          setCustomMaterials(room.customMaterials)
          for (const cm of room.customMaterials) {
            if (cm.referenceImage) await loadImageElement(cm.referenceImage)
          }
        }
        if (reqId !== restoreRequestIdRef.current) return
        if (room.walls?.length > 0) {
          const combinedMats = [...(room.customMaterials || []), ...materials]
          const previews: Record<string, string> = {}
          const tex3D: Record<string, string> = {}
          for (const w of room.walls) {
            const hasMask = Array.isArray(w.walls) && w.walls.some((p) => p.polygon?.length >= 3)
            const m = combinedMats.find((item) => item.id === w.design?.materialId)
            let designedUrl: string | null = null
            if (m && hasMask) {
              designedUrl = await renderRoomWallPreview(w, m, null, false)
              if (designedUrl) previews[w.id] = designedUrl
            }
            const wallOnlyTex = await build3DTextureForWall(w, designedUrl)
            if (wallOnlyTex) tex3D[w.id] = wallOnlyTex
          }
          if (reqId !== restoreRequestIdRef.current) return
          setRoomPreviewMap(previews)
          setRoom3DTextureMap(tex3D)
          const savedWallId = localStorage.getItem(`atelier_last_wall_${room.id}`)
          const targetWall =
            room.walls.find((w) => w.id === savedWallId) || room.walls[0]
          loadRoomWallIntoEditor(targetWall, combinedMats, room.id)
        }
        computeWorkflowFromRoom(room)
        setStatusMessage(
          `Restored room "${room.roomName}" (${room.walls?.length || 0} wall(s)) from database (0 AI calls).`
        )
      })
      .catch(() => {})
      .finally(() => {
        if (reqId === restoreRequestIdRef.current) {
          setIsRestoringRoom(false)
        }
      })
  }, [refreshUsageStats]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current)
      }
    }
  }, [])

  const applyMaterialLocally = useCallback(
    (
      mat: Material | null | undefined,
      activeWalls: WallPolygon[] = walls,
      activeExclusions: ExclusionObject[] = exclusions,
      variation: VariationPreset = activeVariation,
      grid: GridConfig = { ...gridConfig, cols: effectiveCols, rows: effectiveRows }
    ) => {
      const imgEl = loadedImageRef.current
      if (!imgEl || !mat) return
      if (
        loadedImageMetaRef.current.wallId !== activeRoomWallId ||
        loadedImageMetaRef.current.url !== originalImage.url
      ) {
        return
      }
      const selectedPolys = activeWalls
        .filter((w) => w.selected && w.polygon?.length >= 3)
        .map((w) => w.polygon)

      if (selectedPolys.length === 0) {
        setDesignedImage(null)
        setResultMode(null)
        return
      }

      const cacheKey = `${activeRoomWallId || 'single'}_${imageHash}_${mat.id}_${variation.id}_${grid.cols}x${grid.rows}_${grid.groutMm}_${grid.groutColor}_${grid.groutOpacity}_${grid.groutStyle}_${grid.tilePattern}_${grid.showGrid}_${grid.showGridLines}_${grid.textureScale ?? 1}_${grid.textureRotation ?? 0}_${grid.textureOffsetX ?? 0}_${grid.textureOffsetY ?? 0}_${grid.textureBrightness ?? 1}_${grid.textureRepeat ?? 1}_${JSON.stringify(selectedPolys)}_${activeExclusions.length}`
      if (previewCacheRef.current.has(cacheKey)) {
        const cachedUrl = previewCacheRef.current.get(cacheKey)!
        setDesignedImage(cachedUrl)
        if (activeRoomWallId) {
          setRoomPreviewMap((prev) => ({ ...prev, [activeRoomWallId]: cachedUrl }))
          const activeRw = roomProject?.walls?.find((w) => w.id === activeRoomWallId)
          if (activeRw) {
            const clean3D = renderPolygonDemoWallVisualization({
              sourceImage: imgEl,
              wallPolygons: selectedPolys,
              exclusions: activeExclusions,
              material: mat,
              variation,
              gridConfig: { ...grid, showGrid: false, showGridLines: false },
            }).toDataURL('image/png')
            build3DTextureForWall(activeRw, clean3D).then((t) => {
              if (t) setRoom3DTextureMap((prev) => ({ ...prev, [activeRoomWallId]: t }))
            })
          }
        }
        setResultMode('local')
        setViewMode('compare')
        fetch(apiUrl('/api/usage/local-preview'), { method: 'POST' }).catch(() => {})
        setStatusMessage(`Instant cached preview for "${mat.name}" (0 AI calls).`)
        return
      }

      const outCanvas = renderPolygonDemoWallVisualization({
        sourceImage: imgEl,
        wallPolygons: selectedPolys,
        exclusions: activeExclusions,
        material: mat,
        variation,
        gridConfig: { ...grid, showGrid: false, showGridLines: false },
      })
      const url = outCanvas.toDataURL('image/png')
      if (previewCacheRef.current.size > 30) {
        const firstKey = previewCacheRef.current.keys().next().value
        if (firstKey) previewCacheRef.current.delete(firstKey)
      }
      previewCacheRef.current.set(cacheKey, url)

      setDesignedImage(url)
      if (activeRoomWallId) {
        setRoomPreviewMap((prev) => ({ ...prev, [activeRoomWallId]: url }))
        const activeRw = roomProject?.walls?.find((w) => w.id === activeRoomWallId)
        if (activeRw) {
          const clean3D = renderPolygonDemoWallVisualization({
            sourceImage: imgEl,
            wallPolygons: selectedPolys,
            exclusions: activeExclusions,
            material: mat,
            variation,
            gridConfig: { ...grid, showGrid: false, showGridLines: false },
          }).toDataURL('image/png')
          build3DTextureForWall(activeRw, clean3D).then((t) => {
            if (t) setRoom3DTextureMap((prev) => ({ ...prev, [activeRoomWallId]: t }))
          })
        }
      }
      setResultMode('local')
      setViewMode('compare')
      fetch(apiUrl('/api/usage/local-preview'), { method: 'POST' }).catch(() => {})
      setStatusMessage(`Local preview rendered for "${mat.name}" (0 AI calls).`)
    },
    [
      walls,
      exclusions,
      activeVariation,
      imageHash,
      gridConfig,
      effectiveCols,
      effectiveRows,
      activeRoomWallId,
    ]
  )

  useEffect(() => {
    if (selectedMaterial) {
      setPendingMaterial(selectedMaterial)
      if (loadedImageRef.current && walls.some((w) => w.selected)) {
        applyMaterialLocally(selectedMaterial)
      }
    }
  }, [selectedMaterial]) // eslint-disable-line react-hooks/exhaustive-deps

  const syncActiveWallToRoom = useCallback(
    async (designPatch: RoomWallDesign, recordHistory = false) => {
      if (!roomProject || !activeRoomWallId) return
      if (recordHistory) {
        setUndoStack((s) => [...s.slice(-19), JSON.stringify(roomProject)])
        setRedoStack([])
      }
      setRoomProject((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          walls: prev.walls.map((w) =>
            w.id === activeRoomWallId ? { ...w, design: { ...w.design, ...designPatch } } : w
          ),
        }
      })
      try {
        await fetch(apiUrl(`/api/rooms/${roomProject.id}/walls/${activeRoomWallId}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ design: designPatch }),
        })
        setAutoSaveStatus('Auto-saved')
      } catch {
        // Non-blocking
      }
    },
    [roomProject, activeRoomWallId]
  )

  useEffect(() => {
    if (pendingMaterial && loadedImageRef.current && walls.some((w) => w.selected)) {
      applyMaterialLocally(pendingMaterial, walls, exclusions, activeVariation, {
        ...gridConfig,
        cols: effectiveCols,
        rows: effectiveRows,
        showGrid: effectiveShowGrid,
        showGridLines: effectiveShowGrid,
        groutMm: effectiveGroutMm,
      })
    }
    if (roomProject && activeRoomWallId && !isHydratingWallRef.current) {
      syncActiveWallToRoom({
        surfaceType: activeWallSlot === 'floor' ? 'floor' : 'wall',
        layoutMode: gridConfig.layoutMode,
        slabMode: gridConfig.slabMode,
        orientation: gridConfig.orientation,
        slabWidthMm: gridConfig.slabWidthMm,
        slabHeightMm: gridConfig.slabHeightMm,
        panelGapMm: gridConfig.panelGapMm,
        materialType: pendingMaterial?.materialType || null,
        gridColumns: effectiveCols,
        gridRows: effectiveRows,
        groutGap: effectiveGroutMm,
        groutColor: gridConfig.groutColor,
        groutOpacity: gridConfig.groutOpacity,
        groutStyle: gridConfig.groutStyle,
        tilePattern: gridConfig.tilePattern,
        tileWidthMm: gridConfig.tileWidthMm,
        tileHeightMm: gridConfig.tileHeightMm,
        wallWidthMm: gridConfig.wallWidthMm,
        wallHeightMm: gridConfig.wallHeightMm,
        hasWallMeasurements: gridConfig.hasWallMeasurements,
        gridMode: gridConfig.mode,
        showGrid: effectiveShowGrid,
        showGridLines: effectiveShowGrid,
        textureScale: gridConfig.textureScale,
        textureRotation: gridConfig.textureRotation,
        textureOffsetX: gridConfig.textureOffsetX,
        textureOffsetY: gridConfig.textureOffsetY,
        textureBrightness: gridConfig.textureBrightness,
        textureRepeat: gridConfig.textureRepeat,
        variation: activeVariation.id,
      })
    }
  }, [
    activeVariation,
    effectiveCols,
    effectiveRows,
    gridConfig.groutMm,
    gridConfig.groutColor,
    gridConfig.groutOpacity,
    gridConfig.groutStyle,
    gridConfig.tilePattern,
    gridConfig.tileWidthMm,
    gridConfig.tileHeightMm,
    gridConfig.wallWidthMm,
    gridConfig.wallHeightMm,
    gridConfig.hasWallMeasurements,
    gridConfig.mode,
    gridConfig.showGrid,
    gridConfig.showGridLines,
    gridConfig.textureScale,
    gridConfig.textureRotation,
    gridConfig.textureOffsetX,
    gridConfig.textureOffsetY,
    gridConfig.textureBrightness,
    gridConfig.textureRepeat,
  ]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!originalImage.url) return
    let cancelled = false
    const targetWallId = activeRoomWallId
    const targetUrl = originalImage.url
    const img = new Image()
    img.onload = () => {
      if (cancelled) return
      loadedImageRef.current = img
      loadedImageMetaRef.current = { wallId: targetWallId, url: targetUrl }
      setOriginalImage((prev) =>
        prev.url !== targetUrl ||
        (prev.naturalWidth === img.naturalWidth && prev.naturalHeight === img.naturalHeight)
          ? prev
          : { ...prev, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight }
      )
      setImageLoadVersion((v) => v + 1)
    }
    img.src = targetUrl
    return () => {
      cancelled = true
    }
  }, [originalImage.url, activeRoomWallId])

  useEffect(() => {
    if (
      imageLoadVersion > 0 &&
      loadedImageRef.current &&
      pendingMaterial &&
      walls.some((w) => w.selected && w.polygon?.length >= 3)
    ) {
      applyMaterialLocally(pendingMaterial, walls, exclusions, activeVariation, {
        ...gridConfig,
        cols: effectiveCols,
        rows: effectiveRows,
      })
    }
  }, [imageLoadVersion]) // eslint-disable-line react-hooks/exhaustive-deps

  const runRoomAnalysis = async (
    imgElOrPayload:
      | HTMLImageElement
      | { dataUrl: string; width: number; height: number; roomLabel: string }
      | null = loadedImageRef.current,
    forceReanalyze = false
  ) => {
    const isDirectPayload =
      imgElOrPayload !== null &&
      typeof imgElOrPayload === 'object' &&
      'dataUrl' in imgElOrPayload &&
      typeof imgElOrPayload.dataUrl === 'string'

    let dataUrl: string | null = isDirectPayload ? imgElOrPayload.dataUrl : null
    let width: number | undefined = isDirectPayload ? imgElOrPayload.width : undefined
    let height: number | undefined = isDirectPayload ? imgElOrPayload.height : undefined
    const roomLabel = isDirectPayload ? imgElOrPayload.roomLabel : originalImage.name

    if (!dataUrl) {
      if (typeof originalImage.url === 'string' && originalImage.url.startsWith('data:image/')) {
        dataUrl = originalImage.url
        const el = imgElOrPayload as HTMLImageElement | null
        width = originalImage.naturalWidth || el?.naturalWidth
        height = originalImage.naturalHeight || el?.naturalHeight
      } else if (imgElOrPayload && !isDirectPayload) {
        const encoded = imageElementToPngDataUrl(imgElOrPayload as HTMLImageElement, 1024)
        dataUrl = encoded.dataUrl
        width = encoded.width
        height = encoded.height
      }
    }
    if (!dataUrl) return

    if (inFlightWallScansRef.current.has('single-room')) return
    inFlightWallScansRef.current.add('single-room')
    setScanningWallId('single-room')
    setIsBusy(true)
    setApiError('')
    setCurrentStage(2)
    setStatusMessage(
      forceReanalyze
        ? 'Re-analyzing room photograph with Gemini Vision…'
        : 'Scanning wall with AI (or reusing saved analysis)…'
    )

    try {
      if (scanAbortControllerRef.current) {
        scanAbortControllerRef.current.abort()
      }
      const controller = new AbortController()
      scanAbortControllerRef.current = controller
      setCurrentStage(3)
      const res = await fetch(apiUrl('/api/wall/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageDataUrl: dataUrl,
          width,
          height,
          roomLabel,
          projectId: forceReanalyze ? projectId : undefined,
          forceReanalyze,
        }),
      })
      const data = await res.json()
      if (data.projectId) {
        setProjectId(data.projectId)
        localStorage.setItem(LAST_PROJECT_KEY, data.projectId)
      }
      if (data.imageHash) setImageHash(data.imageHash)
      if (data.quotaState) setQuotaExhausted(Boolean(data.quotaState.dailyQuotaExhausted))
      const code = data.errorCode || data.classification
      if (code === 'daily_quota_exhausted') setQuotaExhausted(true)

      if (!res.ok) {
        const mappedMessage =
          code === 'daily_quota_exhausted'
            ? 'AI scanning quota exhausted. You can continue designing manually.'
            : code === 'rate_limit_exceeded'
              ? 'AI scanning is temporarily busy. Please try again shortly.'
              : code === 'scan_in_progress'
                ? 'AI scan is already in progress for this photograph.'
                : data.userMessage || 'AI wall analysis failed. Please try again.'
        setApiError(mappedMessage)
        setCurrentStage(0)
        return
      }

      const detectedWalls: WallPolygon[] = (data.analysis?.walls || []).map(
        (w: WallPolygon, idx: number) => ({
          ...w,
          id: w.id || `wall-${idx + 1}`,
          selected: idx === 0,
        })
      )
      const detectedExclusions: ExclusionObject[] = data.analysis?.exclusions || []
      setRoomAnalysis(data.analysis)
      setWalls(detectedWalls)
      setExclusions(detectedExclusions)
      setDrawMode('none')
      setCurrentStage(7)
      setStatusMessage(
        data.cached
          ? 'Reused saved wall analysis from database (0 new AI calls). Select any material to preview.'
          : `One-time Gemini analysis saved (${detectedWalls.length} wall(s), ${detectedExclusions.length} exclusion(s)). Select any material to preview locally.`
      )

      if (pendingMaterial && detectedWalls.some((w) => w.selected)) {
        applyMaterialLocally(pendingMaterial, detectedWalls, detectedExclusions, activeVariation)
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return
      setApiError('Unable to reach AI wall analysis service (backend not yet migrated).')
      setCurrentStage(0)
    } finally {
      inFlightWallScansRef.current.delete('single-room')
      setScanningWallId(null)
      setIsBusy(false)
    }
  }

  const readAndOptimizeImage = (
    file: File
  ): Promise<{ dataUrl: string; width: number; height: number }> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error(`Failed to read ${file.name}`))
      reader.onload = (ev) => {
        const rawUrl = String(ev.target?.result || '')
        const img = new Image()
        img.onerror = () => reject(new Error(`Invalid image ${file.name}`))
        img.onload = () => {
          const nw = img.naturalWidth || 1200
          const nh = img.naturalHeight || 800
          if (file.size <= 4 * 1024 * 1024 && Math.max(nw, nh) <= 2400) {
            resolve({ dataUrl: rawUrl, width: nw, height: nh })
            return
          }
          const maxDim = 1600
          const ratio = Math.min(1, maxDim / Math.max(nw, nh))
          const w = Math.max(1, Math.round(nw * ratio))
          const h = Math.max(1, Math.round(nh * ratio))
          const c = document.createElement('canvas')
          c.width = w
          c.height = h
          c.getContext('2d')!.drawImage(img, 0, 0, w, h)
          resolve({
            dataUrl: c.toDataURL('image/jpeg', 0.88),
            width: w,
            height: h,
          })
        }
        img.src = rawUrl
      }
      reader.readAsDataURL(file)
    })

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    if (!validTypes.includes(file.type)) {
      setApiError('Invalid file format. Please upload a JPG, JPEG, PNG, or WEBP photograph.')
      return
    }
    if (file.size > 12 * 1024 * 1024) {
      setApiError('File size exceeds 12 MB limit. Please upload a smaller photograph.')
      return
    }

    if (roomProject && activeRoomWallId && !isHydratingWallRef.current) {
      setIsBusy(true)
      try {
        const { dataUrl } = await readAndOptimizeImage(file)
        const res = await fetch(apiUrl(`/api/rooms/${roomProject.id}/walls/${activeRoomWallId}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            originalImage: dataUrl,
            wallName: file.name.replace(/\.[^/.]+$/, ''),
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to replace wall photo')
        if (data.wall) {
          setRoomProject((prev) =>
            prev
              ? {
                  ...prev,
                  walls: prev.walls.map((w) => (w.id === activeRoomWallId ? data.wall : w)),
                }
              : prev
          )
          loadRoomWallIntoEditor(data.wall)
          setStatusMessage(`Replaced photo for "${data.wall.wallName}".`)
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error'
        setApiError(`Failed to replace wall photo: ${msg}`)
      } finally {
        setIsBusy(false)
      }
      return
    }

    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current)
      activeObjectUrlRef.current = null
    }

    previewCacheRef.current.clear()
    setCurrentStage(1)
    setApiError('')
    setProjectId(null)
    setDesignedImage(null)
    setResultMode(null)
    setRoomAnalysis(null)
    setWalls([])
    setExclusions([])
    setDraftPoints([])
    setViewMode('original')
    setZoom(1)

    const { dataUrl, width, height } = await readAndOptimizeImage(file)
    setOriginalImage({
      url: dataUrl,
      name: file.name,
      isObjectUrl: false,
      isCustom: true,
      naturalWidth: width,
      naturalHeight: height,
    })

    await runRoomAnalysis({ dataUrl, width, height, roomLabel: file.name }, false)
  }

  const handleSelectSampleRoom = (room = sampleRooms[0]) => {
    if (!room) return
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current)
      activeObjectUrlRef.current = null
    }
    localStorage.removeItem(LAST_PROJECT_KEY)
    previewCacheRef.current.clear()
    setApiError('')
    setProjectId(null)
    setImageHash(room.id)
    setRoomAnalysis({ roomType: room.name, lighting: 'Natural daylight' })
    const roomWalls: WallPolygon[] = [
      { id: 'wall-1', label: 'Main Feature Wall', selected: true, polygon: room.wallQuad },
    ]
    const roomExcl: ExclusionObject[] = (room.exclusionRects || []).map((r, i) => ({
      id: `excl-${i + 1}`,
      type: 'furniture',
      label: `Excluded Object ${i + 1}`,
      polygon: [
        { x: r.x, y: r.y },
        { x: r.x + r.w, y: r.y },
        { x: r.x + r.w, y: r.y + r.h },
        { x: r.x, y: r.y + r.h },
      ],
    }))
    setWalls(roomWalls)
    setExclusions(roomExcl)
    setOriginalImage({
      url: room.dataUrl,
      name: room.name,
      isObjectUrl: false,
      isCustom: false,
      naturalWidth: 1280,
      naturalHeight: 840,
    })
    setZoom(1)
    setStatusMessage(`Loaded sample interior: ${room.name}`)
  }

  const handleRemoveImage = () => {
    handleSelectSampleRoom(getSampleRooms()[0])
    setStatusMessage('Uploaded photograph removed.')
  }

  const handleCreateRoom = async (name = roomNameDraft) => {
    try {
      const res = await fetch(apiUrl('/api/rooms'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomName: name || 'Living Room' }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      if (data.room) {
        setRoomProject(data.room)
        setRoomNameDraft(data.room.roomName)
        setActiveRoomWallId(null)
        setSelectedWallIds([])
        setRoomPreviewMap({})
        setScanQueueState({})
        setScanProgressText('')
        setIs3DCreated(false)
        setStudioWorkspaceView('wall')
        setWorkflowStep(1)
        localStorage.setItem(LAST_ROOM_KEY, data.room.id)
        setStatusMessage(`Created room project "${data.room.roomName}". Upload wall photos to begin.`)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Backend unavailable'
      setApiError(`Unable to create room: ${msg}`)
    }
  }

  const executeBulkApply = async (targetIds: string[], mat: Material) => {
    if (!roomProject || !mat || targetIds.length === 0) return
    setPendingBulkAction(null)

    try {
      const res = await fetch(apiUrl(`/api/rooms/${roomProject.id}/bulk-apply`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: roomProject.id, wallIds: targetIds, materialId: mat.id }),
      })
      const data = await res.json()
      if (data.room) {
        setRoomProject(data.room)
        const nextPreviews = { ...roomPreviewMap }
        for (const w of data.room.walls as RoomWall[]) {
          if (targetIds.includes(w.id)) {
            const url = await renderRoomWallPreview(w, mat)
            if (url) nextPreviews[w.id] = url
            if (w.id === activeRoomWallId) {
              setDesignedImage(url)
              setViewMode('compare')
            }
          }
        }
        setRoomPreviewMap((prev) => ({ ...prev, ...nextPreviews }))
        const next3D: Record<string, string> = {}
        for (const w of data.room.walls as RoomWall[]) {
          if (targetIds.includes(w.id) && nextPreviews[w.id]) {
            const t = await build3DTextureForWall(w, nextPreviews[w.id])
            if (t) next3D[w.id] = t
          }
        }
        setRoom3DTextureMap((prev) => ({ ...prev, ...next3D }))
        setStatusMessage(`Applied "${mat.name}" to ${targetIds.length} wall(s) (0 AI calls).`)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setApiError(`Bulk apply failed: ${msg}`)
    }
  }

  const handleDeleteRoomWall = async (wallId: string) => {
    if (!roomProject) return
    const res = await fetch(apiUrl(`/api/rooms/${roomProject.id}/walls/${wallId}`), {
      method: 'DELETE',
    })
    const data = await res.json()
    if (data.room) {
      setRoomProject(data.room)
      setSelectedWallIds((ids) => ids.filter((id) => id !== wallId))
      setRoomPreviewMap((prev) => {
        const next = { ...prev }
        delete next[wallId]
        return next
      })
      setRoom3DTextureMap((prev) => {
        const next = { ...prev }
        delete next[wallId]
        return next
      })
      const remainingReq = REQUIRED_WALL_SLOTS.filter((slot) =>
        (data.room as RoomProject).walls.some((w) => w.wallSlot === slot)
      ).length
      if (remainingReq < 4) {
        if (is3DCreated) setRoomNeedsUpdate(true)
        localStorage.removeItem(`atelier_3d_created_${roomProject.id}`)
        setIs3DCreated(false)
        setStudioWorkspaceView('wall')
        setWorkflowStep(1)
        setStatusMessage(
          'Wall photo removed. Upload a new photo and scan it to update your 3D room.'
        )
      }
      if (wallId === activeRoomWallId) {
        if (data.room.walls?.[0]) {
          loadRoomWallIntoEditor(data.room.walls[0])
        } else {
          setActiveRoomWallId(null)
          setDesignedImage(null)
        }
      }
    }
  }

  const handleSaveCompleteRoom = async () => {
    if (!roomProject) return
    const res = await fetch(apiUrl(`/api/rooms/${roomProject.id}/save`), { method: 'POST' })
    const data = await res.json()
    if (data.room) {
      setRoomProject(data.room)
      setStatusMessage(`Saved complete room "${data.room.roomName}" to database.`)
    }
  }

  const scanRoomWallById = async (
    roomId: string,
    wallId: string,
    width: number | null,
    height: number | null,
    forceReanalyze = false
  ) => {
    if (!roomId || !wallId) return null
    if (inFlightWallScansRef.current.has(wallId)) return null
    if (quotaExhausted) {
      setRoomProject((prev) =>
        prev
          ? {
              ...prev,
              walls: prev.walls.map((w) =>
                w.id === wallId &&
                w.scanStatus !== 'scan_completed' &&
                w.scanStatus !== 'cached_scan_reused'
                  ? { ...w, scanStatus: 'daily_quota_exhausted' }
                  : w
              ),
            }
          : prev
      )
      setApiError(
        'Daily AI scan limit reached. Your existing scanned walls and material previews are still available. Try again after your API quota resets.'
      )
      return null
    }

    inFlightWallScansRef.current.add(wallId)
    setScanningWallId(wallId)
    setRoomProject((prev) =>
      prev
        ? {
            ...prev,
            walls: prev.walls.map((w) =>
              w.id === wallId ? { ...w, scanStatus: 'scan_in_progress' } : w
            ),
          }
        : prev
    )
    setStatusMessage('Scanning wall with AI for boundaries, perspective, and objects…')

    try {
      const res = await fetch(apiUrl(`/api/rooms/${roomId}/walls/${wallId}/scan`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceReanalyze, width, height }),
      })
      const data = await res.json()
      if (data.quotaState) setQuotaExhausted(Boolean(data.quotaState.dailyQuotaExhausted))
      const code = data.errorCode || data.classification
      if (code === 'daily_quota_exhausted') setQuotaExhausted(true)

      if (!res.ok) {
        if (data.wall) {
          setRoomProject((prev) =>
            prev
              ? { ...prev, walls: prev.walls.map((w) => (w.id === wallId ? data.wall : w)) }
              : prev
          )
        }
        setApiError(data.userMessage || data.error || 'AI wall scan failed.')
        return null
      }

      if (data.wall) {
        setRoomProject((prev) =>
          prev
            ? { ...prev, walls: prev.walls.map((w) => (w.id === wallId ? data.wall : w)) }
            : prev
        )
        if (activeRoomWallId === wallId || !activeRoomWallId) {
          loadRoomWallIntoEditor(data.wall)
        }
        build3DTextureForWall(data.wall).then((t) => {
          if (t) setRoom3DTextureMap((prev) => ({ ...prev, [data.wall.id]: t }))
        })
        setStatusMessage(
          data.cached
            ? `Reused cached AI wall mask for "${data.wall.wallName}" (0 new AI calls).`
            : `AI wall scan complete for "${data.wall.wallName}" (${data.wall.walls?.length || 1} wall mask).`
        )
        return data.wall as RoomWall
      }
      return null
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setApiError(`Wall scan failed: ${msg}`)
      return null
    } finally {
      inFlightWallScansRef.current.delete(wallId)
      setScanningWallId((curr) => (curr === wallId ? null : curr))
    }
  }

  const handleAssignWallPhoto = async (slot: WallSlot, file: File | undefined) => {
    if (!file) return
    setIsBusy(true)
    setApiError('')
    try {
      let targetRoomId = roomProject?.id
      if (!targetRoomId) {
        const crRes = await fetch(apiUrl('/api/rooms'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomName: roomNameDraft || 'Living Room' }),
        })
        if (!crRes.ok) throw new Error(`Backend unavailable (HTTP ${crRes.status})`)
        const cr = await crRes.json()
        targetRoomId = cr.room.id
        setRoomProject(cr.room)
        localStorage.setItem(LAST_ROOM_KEY, targetRoomId!)
      }

      const { dataUrl, width, height } = await readAndOptimizeImage(file)
      const existingOnSlot = roomProject?.walls?.find((w) => w.wallSlot === slot)
      const isFloorSlot = slot === 'floor'
      const floorPolys: WallPolygon[] = [
        {
          id: 'floor-1',
          label: 'Floor Surface',
          selected: true,
          polygon: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ],
        },
      ]
      let targetWall: RoomWall | null = null

      if (existingOnSlot) {
        for (const key of Array.from(previewCacheRef.current.keys())) {
          if (key.startsWith(`${existingOnSlot.id}_`)) {
            previewCacheRef.current.delete(key)
          }
        }
        setRoomPreviewMap((prev) => {
          const next = { ...prev }
          delete next[existingOnSlot.id]
          return next
        })
        setRoom3DTextureMap((prev) => {
          const next = { ...prev }
          delete next[existingOnSlot.id]
          return next
        })
        const res = await fetch(apiUrl(`/api/rooms/${targetRoomId}/walls/${existingOnSlot.id}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            originalImage: dataUrl,
            wallName: file.name.replace(/\.[^/.]+$/, ''),
            wallSlot: slot,
            ...(isFloorSlot ? { walls: floorPolys, scanStatus: 'floor_surface' } : {}),
          }),
        })
        const data = await res.json()
        if (data.wall) {
          targetWall = data.wall
          const refreshed = await fetch(apiUrl(`/api/rooms/${targetRoomId}`)).then((r) => r.json())
          if (refreshed.room) setRoomProject(refreshed.room)
          loadRoomWallIntoEditor(data.wall)
        }
      } else {
        const res = await fetch(apiUrl(`/api/rooms/${targetRoomId}/walls`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            walls: [
              {
                wallName: file.name.replace(/\.[^/.]+$/, ''),
                wallSlot: slot,
                imageDataUrl: dataUrl,
                width,
                height,
                analyzeWithAi: false,
                walls: isFloorSlot ? floorPolys : [],
              },
            ],
          }),
        })
        const data = await res.json()
        if (data.room) setRoomProject(data.room)
        if (data.addedWalls?.[0]) {
          targetWall = data.addedWalls[0]
          loadRoomWallIntoEditor(data.addedWalls[0])
        }
      }
      setActiveWallSlot(slot)
      if (targetWall && !isFloorSlot) {
        setScanQueueState((prev) => ({ ...prev, [targetWall!.id]: 'photo_added' }))
        setStatusMessage(
          `Photo added for ${slot.toUpperCase()} wall. Click "Sabhi Walls Scan Karein" when ready.`
        )
      } else if (isFloorSlot) {
        setStatusMessage('Optional floor photo added (ready for 3D room).')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setApiError(`Failed to assign wall photo: ${msg}`)
    } finally {
      setIsBusy(false)
    }
  }

  const handleReassignSlot = async (wallId: string, slot: WallSlot) => {
    if (!roomProject) return
    const res = await fetch(apiUrl(`/api/rooms/${roomProject.id}/walls/${wallId}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallSlot: slot }),
    })
    if (res.ok) {
      const refreshed = await fetch(apiUrl(`/api/rooms/${roomProject.id}`)).then((r) => r.json())
      if (refreshed.room) setRoomProject(refreshed.room)
      setActiveWallSlot(slot)
      setStatusMessage(`Assigned wall to ${slot.toUpperCase()} 3D surface.`)
    }
  }

  const handleRoomDimensionsChange = async (dims: {
    roomWidthM?: number
    roomDepthM?: number
    roomHeightM?: number
    cameraPreset?: string
  }) => {
    if (!roomProject) return
    setRoomProject((prev) => (prev ? { ...prev, ...dims } : prev))
    await fetch(apiUrl(`/api/rooms/${roomProject.id}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dims),
    }).catch(() => {})
  }

  const handleCustomDesignFileSelect = async (file: File | undefined) => {
    if (!file) return
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    if (!validTypes.includes(file.type)) {
      setApiError('Please upload a JPG, JPEG, PNG, or WEBP design image.')
      return
    }
    const { dataUrl } = await readAndOptimizeImage(file)
    setCustomDesignDraft({
      rawUrl: dataUrl,
      name: file.name.replace(/\.[^/.]+$/, ''),
      materialType: 'Custom Marble / Tile',
      cropZoom: 1,
    })
  }

  const handleSaveAndApplyCustomDesign = async () => {
    if (!customDesignDraft) return
    setIsBusy(true)
    setApiError('')
    try {
      let targetRoomId = roomProject?.id
      if (!targetRoomId) {
        const crRes = await fetch(apiUrl('/api/rooms'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomName: roomNameDraft || 'Living Room' }),
        })
        if (!crRes.ok) throw new Error(`Backend unavailable (HTTP ${crRes.status})`)
        const cr = await crRes.json()
        targetRoomId = cr.room.id
        setRoomProject(cr.room)
        localStorage.setItem(LAST_ROOM_KEY, targetRoomId!)
      }

      const img = await loadImageElement(customDesignDraft.rawUrl)
      const c = document.createElement('canvas')
      c.width = 640
      c.height = 480
      const ctx = c.getContext('2d')!
      const z = Math.max(1, customDesignDraft.cropZoom || 1)
      const sw = (img?.naturalWidth || 640) / z
      const sh = (img?.naturalHeight || 480) / z
      const sx = ((img?.naturalWidth || 640) - sw) / 2
      const sy = ((img?.naturalHeight || 480) - sh) / 2
      if (img) ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 640, 480)
      const croppedUrl = c.toDataURL('image/jpeg', 0.9)

      const res = await fetch(apiUrl(`/api/rooms/${targetRoomId}/custom-materials`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: customDesignDraft.name,
          materialType: customDesignDraft.materialType,
          referenceImage: croppedUrl,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save custom design')

      await loadImageElement(data.material.referenceImage)
      setCustomMaterials(data.customMaterials || [])
      setCustomDesignDraft(null)
      handleSelectMaterialThumbnail(data.material)
      setStatusMessage(`Uploaded & applied custom design "${data.material.name}" (0 AI calls).`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setApiError(`Custom design upload failed: ${msg}`)
    } finally {
      setIsBusy(false)
    }
  }

  const handleSelectSurface = async (slot: WallSlot) => {
    setActiveWallSlot(slot)
    const existing = roomProject?.walls?.find((w) => w.wallSlot === slot)
    if (existing) {
      loadRoomWallIntoEditor(existing)
      return
    }
    if (slot === 'floor' && roomProject?.id) {
      try {
        const c = document.createElement('canvas')
        c.width = 640
        c.height = 480
        const ctx = c.getContext('2d')!
        ctx.fillStyle = '#EAE4DA'
        ctx.fillRect(0, 0, 640, 480)
        const floorDataUrl = c.toDataURL('image/png')
        const res = await fetch(apiUrl(`/api/rooms/${roomProject.id}/walls`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            walls: [
              {
                wallName: 'Floor',
                wallSlot: 'floor',
                imageDataUrl: floorDataUrl,
                width: 640,
                height: 480,
                analyzeWithAi: false,
                walls: [
                  {
                    id: 'floor-1',
                    label: 'Floor Surface',
                    selected: true,
                    polygon: [
                      { x: 0, y: 0 },
                      { x: 1, y: 0 },
                      { x: 1, y: 1 },
                      { x: 0, y: 1 },
                    ],
                  },
                ],
              },
            ],
          }),
        })
        const data = await res.json()
        if (data.room) setRoomProject(data.room)
        if (data.addedWalls?.[0]) loadRoomWallIntoEditor(data.addedWalls[0])
      } catch {
        // ignore
      }
    }
  }

  const handleSelectMaterialThumbnail = async (mat: Material) => {
    if (mat?.isCustom && mat?.referenceImage) {
      await loadImageElement(mat.referenceImage)
    }
    const autoMode = detectMaterialLayoutMode(mat, 'auto')
    const nextGrid: GridConfig = {
      ...gridConfig,
      mode: 'auto',
      layoutMode: autoMode,
      slabMode: autoMode === 'marble_slab' ? 'full_slab' : gridConfig.slabMode,
    }
    setGridConfig(nextGrid)
    setPendingMaterial(mat)
    onSelectMaterial(mat)
    const nextLayout = computeSurfaceLayout({
      surfaceWidthMm: surfaceDimsMm.surfaceWidthMm,
      surfaceHeightMm: surfaceDimsMm.surfaceHeightMm,
      materialWidthMm: nextGrid.tileWidthMm,
      materialHeightMm: nextGrid.tileHeightMm,
      slabWidthMm: nextGrid.slabWidthMm,
      slabHeightMm: nextGrid.slabHeightMm,
      groutMm: nextGrid.groutMm,
      panelGapMm: nextGrid.panelGapMm,
      orientation: nextGrid.orientation,
      layoutMode: autoMode,
      slabMode: nextGrid.slabMode,
      tilePattern: nextGrid.tilePattern,
    })
    const hasSelectedWall = walls.some((w) => w.selected && w.polygon?.length >= 3)
    if (!hasSelectedWall) {
      setDesignedImage(null)
      setResultMode(null)
      setStatusMessage(
        `Selected "${mat.name}". Upload a wall photo and run AI wall analysis to preview it on your wall.`
      )
    } else {
      applyMaterialLocally(mat, walls, exclusions, activeVariation, {
        ...nextGrid,
        cols: nextLayout.columns,
        rows: nextLayout.rows,
        showGrid: nextLayout.showGrid,
        showGridLines: nextLayout.showGrid,
        groutMm: nextLayout.effectiveGroutMm,
      })
    }
    if (roomProject && activeRoomWallId && !isHydratingWallRef.current) {
      syncActiveWallToRoom({
        materialId: mat.id,
        materialType: mat.materialType || mat.subcategory || null,
        layoutMode: autoMode,
        slabMode: nextGrid.slabMode,
        gridMode: 'auto',
        gridColumns: nextLayout.columns,
        gridRows: nextLayout.rows,
        showGrid: nextLayout.showGrid,
        designStatus: hasSelectedWall ? 'designed' : 'draft',
      }, true)
    }
  }

  const handleOptionalAiRender = async () => {
    const mat = pendingMaterial || selectedMaterial
    if (!mat || !loadedImageRef.current) return
    const selectedWalls = walls.filter((w) => w.selected && w.polygon?.length >= 3)
    if (selectedWalls.length === 0) {
      setApiError('Please trace or select a wall polygon first.')
      setDrawMode('wall-poly')
      return
    }

    setIsBusy(true)
    setApiError('')
    setCurrentStage(5)
    setStatusMessage(`Requesting optional photorealistic AI render (${aiModel})…`)

    try {
      const { dataUrl: imageDataUrl, width, height } = imageElementToPngDataUrl(
        loadedImageRef.current,
        1024
      )
      const maskDataUrl = buildWallEditMaskDataUrl({
        width,
        height,
        wallPolygons: selectedWalls.map((w) => w.polygon),
        exclusions,
      })
      const materialRefDataUrl = getMaterialPreviewDataUrl(mat)

      const res = await fetch(apiUrl('/api/wall/generate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          roomId: roomProject?.id,
          wallId: activeRoomWallId,
          materialId: mat.id,
          customMaterialName: mat.isCustom ? mat.name : undefined,
          customMaterialType: mat.isCustom ? mat.materialType : undefined,
          imageDataUrl,
          maskDataUrl,
          materialRefDataUrl,
          variation: activeVariation.id,
          model: aiModel,
          wallLabel: selectedWalls.map((w) => w.label).join(', '),
          exclusionsSummary: exclusions.map((e) => e.label || e.type).join(', '),
        }),
      })
      const data = await res.json()
      if (data.projectId) setProjectId(data.projectId)

      if (!res.ok || data.mode !== 'ai' || !data.imageDataUrl) {
        setApiError(
          data.userMessage ||
            `Optional AI render unavailable (${data.classification || res.status}). Local preview remains active.`
        )
        setCurrentStage(0)
        return
      }

      setDesignedImage(data.imageDataUrl)
      setResultMode('ai')
      setViewMode('compare')
      setCurrentStage(7)
      setStatusMessage(`Photorealistic AI Result ready (${data.model}).`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setApiError(`Optional AI render failed: ${msg}. Local preview remains active.`)
      setCurrentStage(0)
    } finally {
      setIsBusy(false)
    }
  }

  const handleSaveFinalDesign = async () => {
    const mat = pendingMaterial || selectedMaterial
    if (!mat || !designedImage) {
      setApiError('Select a material to preview before saving the final design.')
      return
    }
    setIsBusy(true)
    setCurrentStage(6)
    try {
      const origPng = loadedImageRef.current
        ? imageElementToPngDataUrl(loadedImageRef.current, 1024).dataUrl
        : originalImage.url
      const res = await fetch(apiUrl('/api/wall/save-design'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          materialId: mat.id,
          finalSavedImage: designedImage,
          originalImage: origPng,
          roomLabel: originalImage.name,
          provider: resultMode === 'ai' ? 'gemini' : 'local-canvas',
          modelName: resultMode === 'ai' ? aiModel : 'perspective-mapper',
          variation: activeVariation.id,
        }),
      })
      const data = await res.json()
      if (data.projectId) {
        setProjectId(data.projectId)
        localStorage.setItem(LAST_PROJECT_KEY, data.projectId)
      }
      setCurrentStage(7)
      setStatusMessage(`Final design "${mat.name}" saved to database (Project ${data.projectId}).`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setApiError(`Failed to save design: ${msg}`)
    } finally {
      setIsBusy(false)
    }
  }

  const getNormalizedPoint = (e: React.PointerEvent<HTMLDivElement>): Point2D => {
    const rect = stageRef.current!.getBoundingClientRect()
    return {
      x: Number(Math.min(0.99, Math.max(0.01, (e.clientX - rect.left) / rect.width)).toFixed(4)),
      y: Number(Math.min(0.99, Math.max(0.01, (e.clientY - rect.top) / rect.height)).toFixed(4)),
    }
  }

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current) return
    if (drawMode === 'wall-poly') {
      setDraftPoints((prev) => [...prev, getNormalizedPoint(e)])
    } else if (drawMode === 'exclusion-box') {
      setExclStart(getNormalizedPoint(e))
    }
  }

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stageRef.current || !draggingVertex) return
    const pt = getNormalizedPoint(e)
    setWalls((prev) =>
      prev.map((w, wIdx) =>
        wIdx === draggingVertex.wallIdx
          ? { ...w, polygon: w.polygon.map((p, pIdx) => (pIdx === draggingVertex.ptIdx ? pt : p)) }
          : w
      )
    )
  }

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingVertex) {
      setDraggingVertex(null)
      if (pendingMaterial) applyMaterialLocally(pendingMaterial)
    }
    if (drawMode === 'exclusion-box' && exclStart && stageRef.current) {
      const end = getNormalizedPoint(e)
      const minX = Math.min(exclStart.x, end.x)
      const minY = Math.min(exclStart.y, end.y)
      const maxX = Math.max(exclStart.x, end.x)
      const maxY = Math.max(exclStart.y, end.y)
      if (maxX - minX > 0.02 && maxY - minY > 0.02) {
        const nextExcl: ExclusionObject[] = [
          ...exclusions,
          {
            id: `excl-manual-${Date.now()}`,
            type: 'manual',
            label: `Protected Object ${exclusions.length + 1}`,
            polygon: [
              { x: minX, y: minY },
              { x: maxX, y: minY },
              { x: maxX, y: maxY },
              { x: minX, y: maxY },
            ],
          },
        ]
        setExclusions(nextExcl)
        if (pendingMaterial) applyMaterialLocally(pendingMaterial, walls, nextExcl)
      }
      setExclStart(null)
      setDrawMode('none')
    }
  }

  const handleScanAllWalls = async () => {
    if (!roomProject || isScanningAll) return
    const wallTargets = roomProject.walls.filter((w) => w.wallSlot !== 'floor')
    if (wallTargets.length === 0) return

    const isAlreadyDone = (w: RoomWall) =>
      w.scanStatus === 'scan_completed' ||
      w.scanStatus === 'cached_scan_reused' ||
      w.scanStatus === 'scanned' ||
      w.scanStatus === 'cached'

    const pending = wallTargets.filter((w) => !isAlreadyDone(w))
    if (pending.length === 0) {
      setWorkflowStep(3)
      return
    }

    setIsScanningAll(true)
    setWorkflowStep(2)
    let doneCount = wallTargets.length - pending.length
    const total = wallTargets.length
    setScanProgressText(`${doneCount} of ${total} Walls Scan Ho Chuki Hain`)

    const initialQueue: Record<string, SequentialScanStatus> = {}
    for (const w of pending) initialQueue[w.id] = 'waiting'
    setScanQueueState((prev) => ({ ...prev, ...initialQueue }))

    for (const w of pending) {
      setScanQueueState((prev) => ({ ...prev, [w.id]: 'scanning' }))
      const result = await scanRoomWallById(roomProject.id, w.id, null, null, false)
      if (result) {
        doneCount += 1
        setScanQueueState((prev) => ({ ...prev, [w.id]: 'scan_complete' }))
      } else {
        setScanQueueState((prev) => ({ ...prev, [w.id]: 'scan_failed' }))
      }
      setScanProgressText(`${doneCount} of ${total} Walls Scan Ho Chuki Hain`)
    }

    setIsScanningAll(false)
    if (doneCount > 0) {
      setStatusMessage(`${doneCount} of ${total} walls scanned. Choose designs for each wall!`)
    }
  }

  const handleRetryWallScan = async (wallId: string) => {
    if (!roomProject || isScanningAll) return
    setScanQueueState((prev) => ({ ...prev, [wallId]: 'scanning' }))
    const result = await scanRoomWallById(roomProject.id, wallId, null, null, false)
    setScanQueueState((prev) => ({
      ...prev,
      [wallId]: result ? 'scan_complete' : 'scan_failed',
    }))
  }

  const handleUndoRoom = () => {
    if (undoStack.length === 0 || !roomProject) return
    const prevJson = undoStack[undoStack.length - 1]
    setUndoStack((s) => s.slice(0, -1))
    setRedoStack((s) => [...s, JSON.stringify(roomProject)])
    const restored: RoomProject = JSON.parse(prevJson)
    setRoomProject(restored)
    const active = restored.walls?.find((w) => w.id === activeRoomWallId) || restored.walls?.[0]
    if (active) loadRoomWallIntoEditor(active)
    setStatusMessage('Undid last wall design change.')
  }

  const handleRedoRoom = () => {
    if (redoStack.length === 0 || !roomProject) return
    const nextJson = redoStack[redoStack.length - 1]
    setRedoStack((s) => s.slice(0, -1))
    setUndoStack((s) => [...s, JSON.stringify(roomProject)])
    const restored: RoomProject = JSON.parse(nextJson)
    setRoomProject(restored)
    const active = restored.walls?.find((w) => w.id === activeRoomWallId) || restored.walls?.[0]
    if (active) loadRoomWallIntoEditor(active)
    setStatusMessage('Redid wall design change.')
  }

  const handleOpenSavedProjects = async () => {
    setSavedProjectsOpen(true)
    setSavedProjectsLoading(true)
    try {
      const res = await fetch(apiUrl('/api/rooms'))
      const data = await res.json()
      setSavedRoomsList(Array.isArray(data.rooms) ? data.rooms : [])
    } catch {
      setSavedRoomsList([])
    } finally {
      setSavedProjectsLoading(false)
    }
  }

  const handleOpenSavedRoom = async (roomId: string) => {
    setSavedProjectsOpen(false)
    try {
      const res = await fetch(apiUrl(`/api/rooms/${roomId}`))
      const data = await res.json()
      if (!data.room) return
      const room: RoomProject = data.room
      setRoomProject(room)
      setRoomNameDraft(room.roomName)
      localStorage.setItem(LAST_ROOM_KEY, room.id)
      const combinedMats = [...(room.customMaterials || []), ...materials]
      if (room.customMaterials) setCustomMaterials(room.customMaterials)
      if (room.walls?.length > 0) {
        loadRoomWallIntoEditor(room.walls[0], combinedMats)
        const previews: Record<string, string> = {}
        const tex3D: Record<string, string> = {}
        for (const w of room.walls) {
          const hasMask = Array.isArray(w.walls) && w.walls.some((p) => p.polygon?.length >= 3)
          const m = combinedMats.find((item) => item.id === w.design?.materialId)
          let designedUrl: string | null = null
          if (m && hasMask) {
            designedUrl = await renderRoomWallPreview(w, m)
            if (designedUrl) previews[w.id] = designedUrl
          }
          const t = await build3DTextureForWall(w, designedUrl)
          if (t) tex3D[w.id] = t
        }
        setRoomPreviewMap(previews)
        setRoom3DTextureMap(tex3D)
      }
      computeWorkflowFromRoom(room)
      setStatusMessage(`Loaded room project "${room.roomName}" (0 AI calls).`)
    } catch {
      setApiError('Unable to load saved room project.')
    }
  }

  const handleCreate3DRoom = async () => {
    if (!canCreate3DRoom || !roomProject) {
      setApiError(
        `Cannot create 3D room yet. Missing: ${missingRequirements.join(', ')}.`
      )
      return
    }
    const nextTex3D: Record<string, string> = { ...room3DTextureMap }
    for (const w of roomProject.walls) {
      if (!nextTex3D[w.id]) {
        const designedUrl = roomPreviewMap[w.id] || w.design?.savedPreview || null
        const t = await build3DTextureForWall(w, designedUrl)
        if (t) nextTex3D[w.id] = t
      }
    }
    setRoom3DTextureMap(nextTex3D)
    localStorage.setItem(`atelier_3d_created_${roomProject.id}`, '1')
    setIs3DCreated(true)
    setRoomNeedsUpdate(false)
    setStudioWorkspaceView('3d')
    setWorkflowStep(5)
    setStatusMessage('3D Room created from your 4 scanned walls with floor excluded (0 AI calls).')
  }

  const handleDownload = () => {
    if (studioWorkspaceView === '3d' && snapshot3DFnRef.current) {
      const snap = snapshot3DFnRef.current()
      if (snap) {
        const link = document.createElement('a')
        link.href = snap
        link.download = `atelier-3d-room-${roomProject?.roomName || 'design'}.png`
        link.click()
        return
      }
    }
    const href = viewMode === 'original' ? originalImage.url : designedImage || originalImage.url
    const link = document.createElement('a')
    link.href = href
    const slug = selectedMaterial && viewMode !== 'original' ? selectedMaterial.id : 'original-wall'
    link.download = `atelier-wall-${slug}.png`
    link.click()
  }

  const categoryMaterials = useMemo(
    () =>
      studioCategory === 'all'
        ? [...customMaterials, ...materials]
        : materials.filter((m) => m.categoryId === studioCategory),
    [customMaterials, materials, studioCategory]
  )
  const colorOptions = useMemo(
    () => [...new Set(categoryMaterials.map((m) => m.color))].sort(),
    [categoryMaterials]
  )
  const textureOptions = useMemo(
    () => [...new Set(categoryMaterials.map((m) => m.textureType))].sort(),
    [categoryMaterials]
  )
  const finishOptions = useMemo(
    () => [...new Set(categoryMaterials.map((m) => m.finishType))].sort(),
    [categoryMaterials]
  )
  const rightSidebarMaterials = useMemo(
    () =>
      categoryMaterials.filter((m) => {
        if (colorFilter !== 'all' && m.color !== colorFilter) return false
        if (textureFilter !== 'all' && m.textureType !== textureFilter) return false
        if (finishFilter !== 'all' && m.finishType !== finishFilter) return false
        return true
      }),
    [categoryMaterials, colorFilter, textureFilter, finishFilter]
  )

  const handleSelectCategory = (catId: string) => {
    setStudioCategory(catId)
    setColorFilter('all')
    setTextureFilter('all')
    setFinishFilter('all')
  }

  const isFavorite = Boolean(pendingMaterial && favorites.includes(pendingMaterial.id))

  return (
    <section id="studio" className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B68F5E]">
            One-Time AI Analysis · Unlimited Local Material Previews
          </p>
          <h2 className="font-display mt-2 text-3xl font-semibold text-[#1C1B19] sm:text-4xl">
            AI Smart Wall Studio
          </h2>
        </div>
      </div>

      {(isBusy || currentStage > 0) && (
        <div className="mt-5 rounded-2xl border border-[#E5DDD0] bg-white p-3.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {PIPELINE_STAGES.map((st) => {
              const done = currentStage > st.id || currentStage === 7
              const active = isBusy && currentStage === st.id
              return (
                <div
                  key={st.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                    done
                      ? 'border-[#B68F5E]/40 bg-[#FAF6EF] text-[#1C1B19]'
                      : active
                        ? 'border-[#1C1B19] bg-[#1C1B19] text-white'
                        : 'border-[#EFE8DC] bg-[#FAF8F5] text-[#9A9286]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#B68F5E]" />
                  ) : active ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C6A77D]" />
                  ) : (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current text-[10px]">
                      {st.id}
                    </span>
                  )}
                  <span className="truncate">{st.label}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {((quotaExhausted && !quotaNoticeDismissed) || (!quotaExhausted && apiError)) && (
        <div
          data-testid="studio-quota-notice"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <p className="flex-1 font-medium">
            {quotaExhausted
              ? 'Daily AI scan limit reached. Your existing scanned walls and material previews are still available. Try again after your API quota resets.'
              : apiError}
          </p>
          <button
            type="button"
            onClick={() => {
              if (quotaExhausted) setQuotaNoticeDismissed(true)
              setApiError('')
            }}
            className="rounded-lg p-1 text-amber-800 hover:bg-amber-100"
            aria-label="Dismiss notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-5">
        <StudioStepper
          currentStep={workflowStep}
          onSelectStep={(step) => {
            if (step >= 3 && !canCreate3DRoom) {
              setApiError(`Complete all 4 wall photos & scans first. Missing: ${missingRequirements.join(', ')}.`)
              return
            }
            if (step >= 5 && !is3DCreated) {
              setApiError('Click "3D Room Banayein" to create your 3D room first.')
              return
            }
            setWorkflowStep(step)
            if (step === 4 || step === 5) {
              setStudioWorkspaceView('3d')
            } else if (step === 3) {
              setStudioWorkspaceView('wall')
            }
          }}
          advancedMode={advancedMode}
          onToggleAdvancedMode={setAdvancedMode}
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onUndo={handleUndoRoom}
          onRedo={handleRedoRoom}
          onOpenSavedProjects={handleOpenSavedProjects}
          autoSaveStatus={autoSaveStatus}
          has3DRoom={is3DCreated}
          canAccessDesign={canCreate3DRoom}
          canAccess3D={is3DCreated}
        />
      </div>

      {roomNeedsUpdate && (
        <div
          data-testid="room-needs-update-banner"
          className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950"
        >
          <span>
            3D room needs an update because a wall photo was removed. Upload &amp; scan all 4 walls,
            then click &ldquo;3D Room Banayein&rdquo;.
          </span>
          <button
            type="button"
            onClick={() => setRoomNeedsUpdate(false)}
            className="rounded-lg p-1 text-amber-800 hover:bg-amber-100"
            aria-label="Dismiss update notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {isRestoringRoom ? (
        <div
          data-testid="studio-restoring"
          className="mt-5 flex flex-col items-center justify-center rounded-3xl border border-[#E5DDD0] bg-white p-12 text-center shadow-xs"
        >
          <Loader2 className="h-8 w-8 animate-spin text-[#B68F5E]" />
          <p className="mt-3 text-sm font-semibold text-[#1C1B19]">
            Restoring your saved room project…
          </p>
        </div>
      ) : workflowStep <= 2 ? (
        <div className="mt-5">
          <WallUploadStep
            roomWalls={roomProject?.walls || []}
            previewMap={roomPreviewMap}
            scanQueueState={scanQueueState}
            isScanningAll={isScanningAll}
            scanProgressText={scanProgressText}
            onUploadPhoto={handleAssignWallPhoto}
            onRequestRemovePhoto={(wall, title) => setRemovePhotoTarget({ wall, title })}
            onPreviewWall={(wall, title) => setWallPreviewTarget({ wall, title })}
            onScanAllWalls={handleScanAllWalls}
            onRetryWallScan={handleRetryWallScan}
            onProceedToDesign={() => {
              if (!canCreate3DRoom) {
                setApiError(`Complete all 4 wall scans first. Missing: ${missingRequirements.join(', ')}.`)
                return
              }
              setWorkflowStep(3)
              setStudioWorkspaceView('wall')
            }}
          />
        </div>
      ) : (
        <>
      <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#E5DDD0] bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={roomNameDraft}
              onChange={(e) => setRoomNameDraft(e.target.value)}
              onBlur={async () => {
                if (roomProject && roomNameDraft.trim() && roomNameDraft !== roomProject.roomName) {
                  const res = await fetch(apiUrl(`/api/rooms/${roomProject.id}`), {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ roomName: roomNameDraft.trim() }),
                  })
                  const data = await res.json()
                  if (data.room) setRoomProject(data.room)
                }
              }}
              aria-label="Room project name"
              placeholder="Room Name (e.g. Living Room)"
              className="rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#1C1B19] outline-none focus:border-[#B68F5E]"
            />
            <button
              type="button"
              onClick={() => handleCreateRoom(roomNameDraft)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD7CA] bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#1C1B19] hover:border-[#B68F5E]"
            >
              <FolderPlus className="h-3.5 w-3.5 text-[#B68F5E]" />
              New Room
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] p-1">
              <button
                type="button"
                onClick={() => setStudioWorkspaceView('wall')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold ${
                  studioWorkspaceView === 'wall' ? 'bg-[#1C1B19] text-white' : 'text-[#5D574F]'
                }`}
              >
                Individual Wall
              </button>
              <button
                type="button"
                disabled={!canCreate3DRoom}
                onClick={handleCreate3DRoom}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                  studioWorkspaceView === '3d' ? 'bg-[#1C1B19] text-white' : 'text-[#5D574F]'
                }`}
              >
                <Box className="h-3 w-3" />
                Combined 3D Room
              </button>
            </div>
            {roomProject && (
              <button
                type="button"
                onClick={handleSaveCompleteRoom}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B68F5E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9E7A4D]"
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                Save Room
              </button>
            )}
          </div>
        </div>

        <div className="flex gap-2.5 overflow-x-auto pb-1.5 snap-x sm:grid sm:grid-cols-3 md:grid-cols-5 sm:overflow-visible sm:pb-0">
          {(
            [
              { slot: 'front', label: 'Front Wall' },
              { slot: 'left', label: 'Left Wall' },
              { slot: 'right', label: 'Right Wall' },
              { slot: 'back', label: 'Back Wall' },
              { slot: 'floor', label: 'Floor' },
            ] as { slot: WallSlot; label: string }[]
          ).map(({ slot, label }) => {
            const rw = roomProject?.walls?.find((w) => w.wallSlot === slot) || null
            const isActive = rw ? rw.id === activeRoomWallId : activeWallSlot === slot
            const isScanning = Boolean(rw && scanningWallId === rw.id)
            const status = isScanning
              ? 'scan_in_progress'
              : rw?.scanStatus || (rw ? (slot === 'floor' ? 'floor_surface' : 'scan_pending') : 'not_uploaded')
            const hasFailed =
              status === 'scan_failed' ||
              status === 'daily_quota_exhausted' ||
              status === 'temporary_rate_limit'
            const matName = rw?.design?.materialId
              ? allMaterials.find((m) => m.id === rw.design?.materialId)?.name
              : null

            return (
              <div
                key={slot}
                data-testid={`wall-card-${slot}`}
                onClick={() => handleSelectSurface(slot)}
                className={`min-w-[152px] shrink-0 snap-start cursor-pointer rounded-xl border p-2.5 transition sm:min-w-0 ${
                  isActive
                    ? 'border-[#1C1B19] bg-[#FAF6EF] ring-1 ring-[#1C1B19]'
                    : 'border-[#E5DDD0] bg-[#FAF8F5] hover:border-[#B68F5E]'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-[#EAE3D8]">
                  {rw ? (
                    <img
                      src={roomPreviewMap[rw.id] || rw.originalImage}
                      alt={label}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[11px] font-medium text-[#8C8478]">
                      No photo
                    </div>
                  )}
                  <span
                    className={`absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                      status === 'scan_completed' ||
                      status === 'cached_scan_reused' ||
                      status === 'scanned' ||
                      status === 'cached'
                        ? 'bg-emerald-700 text-white'
                        : status === 'scan_in_progress'
                          ? 'bg-[#1C1B19] text-white'
                          : hasFailed
                            ? 'bg-red-600 text-white'
                            : 'bg-white/90 text-[#5D574F]'
                    }`}
                  >
                    {status}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-1">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#1C1B19]">{label}</p>
                    <p className="truncate text-[10px] text-[#756E64]">
                      {matName || (rw ? rw.wallName : 'Upload photo')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {rw && (
                      <button
                        type="button"
                        onClick={() => setWallPreviewTarget({ wall: rw, title: label })}
                        title="Photo Dekhein"
                        aria-label={`Preview ${label}`}
                        className="rounded-lg border border-[#DFD7CA] bg-white p-1 text-[#1C1B19] hover:border-[#B68F5E]"
                      >
                        <Eye className="h-3 w-3" />
                      </button>
                    )}
                    <label className="cursor-pointer rounded-lg border border-[#DFD7CA] bg-white px-2 py-1 text-[10px] font-semibold text-[#1C1B19] hover:border-[#B68F5E]">
                      {rw ? 'Photo Badlein' : 'Upload'}
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        className="hidden"
                        data-testid={`upload-wall-${slot}`}
                        onChange={(e) => {
                          handleAssignWallPhoto(slot, e.target.files?.[0])
                          e.target.value = ''
                        }}
                      />
                    </label>
                    {rw && (
                      <button
                        type="button"
                        onClick={() => setRemovePhotoTarget({ wall: rw, title: label })}
                        title="Photo Hatayein"
                        aria-label={`Remove ${label} photo`}
                        className="rounded-lg border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                    {rw && hasFailed && (
                      <button
                        type="button"
                        disabled={quotaExhausted || Boolean(scanningWallId)}
                        title={
                          quotaExhausted
                            ? 'Daily AI scan limit reached — retry after API quota resets'
                            : 'Retry AI wall scan'
                        }
                        onClick={() => scanRoomWallById(roomProject!.id, rw.id, null, null, false)}
                        className="rounded-lg bg-[#1C1B19] px-2 py-1 text-[10px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {roomProject && roomProject.walls?.length >= 2 && pendingMaterial && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8DC] pt-2 text-xs">
            <span className="text-[#5D574F]">Explicit Bulk Action (never automatic):</span>
            {pendingBulkAction ? (
              <div className="flex items-center gap-2">
                <span className="font-medium text-amber-800">
                  Overwrite all {roomProject.walls.length} walls with &ldquo;{pendingMaterial.name}&rdquo;?
                </span>
                <button
                  type="button"
                  onClick={() =>
                    executeBulkApply(
                      roomProject.walls.map((w) => w.id),
                      pendingMaterial
                    )
                  }
                  className="rounded-lg bg-[#1C1B19] px-2.5 py-1 font-semibold text-white"
                >
                  Confirm Bulk Apply
                </button>
                <button
                  type="button"
                  onClick={() => setPendingBulkAction(null)}
                  className="rounded-lg border border-[#DFD7CA] px-2.5 py-1 font-medium"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPendingBulkAction({ scope: 'all' })}
                className="rounded-lg border border-[#DFD7CA] bg-[#FAF8F5] px-2.5 py-1 font-semibold text-[#1C1B19] hover:border-[#B68F5E]"
              >
                Apply &ldquo;{pendingMaterial.name}&rdquo; to All Walls…
              </button>
            )}
          </div>
        )}
      </div>

      <div className="mt-5 flex items-center gap-2 overflow-x-auto rounded-2xl border border-[#E5DDD0] bg-white p-2.5 sm:flex-wrap">
        <button
          type="button"
          onClick={() => handleSelectCategory('all')}
          className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:px-4 ${
            studioCategory === 'all'
              ? 'bg-[#1C1B19] text-white'
              : 'bg-[#FAF8F5] text-[#4A4640] hover:bg-[#F2ECE3]'
          }`}
        >
          All ({materials.length})
        </button>
        {categories.map((cat) => {
          const active = studioCategory === cat.id
          const count = materials.filter((m) => m.categoryId === cat.id).length
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id)}
              className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:px-4 ${
                active
                  ? 'bg-[#1C1B19] text-white'
                  : 'bg-[#FAF8F5] text-[#4A4640] hover:bg-[#F2ECE3]'
              }`}
            >
              {CATEGORY_SHORT_LABELS[cat.id] || cat.name} ({count})
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => setIsSidebarCollapsed((c) => !c)}
          className="ml-auto hidden shrink-0 items-center gap-1.5 rounded-xl border border-[#DFD7CA] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#1C1B19] transition hover:border-[#B68F5E] lg:inline-flex"
          title={isSidebarCollapsed ? 'Show Material Designs sidebar' : 'Collapse Material Designs sidebar'}
        >
          {isSidebarCollapsed ? (
            <>
              <PanelRightOpen className="h-3.5 w-3.5 text-[#B68F5E]" />
              Show Materials ({rightSidebarMaterials.length})
            </>
          ) : (
            <>
              <PanelRightClose className="h-3.5 w-3.5 text-[#B68F5E]" />
              Expand Preview
            </>
          )}
        </button>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <div
          className={`${isSidebarCollapsed ? 'lg:col-span-12' : 'lg:col-span-7'} flex min-w-0 flex-col gap-3.5`}
        >
          {studioWorkspaceView === '3d' ? (
            <>
              <RoomCube3D
                roomWalls={roomProject?.walls || []}
                activeWallId={activeRoomWallId}
                activeWallSlot={activeWallSlot}
                selectedWallIds={selectedWallIds}
                onToggleSelectWall={(id) =>
                  setSelectedWallIds((ids) =>
                    ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
                  )
                }
                onSelectWallBySlot={handleSelectSurface}
                onAssignWallPhoto={handleAssignWallPhoto}
                onReassignSlot={handleReassignSlot}
                onRemoveWall={handleDeleteRoomWall}
                previewMap={room3DTextureMap}
                roomWidthM={roomProject?.roomWidthM ?? 4.8}
                roomDepthM={roomProject?.roomDepthM ?? 4.2}
                roomHeightM={roomProject?.roomHeightM ?? 2.9}
                onDimensionsChange={handleRoomDimensionsChange}
                cameraPreset={roomProject?.cameraPreset || 'perspective'}
                onCameraPresetChange={(preset) =>
                  handleRoomDimensionsChange({ cameraPreset: preset })
                }
                gridCols={effectiveCols}
                gridRows={effectiveRows}
                showGrid={effectiveShowGrid}
                selectedWallShowGrid={gridConfig.showGrid}
                onGridColsChange={setHorizontalGridExact}
                onGridRowsChange={setVerticalGridExact}
                onToggleSelectedWallGrid={() =>
                  setGridConfig((g) => ({
                    ...g,
                    showGrid: !g.showGrid,
                    showGridLines: !g.showGrid,
                  }))
                }
                globalShowGrid={show3DGrid}
                onToggleGlobalGrid={() => {
                  const next = !show3DGrid
                  setShow3DGrid(next)
                  if (roomProject) {
                    localStorage.setItem(`atelier_3d_show_grid_${roomProject.id}`, next ? '1' : '0')
                  }
                }}
                tilePattern={activeLayout.effectivePattern}
                groutColor={gridConfig.groutColor}
                groutOpacity={gridConfig.groutOpacity}
                onRegisterSnapshot={(fn) => {
                  snapshot3DFnRef.current = fn
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5DDD0] bg-white p-3.5 shadow-xs">
                <p className="text-xs text-[#68635B]">
                  Click any wall in 3D or above, then pick a material on the right to edit live (0 AI
                  credits).
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {roomProject && (
                    <button
                      type="button"
                      onClick={() => {
                        handleSaveCompleteRoom()
                        setWorkflowStep(6)
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1C1B19] bg-white px-4 py-2 text-xs font-semibold text-[#1C1B19] hover:bg-[#FAF8F5]"
                    >
                      <BookmarkCheck className="h-3.5 w-3.5 text-[#B68F5E]" />
                      Design Save Karein
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      handleDownload()
                      setWorkflowStep(6)
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#B68F5E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E7A4D]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download 3D Room
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5DDD0] bg-white px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      handleFile(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C1B19] px-3 py-2 text-xs font-semibold text-white hover:bg-[#33302C]"
                  >
                    <Upload className="h-3.5 w-3.5 text-[#C6A77D]" />
                    {originalImage.isCustom ? 'Replace Photo' : 'Upload Photo'}
                  </button>

                  {originalImage.isCustom && (
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      className="rounded-xl border border-[#E5DDD0] p-2 text-[#68635B] hover:bg-[#FAF8F5]"
                      title="Remove uploaded photo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy || Boolean(scanningWallId) || quotaExhausted}
                    onClick={() => runRoomAnalysis(loadedImageRef.current, false)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-2.5 py-2 text-xs font-semibold text-[#1C1B19] hover:border-[#B68F5E] disabled:cursor-not-allowed disabled:opacity-40"
                    title={
                      quotaExhausted
                        ? 'Daily AI scan limit reached — retry after API quota resets'
                        : 'Run one-time AI wall analysis (reuses cached result if unchanged)'
                    }
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                    {scanningWallId ? 'Scanning…' : 'Analyze Wall'}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                    aria-label="Zoom out"
                    className="rounded-lg border border-[#E5DDD0] p-1.5 text-[#4A4640]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[36px] text-center text-[11px] font-semibold">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                    aria-label="Zoom in"
                    className="rounded-lg border border-[#E5DDD0] p-1.5 text-[#4A4640]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-[11px] font-medium"
                  >
                    Fit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZoom(1)
                      setViewMode('original')
                      setDrawMode('none')
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5DDD0] px-2 py-1 text-[11px] font-medium"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullscreen(true)}
                    aria-label="Fullscreen preview"
                    className="rounded-lg border border-[#E5DDD0] p-1.5 text-[#4A4640]"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="inline-flex rounded-xl border border-[#E5DDD0] bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setViewMode('original')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      viewMode === 'original' ? 'bg-[#1C1B19] text-white' : 'text-[#5D574F]'
                    }`}
                  >
                    Original
                  </button>
                  <button
                    type="button"
                    disabled={!designedImage}
                    onClick={() => setViewMode('compare')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40 ${
                      viewMode === 'compare' && designedImage ? 'bg-[#1C1B19] text-white' : 'text-[#5D574F]'
                    }`}
                  >
                    Before / After Slider
                  </button>
                  <button
                    type="button"
                    disabled={!designedImage}
                    onClick={() => setViewMode('designed')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-40 ${
                      viewMode === 'designed' && designedImage ? 'bg-[#1C1B19] text-white' : 'text-[#5D574F]'
                    }`}
                  >
                    Designed
                  </button>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    data-testid="individual-grid-toggle-btn"
                    onClick={() =>
                      setGridConfig((g) => ({
                        ...g,
                        showGrid: !g.showGrid,
                        showGridLines: !g.showGrid,
                      }))
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold transition ${
                      gridConfig.showGrid
                        ? 'border-[#1C1B19] bg-[#1C1B19] text-white'
                        : 'border-[#DFD7CA] bg-white text-[#1C1B19] hover:border-[#B68F5E]'
                    }`}
                  >
                    <Grid3X3 className="h-3.5 w-3.5" />
                    {gridConfig.showGrid ? 'Hide Grid' : 'Show Grid'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMaskOverlay((s) => !s)}
                    className="inline-flex items-center gap-1 font-medium text-[#B68F5E]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {showMaskOverlay ? 'Hide Wall Mask' : 'Show Wall Mask'}
                  </button>
                  <span className="text-[#6E675E]">Walls: {walls.length}</span>
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setIsDraggingFile(true)
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setIsDraggingFile(false)
                  handleFile(e.dataTransfer.files?.[0])
                }}
                className={`relative flex min-h-[260px] items-center justify-center overflow-auto rounded-3xl border bg-[#EAE3D8] p-2 shadow-lg sm:min-h-[380px] sm:p-3 lg:min-h-[450px] ${
                  isDraggingFile ? 'border-[#B68F5E] ring-4 ring-[#B68F5E]/25' : 'border-[#DFD7CA]'
                }`}
              >
                <div
                  ref={stageRef}
                  onPointerDown={handleStagePointerDown}
                  onPointerMove={handleStagePointerMove}
                  onPointerUp={handleStagePointerUp}
                  style={{
                    transform: `scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                  className={`relative inline-block max-w-full overflow-hidden rounded-2xl bg-[#DCD4C8] transition-transform duration-200 select-none ${
                    drawMode !== 'none' ? 'cursor-crosshair' : ''
                  }`}
                >
                  {originalImage.url && (
                    <img
                      src={viewMode === 'original' || !designedImage ? originalImage.url : designedImage}
                      alt={viewMode === 'original' ? 'Original Wall' : 'Designed Wall'}
                      className="block max-h-[520px] h-auto w-auto max-w-full"
                      draggable={false}
                    />
                  )}

                  {drawMode === 'none' && viewMode === 'compare' && designedImage && originalImage.url && (
                    <>
                      <div
                        className="absolute inset-0 overflow-hidden"
                        style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                      >
                        <img
                          src={originalImage.url}
                          alt="Original Wall"
                          className="h-full w-full object-cover"
                          draggable={false}
                        />
                      </div>
                      <div
                        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow"
                        style={{ left: `${sliderPos}%` }}
                      >
                        <div className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#DFD7CA] bg-white text-[#1C1B19] shadow-xl">
                          <SlidersHorizontal className="h-4 w-4" />
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={sliderPos}
                        onChange={(e) => setSliderPos(Number(e.target.value))}
                        aria-label="Before and after comparison slider"
                        className="absolute inset-0 z-10 h-full w-full cursor-ew-resize opacity-0"
                      />
                    </>
                  )}

                  {(showMaskOverlay || drawMode !== 'none' || (gridConfig.showGrid && gridConfig.showGridLines)) && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
                    >
                      <defs>
                        <mask id="wall-grid-mask">
                          <rect x="0" y="0" width="100" height="100" fill="black" />
                          {walls.map((w) =>
                            w.selected && w.polygon?.length >= 3 ? (
                              <polygon
                                key={`mask-${w.id}`}
                                points={w.polygon.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                                fill="white"
                              />
                            ) : null
                          )}
                          {exclusions.map((ex) =>
                            ex.polygon && ex.polygon.length >= 3 ? (
                              <polygon
                                key={`mask-ex-${ex.id}`}
                                points={ex.polygon.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                                fill="black"
                              />
                            ) : null
                          )}
                        </mask>
                      </defs>

                      {gridConfig.showGrid && gridConfig.showGridLines && (
                        <g mask="url(#wall-grid-mask)">
                          {walls.map((w) => {
                            if (!w.selected || !w.polygon || w.polygon.length < 3) return null
                            const quad = orderQuadCorners(w.polygon)
                            const lines = computePerspectiveGridLines({
                              quad,
                              cols: effectiveCols,
                              rows: effectiveRows,
                              pattern: gridConfig.tilePattern,
                            })
                            return (
                              <g key={`grid-${w.id}`}>
                                {[...lines.vertical, ...lines.horizontal].map((ln, idx) => (
                                  <line
                                    key={idx}
                                    x1={ln.start.x * 100}
                                    y1={ln.start.y * 100}
                                    x2={ln.end.x * 100}
                                    y2={ln.end.y * 100}
                                    stroke={gridConfig.groutColor || 'rgba(255, 255, 255, 0.72)'}
                                    strokeOpacity={gridConfig.groutOpacity ?? 0.85}
                                    strokeWidth={Math.max(0.18, gridConfig.groutMm * 0.08)}
                                  />
                                ))}
                              </g>
                            )
                          })}
                        </g>
                      )}

                      {(showMaskOverlay || drawMode !== 'none') &&
                        walls.map((w) =>
                          w.polygon?.length >= 3 ? (
                            <polygon
                              key={w.id}
                              points={w.polygon.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                              fill={w.selected ? 'rgba(182, 143, 94, 0.12)' : 'rgba(120,120,120,0.08)'}
                              stroke={w.selected ? '#B68F5E' : '#999'}
                              strokeWidth="0.45"
                              strokeDasharray="1.2 0.8"
                            />
                          ) : null
                        )}
                      {(showMaskOverlay || drawMode !== 'none') &&
                        exclusions.map((ex) =>
                          ex.polygon && ex.polygon.length >= 3 ? (
                            <polygon
                              key={ex.id}
                              points={ex.polygon.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                              fill="rgba(220, 38, 38, 0.18)"
                              stroke="#EF4444"
                              strokeWidth="0.45"
                            />
                          ) : null
                        )}
                    </svg>
                  )}

                  <span className="pointer-events-none absolute top-3 left-3 z-10 rounded-full bg-[#1C1B19]/80 px-3 py-1 text-[11px] font-medium text-white">
                    {viewMode === 'designed' && designedImage
                      ? resultMode === 'ai'
                        ? 'AI Photorealistic Result'
                        : 'Local Preview (Simulated)'
                      : 'Original Wall'}
                  </span>
                  {viewMode === 'compare' && designedImage && (
                    <span className="pointer-events-none absolute top-3 right-3 z-10 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#1C1B19] shadow-xs">
                      {resultMode === 'ai'
                        ? `AI Result · ${(pendingMaterial || selectedMaterial)?.name || ''}`
                        : `Local Preview · ${(pendingMaterial || selectedMaterial)?.name || ''}`}
                    </span>
                  )}
                </div>

                {isDraggingFile && (
                  <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#1C1B19]/75 text-white backdrop-blur-xs">
                    <ImagePlus className="h-10 w-10 text-[#C6A77D]" />
                    <p className="font-display mt-3 text-2xl font-semibold">Drop Your Room Photo</p>
                  </div>
                )}
              </div>

              <div
                data-testid="floating-grid-controls"
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#DFD5C5] bg-white/95 px-3 py-2.5 shadow-md backdrop-blur-xs sm:px-3.5"
              >
                <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#7D766B]">
                    Grid Columns
                  </span>
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-1.5 py-1">
                    <button
                      type="button"
                      data-testid="grid-cols-minus"
                      disabled={effectiveCols <= 1}
                      onClick={() => stepHorizontalGrid(-1)}
                      aria-label="Decrease grid columns"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFD7CA] bg-white text-[#1C1B19] transition hover:bg-[#F2ECE3] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      data-testid="grid-cols-input"
                      aria-label="Grid columns count"
                      value={effectiveCols}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        if (Number.isFinite(n) && n >= 1) setHorizontalGridExact(n)
                      }}
                      className="w-12 rounded-md border border-[#E5DDD0] bg-white py-0.5 text-center text-xs font-bold text-[#1C1B19]"
                    />
                    <button
                      type="button"
                      data-testid="grid-cols-plus"
                      disabled={effectiveCols >= 100}
                      onClick={() => stepHorizontalGrid(1)}
                      aria-label="Increase grid columns"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFD7CA] bg-white text-[#1C1B19] transition hover:bg-[#F2ECE3] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#7D766B]">
                    Grid Rows
                  </span>
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-1.5 py-1">
                    <button
                      type="button"
                      data-testid="grid-rows-minus"
                      disabled={effectiveRows <= 1}
                      onClick={() => stepVerticalGrid(-1)}
                      aria-label="Decrease grid rows"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFD7CA] bg-white text-[#1C1B19] transition hover:bg-[#F2ECE3] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      data-testid="grid-rows-input"
                      aria-label="Grid rows count"
                      value={effectiveRows}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        if (Number.isFinite(n) && n >= 1) setVerticalGridExact(n)
                      }}
                      className="w-12 rounded-md border border-[#E5DDD0] bg-white py-0.5 text-center text-xs font-bold text-[#1C1B19]"
                    />
                    <button
                      type="button"
                      data-testid="grid-rows-plus"
                      disabled={effectiveRows >= 100}
                      onClick={() => stepVerticalGrid(1)}
                      aria-label="Increase grid rows"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFD7CA] bg-white text-[#1C1B19] transition hover:bg-[#F2ECE3] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="grid-visibility-toggle"
                    onClick={() =>
                      setGridConfig((g) => ({
                        ...g,
                        showGrid: !g.showGrid,
                        showGridLines: !g.showGrid ? true : g.showGridLines,
                      }))
                    }
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      gridConfig.showGrid
                        ? 'border-[#1C1B19] bg-[#1C1B19] text-white'
                        : 'border-[#E5DDD0] bg-[#FAF8F5] text-[#4A4640]'
                    }`}
                  >
                    {gridConfig.showGrid ? 'Hide Grid' : 'Show Grid'}
                  </button>
                  <button
                    type="button"
                    data-testid="grid-reset-btn"
                    onClick={() => setGridConfig(DEFAULT_GRID_CONFIG)}
                    className="rounded-xl border border-[#E5DDD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1B19] hover:bg-[#FAF8F5]"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl border border-[#E5DDD0] bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#68635B]">
                      <Wand2 className="h-3.5 w-3.5 text-[#B68F5E]" />
                      Lighting:
                    </span>
                    {VARIATIONS.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setActiveVariation(v)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                          activeVariation.id === v.id
                            ? 'bg-[#1C1B19] text-white'
                            : 'bg-[#F4EFE8] text-[#4A4640]'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!designedImage || isBusy}
                      onClick={handleSaveFinalDesign}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#1C1B19] px-3 py-2 text-xs font-semibold text-[#1C1B19] hover:bg-[#FAF8F5] disabled:opacity-40"
                    >
                      <BookmarkCheck className="h-3.5 w-3.5" />
                      Design Save Karein
                    </button>
                    <button
                      type="button"
                      disabled={!designedImage && viewMode !== 'original'}
                      onClick={handleDownload}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#B68F5E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9E7A4D] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>
                  </div>
                </div>

                {/* Large Create 3D Room CTA */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8DC] pt-2.5">
                  <span className="text-[11px] text-[#756C60]">
                    Ready to see all your walls together in interactive 3D? (0 AI credits)
                  </span>
                  <button
                    type="button"
                    data-testid="create-3d-room-btn"
                    disabled={!canCreate3DRoom}
                    onClick={handleCreate3DRoom}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-[#1C1B19] px-5 py-2 text-xs font-bold text-white shadow-md transition hover:bg-[#33302C] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Box className="h-4 w-4 text-[#C6A77D]" />
                    3D Room Banayein
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8DC] pt-2.5">
                  <span className="text-[11px] text-[#756C60]">
                    Local previews use 0 AI credits. Need a final photorealistic AI render?
                  </span>
                  <button
                    type="button"
                    disabled={isBusy || !pendingMaterial}
                    onClick={handleOptionalAiRender}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1C1B19] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#33302C] disabled:opacity-40"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#C6A77D]" />
                    Generate Photorealistic Preview
                  </button>
                </div>
              </div>

              {statusMessage && (
                <p className="px-1 text-xs font-medium text-[#756C60]">{statusMessage}</p>
              )}
            </>
          )}

          {advancedMode && (
          <div
            data-testid="smart-layout-panel"
            className="rounded-2xl border border-[#E5DDD0] bg-white p-4 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DC] pb-2.5">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#1C1B19]">
                  {activeWallSlot === 'floor' ? 'Floor' : `${activeWallSlot} Wall`} ·{' '}
                  {detectedLayoutMode === 'marble_slab'
                    ? 'Marble Slab Mode'
                    : detectedLayoutMode === 'wood_panel'
                      ? 'Wood Panel Mode'
                      : detectedLayoutMode === 'wallpaper'
                        ? 'Wallpaper Mode'
                        : 'Tile Mode'}
                </h4>
                <p className="text-[11px] text-[#756E64]">
                  Surface: {(surfaceDimsMm.surfaceWidthMm / 1000).toFixed(2)}m ×{' '}
                  {(surfaceDimsMm.surfaceHeightMm / 1000).toFixed(2)}m · Calculated:{' '}
                  <strong className="text-[#1C1B19]" data-testid="calculated-grid-dims">
                    {effectiveCols} × {effectiveRows}
                  </strong>
                  {detectedLayoutMode === 'marble_slab' &&
                    gridConfig.slabMode === 'full_slab' &&
                    activeLayout.isContinuousSlab &&
                    ' (Continuous Single Slab)'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Material layout mode"
                  value={gridConfig.layoutMode}
                  onChange={(e) =>
                    setGridConfig((g) => ({
                      ...g,
                      layoutMode: e.target.value as LayoutMode,
                      mode: 'auto',
                    }))
                  }
                  className="rounded-lg border border-[#E5DDD0] bg-[#FAF8F5] px-2 py-1 text-[11px] font-semibold text-[#1C1B19]"
                >
                  <option value="auto">Auto ({detectedLayoutMode})</option>
                  <option value="tile">Tile Mode</option>
                  <option value="marble_slab">Marble Slab</option>
                  <option value="wood_panel">Wood Panel</option>
                  <option value="wallpaper">Wallpaper</option>
                </select>
                <button
                  type="button"
                  onClick={() => setGridConfig(DEFAULT_GRID_CONFIG)}
                  className="rounded-lg border border-[#DFD7CA] bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold text-[#1C1B19] hover:border-[#B68F5E]"
                >
                  Reset Surface
                </button>
              </div>
            </div>

            {(() => {
              const gridDisabled =
                detectedLayoutMode === 'wallpaper' ||
                (detectedLayoutMode === 'marble_slab' && gridConfig.slabMode === 'full_slab')
              const derivedW = Math.round(surfaceDimsMm.surfaceWidthMm / Math.max(1, effectiveCols))
              const derivedH = Math.round(surfaceDimsMm.surfaceHeightMm / Math.max(1, effectiveRows))
              return (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE8DC] bg-[#FAF8F5] px-3 py-2">
                  {gridDisabled ? (
                    <span className="text-[11px] font-medium text-[#6A6359]">
                      {detectedLayoutMode === 'wallpaper'
                        ? 'Continuous Wallpaper — no artificial tile grid.'
                        : 'Full Slab Mode — no artificial tile grid. Switch to Tile-Style Marble to enable grid.'}
                    </span>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6A6359]">
                            Columns
                          </span>
                          <button
                            type="button"
                            data-testid="surface-cols-minus"
                            aria-label="Decrease surface columns"
                            disabled={effectiveCols <= 1}
                            onClick={() => stepHorizontalGrid(-1)}
                            className="flex h-6 w-6 items-center justify-center rounded-md border border-[#DFD7CA] bg-white text-[#1C1B19] disabled:opacity-40"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span
                            data-testid="surface-cols-value"
                            className="min-w-[22px] text-center text-xs font-bold text-[#1C1B19]"
                          >
                            {effectiveCols}
                          </span>
                          <button
                            type="button"
                            data-testid="surface-cols-plus"
                            aria-label="Increase surface columns"
                            disabled={effectiveCols >= 100}
                            onClick={() => stepHorizontalGrid(1)}
                            className="flex h-6 w-6 items-center justify-center rounded-md border border-[#DFD7CA] bg-white text-[#1C1B19] disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6A6359]">
                            Rows
                          </span>
                          <button
                            type="button"
                            data-testid="surface-rows-minus"
                            aria-label="Decrease surface rows"
                            disabled={effectiveRows <= 1}
                            onClick={() => stepVerticalGrid(-1)}
                            className="flex h-6 w-6 items-center justify-center rounded-md border border-[#DFD7CA] bg-white text-[#1C1B19] disabled:opacity-40"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span
                            data-testid="surface-rows-value"
                            className="min-w-[22px] text-center text-xs font-bold text-[#1C1B19]"
                          >
                            {effectiveRows}
                          </span>
                          <button
                            type="button"
                            data-testid="surface-rows-plus"
                            aria-label="Increase surface rows"
                            disabled={effectiveRows >= 100}
                            onClick={() => stepVerticalGrid(1)}
                            className="flex h-6 w-6 items-center justify-center rounded-md border border-[#DFD7CA] bg-white text-[#1C1B19] disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <span className="text-[10px] font-medium text-[#756E64]">
                          Tile: {derivedW} × {derivedH} mm
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-testid="surface-grid-toggle"
                          onClick={() =>
                            setGridConfig((g) => ({
                              ...g,
                              showGrid: !g.showGrid,
                              showGridLines: !g.showGrid,
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            gridConfig.showGrid
                              ? 'border-[#1C1B19] bg-[#1C1B19] text-white'
                              : 'border-[#DFD7CA] bg-white text-[#4A4640]'
                          }`}
                        >
                          {gridConfig.showGrid ? 'Show Grid: ON' : 'Show Grid: OFF'}
                        </button>
                        <button
                          type="button"
                          data-testid="surface-grid-reset"
                          onClick={() =>
                            setGridConfig((g) => ({
                              ...g,
                              mode: 'auto',
                              showGrid: true,
                              showGridLines: true,
                              tileWidthMm: 600,
                              tileHeightMm: 1200,
                            }))
                          }
                          className="rounded-lg border border-[#DFD7CA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1C1B19] hover:border-[#B68F5E]"
                        >
                          Reset Grid
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )
            })()}

            {detectedLayoutMode === 'tile' && (
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Tile Width (mm)</span>
                  <input
                    type="number"
                    min={100}
                    max={3000}
                    step={50}
                    value={gridConfig.tileWidthMm}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        tileWidthMm: Number(e.target.value) || 300,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Tile Height (mm)</span>
                  <input
                    type="number"
                    min={100}
                    max={3000}
                    step={50}
                    value={gridConfig.tileHeightMm}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        tileHeightMm: Number(e.target.value) || 300,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Orientation</span>
                  <select
                    value={gridConfig.orientation}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        orientation: e.target.value as Orientation,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  >
                    <option value="horizontal">Horizontal</option>
                    <option value="vertical">Vertical</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Grout Width (mm)</span>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={gridConfig.groutMm}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        groutMm: Math.max(0, Number(e.target.value)),
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Grout Color</span>
                  <input
                    type="color"
                    value={gridConfig.groutColor}
                    onChange={(e) => setGridConfig((g) => ({ ...g, groutColor: e.target.value }))}
                    className="h-7 w-full rounded-lg border border-[#E5DDD0]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Pattern</span>
                  <select
                    value={gridConfig.tilePattern}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        tilePattern: e.target.value as TilePattern,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  >
                    <option value="straight">Straight</option>
                    <option value="brick">Brick / Running Bond</option>
                    <option value="herringbone">Herringbone</option>
                    <option value="diagonal">Diagonal</option>
                    <option value="vertical-stack">Vertical Stack</option>
                    <option value="horizontal-stack">Horizontal Stack</option>
                  </select>
                </label>
              </div>
            )}

            {detectedLayoutMode === 'marble_slab' && (
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Marble Layout</span>
                  <select
                    value={gridConfig.slabMode}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        slabMode: e.target.value as SlabMode,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  >
                    <option value="full_slab">Full Slab (Default)</option>
                    <option value="tile_marble">Tile-Style Marble</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Slab Width (mm)</span>
                  <input
                    type="number"
                    min={400}
                    max={5000}
                    step={100}
                    value={gridConfig.slabWidthMm}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        slabWidthMm: Number(e.target.value) || 1600,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Slab Height (mm)</span>
                  <input
                    type="number"
                    min={400}
                    max={5000}
                    step={100}
                    value={gridConfig.slabHeightMm}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        slabHeightMm: Number(e.target.value) || 3200,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Vein Orientation</span>
                  <select
                    value={gridConfig.orientation}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        orientation: e.target.value as Orientation,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  >
                    <option value="horizontal">Horizontal</option>
                    <option value="vertical">Vertical</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">
                    Texture Scale ({gridConfig.textureScale.toFixed(1)}×)
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.1}
                    value={gridConfig.textureScale}
                    onChange={(e) =>
                      setGridConfig((g) => ({ ...g, textureScale: Number(e.target.value) }))
                    }
                    className="accent-[#1C1B19]"
                  />
                </label>
              </div>
            )}

            {detectedLayoutMode === 'wood_panel' && (
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Panel Width (mm)</span>
                  <input
                    type="number"
                    min={100}
                    max={2400}
                    step={50}
                    value={gridConfig.tileWidthMm}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        tileWidthMm: Number(e.target.value) || 300,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Panel Height (mm)</span>
                  <input
                    type="number"
                    min={200}
                    max={3600}
                    step={100}
                    value={gridConfig.tileHeightMm}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        tileHeightMm: Number(e.target.value) || 2400,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Orientation</span>
                  <select
                    value={gridConfig.orientation}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        orientation: e.target.value as Orientation,
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  >
                    <option value="vertical">Vertical Slats</option>
                    <option value="horizontal">Horizontal Slats</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Panel Gap (mm)</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={gridConfig.panelGapMm}
                    onChange={(e) =>
                      setGridConfig((g) => ({
                        ...g,
                        mode: 'auto',
                        panelGapMm: Math.max(0, Number(e.target.value)),
                      }))
                    }
                    className="rounded-lg border border-[#E5DDD0] px-2 py-1 text-xs font-semibold"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">
                    Texture Scale ({gridConfig.textureScale.toFixed(1)}×)
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.1}
                    value={gridConfig.textureScale}
                    onChange={(e) =>
                      setGridConfig((g) => ({ ...g, textureScale: Number(e.target.value) }))
                    }
                    className="accent-[#1C1B19]"
                  />
                </label>
              </div>
            )}

            {detectedLayoutMode === 'wallpaper' && (
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">
                    Scale ({gridConfig.textureScale.toFixed(1)}×)
                  </span>
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.1}
                    value={gridConfig.textureScale}
                    onChange={(e) =>
                      setGridConfig((g) => ({ ...g, textureScale: Number(e.target.value) }))
                    }
                    className="accent-[#1C1B19]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">
                    Repeat ({gridConfig.textureRepeat}×)
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    step={1}
                    value={gridConfig.textureRepeat}
                    onChange={(e) =>
                      setGridConfig((g) => ({ ...g, textureRepeat: Number(e.target.value) }))
                    }
                    className="accent-[#1C1B19]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Offset X</span>
                  <input
                    type="range"
                    min={-0.5}
                    max={0.5}
                    step={0.05}
                    value={gridConfig.textureOffsetX}
                    onChange={(e) =>
                      setGridConfig((g) => ({ ...g, textureOffsetX: Number(e.target.value) }))
                    }
                    className="accent-[#1C1B19]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-[#6A6359]">Offset Y</span>
                  <input
                    type="range"
                    min={-0.5}
                    max={0.5}
                    step={0.05}
                    value={gridConfig.textureOffsetY}
                    onChange={(e) =>
                      setGridConfig((g) => ({ ...g, textureOffsetY: Number(e.target.value) }))
                    }
                    className="accent-[#1C1B19]"
                  />
                </label>
              </div>
            )}
          </div>
          )}
        </div>

        <aside
          className={
            isSidebarCollapsed
              ? 'hidden'
              : 'lg:col-span-5 flex min-w-0 flex-col gap-4'
          }
        >
          <div className="flex flex-1 flex-col rounded-2xl border border-[#E5DDD0] bg-white p-4">
            <div className="flex items-center justify-between border-b border-[#EFE8DC] pb-3">
              <div>
                <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
                  Material Designs
                </h3>
                <p className="text-[11px] text-[#756E64]">
                  Click any design to preview locally on your wall
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={customDesignInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    handleCustomDesignFileSelect(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  onClick={() => customDesignInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#1C1B19] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#33302C]"
                >
                  <Upload className="h-3 w-3 text-[#C6A77D]" />
                  Upload Your Design
                </button>
                <span className="rounded-full bg-[#F4EFE8] px-2.5 py-1 text-[11px] font-semibold text-[#4A4640]">
                  {rightSidebarMaterials.length}
                </span>
              </div>
            </div>

            {customDesignDraft && (
              <div className="mt-3 rounded-xl border border-[#B68F5E] bg-[#FAF6EF] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1C1B19]">
                    Custom Design Preview &amp; Crop
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomDesignDraft(null)}
                    className="text-[#68635B] hover:text-[#1C1B19]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  <div className="h-24 overflow-hidden rounded-lg border border-[#DFD5C5] bg-white">
                    <img
                      src={customDesignDraft.rawUrl}
                      alt="Custom design preview"
                      style={{ transform: `scale(${customDesignDraft.cropZoom})` }}
                      className="h-full w-full object-cover transition-transform"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5 text-[11px]">
                    <input
                      type="text"
                      value={customDesignDraft.name}
                      onChange={(e) =>
                        setCustomDesignDraft((d) => (d ? { ...d, name: e.target.value } : null))
                      }
                      placeholder="Design name"
                      className="rounded-lg border border-[#DFD5C5] bg-white px-2 py-1 text-xs font-semibold text-[#1C1B19]"
                    />
                    <select
                      value={customDesignDraft.materialType}
                      onChange={(e) =>
                        setCustomDesignDraft((d) =>
                          d ? { ...d, materialType: e.target.value } : null
                        )
                      }
                      className="rounded-lg border border-[#DFD5C5] bg-white px-2 py-1 text-xs text-[#1C1B19]"
                    >
                      <option value="Custom Marble">Marble</option>
                      <option value="Custom Granite">Granite</option>
                      <option value="Custom Tiles">Tiles</option>
                      <option value="Custom Wallpaper">Wallpaper</option>
                      <option value="Custom Wooden Panel">Wooden Panel</option>
                      <option value="Custom Pattern">Custom Pattern</option>
                    </select>
                    <label className="text-[10px] text-[#5D574F]">
                      Crop Zoom ({customDesignDraft.cropZoom.toFixed(1)}×)
                      <input
                        type="range"
                        min={1}
                        max={2}
                        step={0.1}
                        value={customDesignDraft.cropZoom}
                        onChange={(e) =>
                          setCustomDesignDraft((d) =>
                            d ? { ...d, cropZoom: Number(e.target.value) } : null
                          )
                        }
                        className="w-full accent-[#1C1B19]"
                      />
                    </label>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleSaveAndApplyCustomDesign}
                  className="mt-2.5 w-full rounded-xl bg-[#1C1B19] py-2 text-xs font-semibold text-white hover:bg-[#33302C]"
                >
                  Save &amp; Apply Custom Design
                </button>
              </div>
            )}

            <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
              <select
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value)}
                aria-label="Color selection"
                className="w-full rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-2.5 py-2 text-xs text-[#1C1B19] outline-none focus:border-[#B68F5E]"
              >
                <option value="all">Color: All</option>
                {colorOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={textureFilter}
                onChange={(e) => setTextureFilter(e.target.value)}
                aria-label="Texture selection"
                className="w-full rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-2.5 py-2 text-xs text-[#1C1B19] outline-none focus:border-[#B68F5E]"
              >
                <option value="all">Texture: All</option>
                {textureOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                value={finishFilter}
                onChange={(e) => setFinishFilter(e.target.value)}
                aria-label="Finish selection"
                className="w-full rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-2.5 py-2 text-xs text-[#1C1B19] outline-none focus:border-[#B68F5E]"
              >
                <option value="all">Finish: All</option>
                {finishOptions.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3 -mx-2 grid max-h-[540px] grid-cols-2 gap-3.5 overflow-y-auto px-2.5 py-3 sm:grid-cols-3">
              {rightSidebarMaterials.map((mat) => {
                const isSelected = pendingMaterial?.id === mat.id
                const swatchUrl = getMaterialPreviewDataUrl(mat)
                return (
                  <button
                    key={mat.id}
                    type="button"
                    title={`${mat.name} (${mat.materialType})`}
                    aria-label={mat.name}
                    aria-pressed={isSelected}
                    onClick={() => {
                      handleSelectMaterialThumbnail(mat)
                      setPreviewModalMaterial(mat)
                    }}
                    className={`group relative aspect-[4/3] w-full overflow-hidden rounded-xl border bg-[#EAE3D8] transition-[transform,box-shadow,border-color,opacity] duration-200 ease-out focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B68F5E] focus-visible:ring-offset-2 ${
                      isSelected
                        ? 'z-20 scale-[1.1] border-[#1C1B19] ring-2 ring-[#1C1B19] shadow-[0_14px_30px_-6px_rgba(28,27,25,0.35),0_6px_12px_-4px_rgba(182,143,94,0.28)]'
                        : 'z-0 scale-100 border-[#E5DDD0] hover:z-10 hover:border-[#B68F5E] hover:shadow-sm'
                    }`}
                  >
                    {swatchUrl && (
                      <img
                        src={swatchUrl}
                        alt={mat.name}
                        loading="lazy"
                        className={`h-full w-full object-cover transition-transform duration-300 ${
                          isSelected ? 'scale-100' : 'group-hover:scale-105'
                        }`}
                      />
                    )}
                    {isSelected && (
                      <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#1C1B19] text-white opacity-100 shadow-md transition-opacity duration-200">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>

            {pendingMaterial && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#EDE6DA] bg-[#FAF8F5] p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={getMaterialPreviewDataUrl(pendingMaterial)}
                    alt={pendingMaterial.name}
                    className="h-14 w-20 shrink-0 rounded-lg border border-[#E5DDD0] object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-semibold text-[#1C1B19]">
                      {pendingMaterial.name}
                    </p>
                    <p className="truncate text-[11px] text-[#68635B]">
                      {pendingMaterial.materialType} · {pendingMaterial.color} ·{' '}
                      {pendingMaterial.finishType}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(pendingMaterial.id)}
                  aria-label="Save favorite design"
                  className="shrink-0 rounded-full bg-white p-2 text-[#1C1B19] shadow-xs"
                >
                  <Heart
                    className={`h-4 w-4 ${isFavorite ? 'fill-[#B68F5E] text-[#B68F5E]' : ''}`}
                  />
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
        </>
      )}

      {fullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#121110]/95 p-3 backdrop-blur-sm sm:p-8">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 text-white">
            <h3 className="truncate font-display text-xl font-semibold sm:text-2xl">
              {selectedMaterial && designedImage ? selectedMaterial.name : originalImage.name}
            </h3>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              aria-label="Close fullscreen preview"
              className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="relative mx-auto mt-4 flex-1 w-full max-w-6xl overflow-hidden rounded-2xl border border-white/15 bg-black">
            {(designedImage || originalImage.url) && (
              <img
                src={designedImage || originalImage.url}
                alt="Fullscreen Wall Preview"
                className="h-full w-full object-contain"
              />
            )}
            {designedImage && originalImage.url && (
              <>
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                >
                  <img
                    src={originalImage.url}
                    alt="Original Wall Fullscreen"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white"
                  style={{ left: `${sliderPos}%` }}
                >
                  <div className="absolute top-1/2 left-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#1C1B19] shadow-xl">
                    <Expand className="h-4 w-4" />
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sliderPos}
                  onChange={(e) => setSliderPos(Number(e.target.value))}
                  aria-label="Fullscreen comparison slider"
                  className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                />
              </>
            )}
          </div>
        </div>
      )}

      {polygonToast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 left-4 z-50 rounded-xl bg-[#1C1B19] px-4 py-2.5 text-center text-xs font-medium text-white shadow-xl sm:left-auto sm:right-5 sm:bottom-5 sm:text-left"
        >
          {polygonToast}
        </div>
      )}

      <MaterialPreviewModal
        material={previewModalMaterial}
        activeWallLabel={activeWallSlot === 'floor' ? 'Floor' : `${activeWallSlot.toUpperCase()} Wall`}
        onClose={() => setPreviewModalMaterial(null)}
        onApplyDesign={(mat) => {
          handleSelectMaterialThumbnail(mat)
          setPreviewModalMaterial(null)
        }}
      />

      <SavedProjectsModal
        open={savedProjectsOpen}
        loading={savedProjectsLoading}
        rooms={savedRoomsList}
        activeRoomId={roomProject?.id || null}
        onClose={() => setSavedProjectsOpen(false)}
        onOpenRoom={handleOpenSavedRoom}
      />

      <WallPreviewModal
        open={Boolean(wallPreviewTarget)}
        wallTitle={wallPreviewTarget?.title || 'Wall Preview'}
        originalImage={wallPreviewTarget?.wall.originalImage || ''}
        designedImage={
          wallPreviewTarget
            ? roomPreviewMap[wallPreviewTarget.wall.id] ||
              wallPreviewTarget.wall.design?.savedPreview ||
              null
            : null
        }
        materialName={
          wallPreviewTarget?.wall.design?.materialId
            ? allMaterials.find((m) => m.id === wallPreviewTarget.wall.design?.materialId)?.name
            : null
        }
        wallPolygons={wallPreviewTarget?.wall.walls || []}
        exclusions={wallPreviewTarget?.wall.exclusions || []}
        showGrid={Boolean(wallPreviewTarget?.wall.design?.showGrid ?? true)}
        gridCols={wallPreviewTarget?.wall.design?.gridColumns ?? 8}
        gridRows={wallPreviewTarget?.wall.design?.gridRows ?? 4}
        groutColor={wallPreviewTarget?.wall.design?.groutColor || '#DCD5CA'}
        groutMm={wallPreviewTarget?.wall.design?.groutGap ?? 3}
        tilePattern={wallPreviewTarget?.wall.design?.tilePattern || 'straight'}
        onToggleGrid={
          wallPreviewTarget
            ? async () => {
                const targetWall = wallPreviewTarget.wall
                const nextShow = !(targetWall.design?.showGrid ?? true)
                setWallPreviewTarget((prev) =>
                  prev
                    ? {
                        ...prev,
                        wall: {
                          ...prev.wall,
                          design: { ...prev.wall.design, showGrid: nextShow, showGridLines: nextShow },
                        },
                      }
                    : null
                )
                if (targetWall.id === activeRoomWallId) {
                  setGridConfig((g) => ({ ...g, showGrid: nextShow, showGridLines: nextShow }))
                }
                if (roomProject) {
                  setRoomProject((prev) =>
                    prev
                      ? {
                          ...prev,
                          walls: prev.walls.map((w) =>
                            w.id === targetWall.id
                              ? { ...w, design: { ...w.design, showGrid: nextShow, showGridLines: nextShow } }
                              : w
                          ),
                        }
                      : prev
                  )
                  await fetch(apiUrl(`/api/rooms/${roomProject.id}/walls/${targetWall.id}`), {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ design: { showGrid: nextShow, showGridLines: nextShow } }),
                  }).catch(() => {})
                }
              }
            : undefined
        }
        onClose={() => setWallPreviewTarget(null)}
      />

      <RemovePhotoConfirmModal
        open={Boolean(removePhotoTarget)}
        wallTitle={removePhotoTarget?.title || 'Wall'}
        onCancel={() => setRemovePhotoTarget(null)}
        onConfirm={async () => {
          if (!removePhotoTarget) return
          const targetId = removePhotoTarget.wall.id
          setRemovePhotoTarget(null)
          await handleDeleteRoomWall(targetId)
        }}
      />
    </section>
  )
}
