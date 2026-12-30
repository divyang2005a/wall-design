import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createWallProject, ensureDbReady, saveFinalProjectDesign } from '@/lib/server/db'
import { getSessionId } from '@/lib/server/apiHelpers'

export async function POST(req: NextRequest) {
  await ensureDbReady()
  const body = await req.json().catch(() => ({}))
  const {
    projectId,
    materialId,
    finalSavedImage,
    originalImage,
    roomLabel,
    provider = 'local-canvas',
    modelName = 'perspective-mapper',
    variation = 'natural',
  } = body || {}

  if (!materialId || !finalSavedImage) {
    return NextResponse.json(
      { error: 'materialId and finalSavedImage are required.' },
      { status: 400 }
    )
  }

  let activeProjectId = projectId
  if (!activeProjectId && originalImage) {
    activeProjectId = `proj_${crypto.randomBytes(6).toString('hex')}`
    await createWallProject({
      id: activeProjectId,
      sessionId: getSessionId(req),
      roomLabel: roomLabel || 'Saved Wall Project',
      originalImage,
      status: 'saved',
    })
  }

  if (!activeProjectId) {
    return NextResponse.json(
      { error: 'projectId or originalImage is required.' },
      { status: 400 }
    )
  }

  const generationId = `gen_${crypto.randomBytes(6).toString('hex')}`
  const saved = await saveFinalProjectDesign({
    id: generationId,
    projectId: activeProjectId,
    materialId,
    finalSavedImage,
    provider,
    modelName,
    variation,
  })

  return NextResponse.json({ ok: true, ...saved }, { status: 201 })
}
