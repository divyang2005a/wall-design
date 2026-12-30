import { NextResponse } from 'next/server'
import { ensureDbReady, getDatabaseInfo } from '@/lib/server/db'
import { getQuotaState } from '@/lib/server/geminiService'

export async function GET() {
  await ensureDbReady()
  const dbInfo = getDatabaseInfo()
  return NextResponse.json({
    ok: true,
    service: 'atelier-wall-api',
    storageMode: dbInfo.mode,
    databaseName: dbInfo.dbName,
    aiEngineMode: process.env.GEMINI_API_KEY ? 'gemini' : 'unconfigured',
    aiProvider: 'gemini',
    analysisModel: process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3.5-flash',
    imageModels: [
      process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image',
      'gemini-3-pro-image',
      'gemini-2.5-flash-image',
    ],
    quotaState: getQuotaState(),
    timestamp: new Date().toISOString(),
  })
}
