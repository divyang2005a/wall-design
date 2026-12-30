import { NextRequest, NextResponse } from 'next/server'
import {
  bulkApplyMaterialToRoomWalls,
  ensureDbReady,
  getMaterialByIdFromDb,
  getUsageStats,
} from '@/lib/server/db'

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id } = await context.params
  const body = await req.json().catch(() => ({}))
  const { wallIds = [], materialId, gridPatch = null } = body || {}
  if (!materialId) {
    return NextResponse.json(
      { error: 'materialId is required for bulk apply.' },
      { status: 400 }
    )
  }
  const mat = await getMaterialByIdFromDb(materialId)
  if (!mat) {
    return NextResponse.json({ error: 'Material not found.' }, { status: 404 })
  }
  const room = bulkApplyMaterialToRoomWalls({
    roomId: id,
    wallIds: Array.isArray(wallIds) ? wallIds : [],
    materialId,
    gridPatch,
  })
  if (!room) {
    return NextResponse.json({ error: 'Room project not found.' }, { status: 404 })
  }
  return NextResponse.json({ ok: true, room, usage: getUsageStats() })
}
