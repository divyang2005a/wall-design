import type { Material } from '@/types/studio'

export function setQuotaExhausted(model: string, reason?: string): void
export function clearQuotaExhausted(): void
export function getQuotaState(): {
  dailyQuotaExhausted: boolean
  lastExhaustedAt: string | null
  lastModel: string | null
  reason: string | null
}
export function logGeminiRequest(entry: {
  wallId?: string | null
  imageHash?: string | null
  model?: string | null
  requestType?: string
  httpStatus?: number
  responseTimeMs?: number
  retryCount?: number
  cached?: boolean
  classification?: string | null
}): Record<string, unknown>
export function getGeminiRequestLogs(): Array<{
  timestamp: string
  wallId: string | null
  imageHash: string | null
  model: string | null
  requestType: string
  httpStatus: number
  responseTimeMs: number
  retryCount: number
  cached: boolean
  classification?: string
}>
export function analyzeRoomWithGemini(params: {
  imageBase64: string
  mimeType: string
  width?: number
  height?: number
  wallId?: string | null
  imageHash?: string | null
  requestType?: string
}): Promise<{ model: string; analysis: Record<string, unknown> }>
export function editWallWithGemini(params: {
  imageBase64: string
  imageMimeType: string
  maskBase64?: string | null
  material: Material | Record<string, unknown>
  materialRefBase64?: string | null
  materialRefMimeType?: string
  variation?: string
  wallLabel?: string
  exclusionsSummary?: string
  modelOverride?: string
  wallId?: string | null
}): Promise<{ model: string; imageDataUrl: string }>
export function classifyGeminiError(
  err: unknown,
  model?: string,
  requestType?: string
): {
  status: number
  classification: string
  errorCode: string
  userMessage: string
  diagnostic?: string
}
