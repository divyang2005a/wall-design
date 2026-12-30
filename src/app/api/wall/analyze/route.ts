import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  createWallProject,
  ensureDbReady,
  findAnalyzedProjectByHash,
  getUsageStats,
  incrementUsageStat,
  saveWallAnalysis,
} from '@/lib/server/db'
import {
  getSessionId,
  inFlightScans,
  parseDataUrl,
  runDeduplicatedAnalysis,
} from '@/lib/server/apiHelpers'
import {
  classifyGeminiError,
  getQuotaState,
  logGeminiRequest,
} from '@/lib/server/geminiService'

export async function POST(req: NextRequest) {
  await ensureDbReady()
  const body = await req.json().catch(() => ({}))
  const {
    imageDataUrl,
    width,
    height,
    roomLabel,
    projectId: existingProjectId,
    forceReanalyze = false,
  } = body || {}

  const parsed = parseDataUrl(imageDataUrl)
  if (!parsed) {
    return NextResponse.json(
      {
        errorCode: 'invalid_image',
        classification: 'invalid_image',
        error: 'Valid JPG, PNG, or WEBP imageDataUrl is required.',
        userMessage: 'Please upload a valid JPG, PNG, or WEBP photograph.',
      },
      { status: 400 }
    )
  }
  if ('error' in parsed) {
    return NextResponse.json(
      {
        errorCode: 'invalid_image',
        classification: 'invalid_image',
        error: parsed.error,
        userMessage: parsed.error,
      },
      { status: 413 }
    )
  }

  const imageHash = crypto.createHash('sha256').update(parsed.buffer).digest('hex')

  if (!forceReanalyze) {
    const existing = await findAnalyzedProjectByHash(imageHash)
    if (
      existing &&
      Array.isArray(existing.analysisRecord.walls) &&
      existing.analysisRecord.walls.length > 0
    ) {
      incrementUsageStat('cached_analysis_reuse_count')
      const cachedModel =
        existing.analysisRecord.ai_model ||
        process.env.GEMINI_ANALYSIS_MODEL ||
        'gemini-3.5-flash'
      logGeminiRequest({
        wallId: null,
        imageHash,
        model: cachedModel,
        requestType: 'room_analyze',
        httpStatus: 200,
        responseTimeMs: 0,
        retryCount: 0,
        cached: true,
      })
      return NextResponse.json({
        cached: true,
        geminiContacted: false,
        errorCode: 'cached_analysis_available',
        mode: 'cached-analysis',
        provider: existing.analysisRecord.ai_provider || 'gemini',
        model: cachedModel,
        projectId: existing.project.id,
        analysisId: existing.analysisRecord.id,
        imageHash,
        analysis: {
          ...existing.analysisRecord.analysis,
          walls: existing.analysisRecord.walls,
          exclusions: existing.analysisRecord.exclusions,
        },
        usage: getUsageStats(),
      })
    }
  }

  const currentQuota = getQuotaState()
  if (currentQuota.dailyQuotaExhausted) {
    return NextResponse.json(
      {
        status: 429,
        geminiContacted: false,
        errorCode: 'daily_quota_exhausted',
        classification: 'daily_quota_exhausted',
        model: process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3.5-flash',
        userMessage:
          'Daily AI scan limit reached. Your existing scanned walls and material previews are still available. Try again after your API quota resets.',
        studioNotice:
          'Daily AI scan limit reached. Your existing scanned walls and material previews are still available. Try again after your API quota resets.',
        error:
          'Daily AI scan limit reached. Your existing scanned walls and material previews are still available. Try again after your API quota resets.',
        quotaState: currentQuota,
        needsManualWallSelection: true,
        usage: getUsageStats(),
      },
      { status: 429 }
    )
  }

  if (inFlightScans.has(imageHash)) {
    return NextResponse.json(
      {
        status: 409,
        errorCode: 'scan_in_progress',
        classification: 'scan_in_progress',
        userMessage: 'AI scan is already in progress for this photograph.',
        error: 'AI scan is already in progress for this photograph.',
      },
      { status: 409 }
    )
  }

  const sessionId = getSessionId(req)
  const projectId = existingProjectId || `proj_${crypto.randomBytes(6).toString('hex')}`

  try {
    if (!existingProjectId) {
      await createWallProject({
        id: projectId,
        sessionId,
        roomLabel: roomLabel || 'Uploaded Room',
        originalImage: imageDataUrl,
        imageHash,
        status: 'analyzing',
      })
    }

    incrementUsageStat('total_analysis_requests')
    const { model, analysis } = await runDeduplicatedAnalysis({
      imageHash,
      imageBase64: parsed.base64Data,
      mimeType: parsed.mimeType,
      width,
      height,
      requestType: 'room_analyze',
    })

    const walls = Array.isArray(analysis?.walls) ? analysis.walls : []
    const exclusions = Array.isArray(analysis?.exclusions) ? analysis.exclusions : []
    const analysisId = `ana_${crypto.randomBytes(6).toString('hex')}`
    const perspectiveInfo = walls
      .map((w: { label?: string; perspective?: string }) => `${w.label}:${w.perspective || 'frontal'}`)
      .join(', ')

    await saveWallAnalysis({
      id: analysisId,
      projectId,
      analysisJson: analysis,
      wallsJson: walls,
      exclusionsJson: exclusions,
      aiProvider: 'gemini',
      aiModel: model,
      perspectiveInfo,
      status: walls.length > 0 ? 'analyzed' : 'uncertain',
    })

    if (walls.length === 0) {
      incrementUsageStat('failed_wall_scans')
      return NextResponse.json(
        {
          projectId,
          analysisId,
          imageHash,
          errorCode: 'scan_failed',
          classification: 'segmentation_uncertain',
          userMessage: 'Could not detect wall boundaries with certainty.',
          needsManualWallSelection: false,
          usage: getUsageStats(),
        },
        { status: 422 }
      )
    }

    incrementUsageStat('successful_wall_scans')

    return NextResponse.json({
      cached: false,
      geminiContacted: true,
      mode: 'gemini-vision',
      provider: 'gemini',
      model,
      projectId,
      analysisId,
      imageHash,
      analysis,
      usage: getUsageStats(),
    })
  } catch (err) {
    const model = process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3.5-flash'
    const classified = classifyGeminiError(err, model, 'room_analyze')
    return NextResponse.json(
      {
        ...classified,
        geminiContacted: true,
        projectId,
        imageHash,
        error: classified.userMessage,
        needsManualWallSelection: true,
        usage: getUsageStats(),
      },
      { status: classified.status }
    )
  }
}
