import type { Category, Material, RoomProject, RoomWall } from '@/types/studio'

export function ensureDbReady(): Promise<{ mode: string; dbName: string }>
export function initDatabase(): Promise<{ mode: string; dbName: string }>
export function getDatabaseInfo(): { mode: string; dbName: string }
export function getAllCategoriesFromDb(): Promise<Category[]>
export function getAllMaterialsFromDb(): Promise<Material[]>
export function getMaterialByIdFromDb(id: string): Promise<Material | null>
export function createWallProject(params: Record<string, unknown>): Promise<unknown>
export function findAnalyzedProjectByHash(imageHash: string): Promise<{
  project: { id: string }
  analysisRecord: {
    id: string
    ai_model?: string
    ai_provider?: string
    analysis: Record<string, unknown>
    walls: Record<string, unknown>[]
    exclusions: Record<string, unknown>[]
  }
} | null>
export function saveWallAnalysis(params: Record<string, unknown>): Promise<unknown>
export function saveFinalProjectDesign(params: Record<string, unknown>): Promise<Record<string, unknown>>
export function saveDesignGeneration(params: Record<string, unknown>): Promise<unknown>
export function getWallProjectWithDetails(id: string): Promise<unknown>
export function getDesignGenerationById(id: string): Promise<unknown>
export function incrementUsageStat(metricKey: string): void
export function getUsageStats(): Record<string, number>
export function getFavorites(sessionId: string): Promise<string[]>
export function toggleFavorite(sessionId: string, materialId: string): Promise<string[]>
export function saveShareRecord(record: Record<string, unknown>): Promise<unknown>
export function getShareRecord(id: string): Promise<unknown>
export function createRoomProject(params: {
  id: string
  sessionId: string
  roomName: string
}): RoomProject
export function listRoomProjects(sessionId: string): RoomProject[]
export function renameRoomProject(
  id: string,
  roomName: string | null,
  dims?: Record<string, unknown>
): RoomProject | null
export function addWallToRoom(params: Record<string, unknown>): RoomWall
export function getRoomWallById(wallId: string): (RoomWall & { roomProjectId: string }) | null
export function getRoomProjectWithWalls(id: string): RoomProject | null
export function updateRoomWallAndDesign(
  wallId: string,
  patch: Record<string, unknown>
): RoomWall & { roomProjectId: string }
export function deleteRoomWall(wallId: string): void
export function bulkApplyMaterialToRoomWalls(params: {
  roomId: string
  wallIds: string[]
  materialId: string
  gridPatch?: Record<string, unknown> | null
}): RoomProject | null
export function listCustomMaterialsForRoom(roomId: string): Material[]
export function addCustomMaterialToRoom(params: Record<string, unknown>): Material[]
