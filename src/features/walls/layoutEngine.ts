import type { LayoutMode, Material, Orientation, SlabMode, TilePattern, WallSlot } from '@/types/studio'

export type ResolvedLayoutMode = Exclude<LayoutMode, 'auto'>

export function detectMaterialLayoutMode(
  material: Material | null | undefined,
  overrideMode: LayoutMode = 'auto'
): ResolvedLayoutMode {
  if (overrideMode && overrideMode !== 'auto') return overrideMode
  if (!material) return 'tile'

  const cat = String(material.categoryId || '').toLowerCase()
  const type = String(material.materialType || material.subcategory || '').toLowerCase()

  if (cat === 'marble-stone' || (/(marble|onyx|travertine|granite)/.test(type) && !/tile/.test(type))) {
    return 'marble_slab'
  }
  if (cat === 'wooden-wall' || /(wood|fluted|slat|wpc|mdf|boiserie)/.test(type)) {
    return 'wood_panel'
  }
  if (cat === 'wallpaper' || /(wallpaper|mural)/.test(type)) {
    return 'wallpaper'
  }
  if (cat === 'wall-tiles' || /(tile|ceramic|porcelain|mosaic|subway|terracotta)/.test(type)) {
    return 'tile'
  }
  if (cat === 'wall-textures') return 'wallpaper'
  if (cat === 'decorative-panels') return 'wood_panel'
  return 'tile'
}

export function getSurfacePhysicalDimensionsMm({
  slot,
  roomWidthM = 4.8,
  roomDepthM = 4.2,
  roomHeightM = 2.9,
  customWidthMm = null,
  customHeightMm = null,
  hasMeasurements = false,
}: {
  slot: WallSlot | string
  roomWidthM?: number
  roomDepthM?: number
  roomHeightM?: number
  customWidthMm?: number | null
  customHeightMm?: number | null
  hasMeasurements?: boolean
}): { surfaceWidthMm: number; surfaceHeightMm: number } {
  if (hasMeasurements && customWidthMm && customHeightMm && customWidthMm > 200 && customHeightMm > 200) {
    return { surfaceWidthMm: customWidthMm, surfaceHeightMm: customHeightMm }
  }
  const W = Math.round(Number(roomWidthM || 4.8) * 1000)
  const D = Math.round(Number(roomDepthM || 4.2) * 1000)
  const H = Math.round(Number(roomHeightM || 2.9) * 1000)

  if (slot === 'floor') return { surfaceWidthMm: W, surfaceHeightMm: D }
  if (slot === 'left' || slot === 'right') return { surfaceWidthMm: D, surfaceHeightMm: H }
  return { surfaceWidthMm: W, surfaceHeightMm: H }
}

export interface ComputedSurfaceLayout {
  layoutMode: ResolvedLayoutMode
  columns: number
  rows: number
  showGrid: boolean
  effectiveGroutMm: number
  effectivePattern: TilePattern
  jointCount: number
  isContinuousSlab: boolean
}

export function computeSurfaceLayout({
  surfaceWidthMm = 3600,
  surfaceHeightMm = 2700,
  materialWidthMm = 600,
  materialHeightMm = 1200,
  slabWidthMm = 1600,
  slabHeightMm = 3200,
  groutMm = 3,
  panelGapMm = 4,
  orientation = 'horizontal',
  layoutMode = 'tile',
  slabMode = 'full_slab',
  tilePattern = 'straight',
}: {
  surfaceWidthMm?: number
  surfaceHeightMm?: number
  materialWidthMm?: number
  materialHeightMm?: number
  slabWidthMm?: number
  slabHeightMm?: number
  groutMm?: number
  panelGapMm?: number
  orientation?: Orientation
  layoutMode?: ResolvedLayoutMode
  slabMode?: SlabMode
  tilePattern?: TilePattern
}): ComputedSurfaceLayout {
  const isVertical = orientation === 'vertical'

  if (layoutMode === 'wallpaper') {
    return {
      layoutMode,
      columns: 1,
      rows: 1,
      showGrid: false,
      effectiveGroutMm: 0,
      effectivePattern: 'straight',
      jointCount: 0,
      isContinuousSlab: false,
    }
  }

  if (layoutMode === 'marble_slab') {
    if (slabMode === 'tile_marble') {
      const w = isVertical ? materialHeightMm : materialWidthMm
      const h = isVertical ? materialWidthMm : materialHeightMm
      const columns = Math.max(1, Math.min(50, Math.ceil(surfaceWidthMm / Math.max(50, w + groutMm))))
      const rows = Math.max(1, Math.min(50, Math.ceil(surfaceHeightMm / Math.max(50, h + groutMm))))
      return {
        layoutMode,
        columns,
        rows,
        showGrid: true,
        effectiveGroutMm: Math.max(1, groutMm),
        effectivePattern: tilePattern,
        jointCount: columns - 1 + (rows - 1),
        isContinuousSlab: false,
      }
    }
    const sw = isVertical ? slabHeightMm : slabWidthMm
    const sh = isVertical ? slabWidthMm : slabHeightMm
    const columns = Math.max(1, Math.min(20, Math.ceil(surfaceWidthMm / Math.max(200, sw))))
    const rows = Math.max(1, Math.min(20, Math.ceil(surfaceHeightMm / Math.max(200, sh))))
    const isContinuousSlab = columns === 1 && rows === 1
    return {
      layoutMode,
      columns,
      rows,
      showGrid: !isContinuousSlab,
      effectiveGroutMm: isContinuousSlab ? 0 : 2,
      effectivePattern: 'straight',
      jointCount: columns - 1 + (rows - 1),
      isContinuousSlab,
    }
  }

  if (layoutMode === 'wood_panel') {
    const w = isVertical ? materialHeightMm : materialWidthMm
    const h = isVertical ? materialWidthMm : materialHeightMm
    const columns = Math.max(1, Math.min(50, Math.ceil(surfaceWidthMm / Math.max(50, w + panelGapMm))))
    const rows = Math.max(1, Math.min(50, Math.ceil(surfaceHeightMm / Math.max(50, h + panelGapMm))))
    return {
      layoutMode,
      columns,
      rows,
      showGrid: true,
      effectiveGroutMm: panelGapMm,
      effectivePattern: 'straight',
      jointCount: columns - 1 + (rows - 1),
      isContinuousSlab: false,
    }
  }

  const w = isVertical ? materialHeightMm : materialWidthMm
  const h = isVertical ? materialWidthMm : materialHeightMm
  const columns = Math.max(1, Math.min(50, Math.ceil(surfaceWidthMm / Math.max(50, w + groutMm))))
  const rows = Math.max(1, Math.min(50, Math.ceil(surfaceHeightMm / Math.max(50, h + groutMm))))
  return {
    layoutMode: 'tile',
    columns,
    rows,
    showGrid: true,
    effectiveGroutMm: groutMm,
    effectivePattern: tilePattern,
    jointCount: columns - 1 + (rows - 1),
    isContinuousSlab: false,
  }
}
