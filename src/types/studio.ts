export interface Point2D {
  x: number
  y: number
}

export interface ExclusionRect {
  x: number
  y: number
  w: number
  h: number
}

export interface PatternConfig {
  kind?: string
  base?: string
  secondary?: string
  accent?: string
  highlight?: string
  light?: string
  shadow?: string
  grout?: string
  vein?: string
  vein2?: string
  grain?: string
  gap?: string
  mortar?: string
  speck1?: string
  speck2?: string
  cols?: number
  rows?: number
  ribs?: number
  slats?: number
  gloss?: number
  [key: string]: string | number | undefined
}

export interface Category {
  id: string
  code: string
  name: string
  tagline: string
  description: string
  subcategories: string[]
  designCount?: number
}

export interface Material {
  id: string
  categoryId: string
  subcategory: string
  name: string
  materialType: string
  finishType: string
  color: string
  textureType: string
  designStyle: string
  dimensions: string
  priceTier: string
  featured?: boolean
  patternConfig?: PatternConfig
  referenceImage?: string
  isCustom?: boolean
}

export interface MaterialFilters {
  subcategory: string
  color: string
  finish: string
  style: string
  texture: string
  q: string
}

export interface MaterialFacets {
  colors: string[]
  finishes: string[]
  styles: string[]
  textures: string[]
}

export interface WallPolygon {
  id: string
  label: string
  selected?: boolean
  polygon: Point2D[]
}

export interface ExclusionObject {
  id: string
  type?: string
  label?: string
  polygon?: Point2D[]
  x?: number
  y?: number
  w?: number
  h?: number
}

export interface FloorSegmentation {
  detected: boolean
  confidence?: number
  uncertain?: boolean
  polygon: Point2D[]
}

export interface RoomAnalysis {
  roomType?: string
  lighting?: string
  uncertainty?: string
  walls?: WallPolygon[]
  floor?: FloorSegmentation
  ceiling?: { detected: boolean; polygon: Point2D[] }
  exclusions?: ExclusionObject[]
}

export type WallSlot = 'front' | 'left' | 'right' | 'back' | 'floor'

export type LayoutMode = 'auto' | 'tile' | 'marble_slab' | 'wood_panel' | 'wallpaper'
export type SlabMode = 'full_slab' | 'tile_marble'
export type Orientation = 'horizontal' | 'vertical'
export type TilePattern =
  | 'straight'
  | 'brick'
  | 'herringbone'
  | 'vertical-stack'
  | 'horizontal-stack'
  | 'diagonal'
export type GroutStyle = 'solid' | 'recessed' | 'flush'

export interface RoomWallDesign {
  materialId?: string | null
  materialType?: string | null
  surfaceType?: 'wall' | 'floor'
  layoutMode?: LayoutMode
  slabMode?: SlabMode
  orientation?: Orientation
  gridMode?: 'auto' | 'custom'
  gridColumns?: number
  gridRows?: number
  groutGap?: number
  groutColor?: string
  groutOpacity?: number
  groutStyle?: GroutStyle
  tilePattern?: TilePattern
  tileWidthMm?: number
  tileHeightMm?: number
  slabWidthMm?: number
  slabHeightMm?: number
  panelGapMm?: number
  wallWidthMm?: number
  wallHeightMm?: number
  hasWallMeasurements?: boolean
  showGrid?: boolean
  showGridLines?: boolean
  textureScale?: number
  textureRotation?: number
  textureOffsetX?: number
  textureOffsetY?: number
  textureBrightness?: number
  textureRepeat?: number
  variation?: string
  designStatus?: 'draft' | 'designed' | 'saved'
  savedPreview?: string | null
}

export interface RoomWall {
  id: string
  wallName: string
  wallSlot?: WallSlot
  imageHash?: string
  originalImage: string
  walls?: WallPolygon[]
  exclusions?: ExclusionObject[]
  scanStatus?: string
  scan?: RoomAnalysis | null
  design?: RoomWallDesign
}

export interface RoomProject {
  id: string
  roomName: string
  roomWidthM?: number
  roomDepthM?: number
  roomHeightM?: number
  cameraPreset?: string
  walls: RoomWall[]
  customMaterials?: Material[]
}

export interface GridConfig {
  showGrid: boolean
  showGridLines: boolean
  mode: 'auto' | 'custom'
  layoutMode: LayoutMode
  slabMode: SlabMode
  orientation: Orientation
  cols: number
  rows: number
  tileWidthMm: number
  tileHeightMm: number
  slabWidthMm: number
  slabHeightMm: number
  panelGapMm: number
  groutMm: number
  groutColor: string
  groutOpacity: number
  groutStyle: GroutStyle
  tilePattern: TilePattern
  wallWidthMm: number
  wallHeightMm: number
  hasWallMeasurements: boolean
  textureScale: number
  textureRotation: number
  textureOffsetX: number
  textureOffsetY: number
  textureBrightness: number
  textureRepeat: number
}

export interface VariationPreset {
  id: string
  label: string
  scale: number
  warmth: number
  contrast: number
  opacity: number
}

export interface SampleRoom {
  id: string
  name: string
  subtitle: string
  dataUrl: string
  wallQuad: Point2D[]
  exclusionRects: ExclusionRect[]
}

export interface UsageStats {
  totalAnalysisRequests: number
  cachedAnalysisReuseCount: number
  imageGenerationRequests: number
}
