import { NextRequest, NextResponse } from 'next/server'
import { ensureDbReady, getMaterialByIdFromDb, toggleFavorite } from '@/lib/server/db'
import { getSessionId } from '@/lib/server/apiHelpers'

export async function POST(req: NextRequest) {
  await ensureDbReady()
  const body = await req.json().catch(() => ({}))
  const { materialId } = body || {}
  const mat = await getMaterialByIdFromDb(materialId)
  if (!mat) {
    return NextResponse.json({ error: 'Valid materialId is required.' }, { status: 400 })
  }
  const favorites = await toggleFavorite(getSessionId(req), materialId)
  return NextResponse.json({ favorites })
}
