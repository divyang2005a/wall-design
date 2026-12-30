import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { ensureDbReady, saveShareRecord } from '@/lib/server/db'
import { getSessionId } from '@/lib/server/apiHelpers'

export async function POST(req: NextRequest) {
  await ensureDbReady()
  const body = await req.json().catch(() => ({}))
  const { materialId, wallQuad, variationConfig, roomLabel } = body || {}
  if (!materialId) {
    return NextResponse.json({ error: 'materialId is required.' }, { status: 400 })
  }
  const id = crypto.randomBytes(5).toString('hex')
  const record = await saveShareRecord({
    id,
    sessionId: getSessionId(req),
    materialId,
    engineMode: 'gemini',
    wallQuad: wallQuad || [],
    variationConfig: variationConfig || {},
    roomLabel: roomLabel || 'Custom Interior Wall',
    createdAt: new Date().toISOString(),
  })
  return NextResponse.json({ shareId: id, record }, { status: 201 })
}
