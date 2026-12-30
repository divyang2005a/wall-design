import { NextRequest, NextResponse } from 'next/server'
import { ensureDbReady, getRoomProjectWithWalls, renameRoomProject } from '@/lib/server/db'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id } = await context.params
  const room = getRoomProjectWithWalls(id)
  if (!room) {
    return NextResponse.json({ error: 'Room project not found.' }, { status: 404 })
  }
  return NextResponse.json({ room })
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id } = await context.params
  const body = await req.json().catch(() => ({}))
  const { roomName, roomWidthM, roomDepthM, roomHeightM, cameraPreset } = body || {}
  const room = renameRoomProject(id, roomName ? String(roomName).trim() : null, {
    roomWidthM,
    roomDepthM,
    roomHeightM,
    cameraPreset,
  })
  if (!room) {
    return NextResponse.json({ error: 'Room project not found.' }, { status: 404 })
  }
  return NextResponse.json({ room })
}
