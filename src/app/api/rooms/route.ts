import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createRoomProject, ensureDbReady, listRoomProjects } from '@/lib/server/db'
import { getSessionId } from '@/lib/server/apiHelpers'

export async function GET(req: NextRequest) {
  await ensureDbReady()
  const rooms = listRoomProjects(getSessionId(req))
  return NextResponse.json({ rooms })
}

export async function POST(req: NextRequest) {
  await ensureDbReady()
  const body = await req.json().catch(() => ({}))
  const { roomName } = body || {}
  const id = `room_${crypto.randomBytes(6).toString('hex')}`
  const room = createRoomProject({
    id,
    sessionId: getSessionId(req),
    roomName: roomName?.trim() || 'Living Room',
  })
  return NextResponse.json({ room }, { status: 201 })
}
