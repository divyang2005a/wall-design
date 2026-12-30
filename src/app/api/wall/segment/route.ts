import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createWallProject, ensureDbReady, saveWallAnalysis } from '@/lib/server/db'
import { getSessionId } from '@/lib/server/apiHelpers'

export async function POST(req: NextRequest) {
  await ensureDbReady()
  const body = await req.json().catch(() => ({}))
  const {
    projectId,
    walls = [],
    exclusions = [],
    segmentationMask = null,
    roomLabel,
    originalImage,
  } = body || {}

  if (!Array.isArray(walls) || walls.length === 0) {
    return NextResponse.json({ error: 'At least one wall polygon is required.' }, { status: 400 })
  }

  let activeProjectId = projectId
  if (!activeProjectId && originalImage) {
    activeProjectId = `proj_${crypto.randomBytes(6).toString('hex')}`
    await createWallProject({
      id: activeProjectId,
      sessionId: getSessionId(req),
      roomLabel: roomLabel || 'Manual Wall Project',
      originalImage,
      status: 'segmented',
    })
  }

  if (!activeProjectId) {
    return NextResponse.json(
      { error: 'projectId or originalImage is required.' },
      { status: 400 }
    )
  }

  const analysisId = `seg_${crypto.randomBytes(6).toString('hex')}`
  await saveWallAnalysis({
    id: analysisId,
    projectId: activeProjectId,
    analysisJson: { manualOverride: true },
    segmentationMask,
    wallsJson: walls,
    exclusionsJson: exclusions,
    status: 'segmented',
  })

  return NextResponse.json({
    ok: true,
    projectId: activeProjectId,
    analysisId,
    wallCount: walls.length,
    exclusionCount: exclusions.length,
  })
}
