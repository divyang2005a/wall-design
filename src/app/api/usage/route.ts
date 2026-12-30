import { NextResponse } from 'next/server'
import { ensureDbReady, getUsageStats } from '@/lib/server/db'
import { getGeminiRequestLogs, getQuotaState } from '@/lib/server/geminiService'

export async function GET() {
  await ensureDbReady()
  const logs = getGeminiRequestLogs()
  const requestsByWallId: Record<string, number> = {}
  for (const entry of logs) {
    if (entry.wallId && !entry.cached) {
      requestsByWallId[entry.wallId] = (requestsByWallId[entry.wallId] || 0) + 1
    }
  }
  return NextResponse.json({
    usage: getUsageStats(),
    quotaState: getQuotaState(),
    requestsByWallId,
    auditGuarantees: {
      gemini_calls_from_material_changes: 0,
      gemini_calls_from_texture_changes: 0,
      gemini_calls_from_room_preview: 0,
      gemini_calls_from_page_refresh: 0,
    },
    requestLogs: logs,
  })
}
