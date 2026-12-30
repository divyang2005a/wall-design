import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  createWallProject,
  ensureDbReady,
  getMaterialByIdFromDb,
  getUsageStats,
  incrementUsageStat,
  saveDesignGeneration,
  updateRoomWallAndDesign,
} from '@/lib/server/db'
import { getSessionId, parseDataUrl } from '@/lib/server/apiHelpers'
import { classifyGeminiError, editWallWithGemini } from '@/lib/server/geminiService'

export async function POST(req: NextRequest) {
  await ensureDbReady()
  const body = await req.json().catch(() => ({}))
  const {
    projectId,
    roomId,
    wallId,
    materialId,
    customMaterialName,
    customMaterialType,
    imageDataUrl,
    maskDataUrl,
    materialRefDataUrl,
    variation = 'natural',
    model,
    wallLabel = 'selected wall',
    exclusionsSummary = '',
  } = body || {}

  let material = await getMaterialByIdFromDb(materialId)
  if (!material && customMaterialName) {
    material = {
      id: materialId || 'custom',
      categoryId: 'custom',
      name: customMaterialName,
      materialType: customMaterialType || 'Custom Design',
      subcategory: customMaterialType || 'Custom',
      color: 'Custom',
      finishType: 'Custom',
      textureType: 'Custom',
      designStyle: 'Custom',
      dimensions: 'Custom',
      priceTier: 'Custom',
    }
  }
  if (!material) {
    return NextResponse.json({ error: 'Selected material not found.' }, { status: 404 })
  }

  const parsedImage = parseDataUrl(imageDataUrl)
  if (!parsedImage) {
    return NextResponse.json(
      { error: 'Valid room photograph (JPG, PNG, or WEBP) is required.' },
      { status: 400 }
    )
  }
  if ('error' in parsedImage) {
    return NextResponse.json({ error: parsedImage.error }, { status: 413 })
  }

  const parsedMask = maskDataUrl ? parseDataUrl(maskDataUrl) : null
  const parsedRef = materialRefDataUrl ? parseDataUrl(materialRefDataUrl) : null

  let activeProjectId = projectId
  if (!activeProjectId) {
    activeProjectId = `proj_${crypto.randomBytes(6).toString('hex')}`
    await createWallProject({
      id: activeProjectId,
      sessionId: getSessionId(req),
      roomLabel: 'Studio Project',
      originalImage: imageDataUrl,
      status: 'generating',
    })
  }

  const selectedModel = model || process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image'

  try {
    incrementUsageStat('image_generation_requests')
    const result = await editWallWithGemini({
      imageBase64: parsedImage.base64Data,
      imageMimeType: parsedImage.mimeType,
      maskBase64: parsedMask && !('error' in parsedMask) ? parsedMask.base64Data : null,
      material,
      materialRefBase64: parsedRef && !('error' in parsedRef) ? parsedRef.base64Data : null,
      materialRefMimeType: parsedRef && !('error' in parsedRef) ? parsedRef.mimeType : undefined,
      variation,
      wallLabel,
      exclusionsSummary,
      modelOverride: selectedModel,
      wallId: wallId || null,
    })

    const generationId = `gen_${crypto.randomBytes(6).toString('hex')}`
    await saveDesignGeneration({
      id: generationId,
      projectId: activeProjectId,
      materialId: material.id,
      generatedImage: result.imageDataUrl,
      generationProvider: 'gemini',
      modelName: result.model,
      variation,
      status: 'completed',
    })
    if (roomId && wallId) {
      updateRoomWallAndDesign(wallId, { aiGeneratedPreview: result.imageDataUrl })
    }

    return NextResponse.json({
      mode: 'ai',
      provider: 'gemini',
      model: result.model,
      projectId: activeProjectId,
      generationId,
      material,
      imageDataUrl: result.imageDataUrl,
      generatedAt: new Date().toISOString(),
    })
  } catch (err) {
    const classified = classifyGeminiError(err, selectedModel, 'wall_generate')
    return NextResponse.json(
      {
        ...classified,
        projectId: activeProjectId,
        error: classified.userMessage,
        fallbackMode: 'demo',
        usage: getUsageStats(),
      },
      { status: classified.status }
    )
  }
}
