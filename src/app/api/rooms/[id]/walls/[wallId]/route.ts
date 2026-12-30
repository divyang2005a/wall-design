import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  deleteRoomWall,
  ensureDbReady,
  findAnalyzedProjectByHash,
  getRoomProjectWithWalls,
  getRoomWallById,
  incrementUsageStat,
  updateRoomWallAndDesign,
} from '@/lib/server/db'
import { parseDataUrl } from '@/lib/server/apiHelpers'

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; wallId: string }> }
) {
  await ensureDbReady()
  const { id: roomId, wallId } = await context.params
  const existing = getRoomWallById(wallId)
  if (!existing || existing.roomProjectId !== roomId) {
    return NextResponse.json({ error: 'Wall not found in this room.' }, { status: 404 })
  }

  const body = await req.json().catch(() => ({}))
  const patch = { ...(body || {}) }
  if (patch.originalImage) {
    const parsed = parseDataUrl(patch.originalImage)
    if (!parsed || 'error' in parsed) {
      return NextResponse.json(
        {
          errorCode: 'invalid_image',
          error: parsed?.error || 'Invalid wall image.',
        },
        { status: 400 }
      )
    }
    const newHash = crypto.createHash('sha256').update(parsed.buffer).digest('hex')
    patch.imageHash = newHash
    if ((patch.wallSlot || existing.wallSlot) === 'floor') {
      patch.scanStatus = 'floor_surface'
    } else if (newHash !== existing.imageHash) {
      const cached = await findAnalyzedProjectByHash(newHash)
      if (
        cached &&
        Array.isArray(cached.analysisRecord.walls) &&
        cached.analysisRecord.walls.length > 0
      ) {
        incrementUsageStat('cached_analysis_reuse_count')
        patch.analysisId = cached.analysisRecord.id
        patch.walls = cached.analysisRecord.walls.map(
          (w: Record<string, unknown>, i: number) => ({ ...w, selected: i === 0 })
        )
        patch.exclusions = cached.analysisRecord.exclusions || []
        patch.scan = cached.analysisRecord.analysis
        patch.scanStatus = 'cached_scan_reused'
        patch.segmentationMask = JSON.stringify({
          type: 'polygon-mask',
          walls: patch.walls,
          exclusions: patch.exclusions,
        })
      } else {
        patch.walls = []
        patch.exclusions = []
        patch.scan = null
        patch.segmentationMask = null
        patch.scanStatus = 'scan_pending'
      }
    }
  }
  const updated = updateRoomWallAndDesign(wallId, patch)
  return NextResponse.json({ wall: updated })
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string; wallId: string }> }
) {
  await ensureDbReady()
  const { id: roomId, wallId } = await context.params
  const existing = getRoomWallById(wallId)
  if (!existing || existing.roomProjectId !== roomId) {
    return NextResponse.json({ error: 'Wall not found in this room.' }, { status: 404 })
  }
  deleteRoomWall(wallId)
  const room = getRoomProjectWithWalls(roomId)
  return NextResponse.json({ ok: true, room })
}
