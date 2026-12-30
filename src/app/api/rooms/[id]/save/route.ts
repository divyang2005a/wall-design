import { NextRequest, NextResponse } from 'next/server'
import {
  ensureDbReady,
  getRoomProjectWithWalls,
  updateRoomWallAndDesign,
} from '@/lib/server/db'

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id } = await context.params
  const room = getRoomProjectWithWalls(id)
  if (!room) {
    return NextResponse.json({ error: 'Room project not found.' }, { status: 404 })
  }
  for (const w of room.walls) {
    updateRoomWallAndDesign(w.id, {
      design: { designStatus: w.design?.materialId ? 'saved' : 'draft' },
    })
  }
  return NextResponse.json({ ok: true, room: getRoomProjectWithWalls(id) })
}
