import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  createWallProject,
  ensureDbReady,
  findAnalyzedProjectByHash,
  getRoomWallById,
  getUsageStats,
  incrementUsageStat,
  saveWallAnalysis,
  updateRoomWallAndDesign,
} from '@/lib/server/db'
import {
  getSessionId,
  inFlightWallScans,
  parseDataUrl,
  runDeduplicatedAnalysis,
} from '@/lib/server/apiHelpers'
import {
  classifyGeminiError,
  getQuotaState,
  logGeminiRequest,
} from '@/lib/server/geminiService'

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; wallId: string }> }
) {
  await ensureDbReady()
  const { id: roomId, wallId } = await context.params
  const requestId = `req_${crypto.randomBytes(4).toString('hex')}`
  const wall = getRoomWallById(wallId)
  if (!wall || wall.roomProjectId !== roomId) {
    return NextResponse.json(
      { requestId, error: 'Wall not found in this room.' },
      { status: 404 }
    )
  }

  const parsed = parseDataUrl(wall.originalImage)
  if (!parsed || 'error' in parsed) {
    return NextResponse.json(
      { requestId, errorCode: 'invalid_image', error: 'Wall image is invalid or missing.' },
      { status: 400 }
    )
  }

  const body = await req.json().catch(() => ({}))
  const forceReanalyze = Boolean(body?.forceReanalyze)
  const imageHash =
    wall.imageHash || crypto.createHash('sha256').update(parsed.buffer).digest('hex')

  const logScanTrace = (fields: Record<string, unknown>) => {
    console.log(
      '[WallScanTrace]',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        requestId,
        wallId: wall.id,
        imageHash: imageHash.slice(0, 16),
        ...fields,
      })
    )
  }

  if (
    !forceReanalyze &&
    (wall.scanStatus === 'scan_completed' ||
      wall.scanStatus === 'cached_scan_reused' ||
      wall.scanStatus === 'scanned' ||
      wall.scanStatus === 'cached') &&
    Array.isArray(wall.walls) &&
    wall.walls.length > 0 &&
    wall.walls[0]?.polygon?.length >= 3
  ) {
    incrementUsageStat('cached_analysis_reuse_count')
    const cachedModel = process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3.5-flash'
    logScanTrace({ cacheStatus: 'wall_cache_hit', scanLockStatus: 'unlocked', source429: 'none' })
    logGeminiRequest({
      wallId: wall.id,
      imageHash,
      model: cachedModel,
      requestType: 'wall_scan',
      httpStatus: 200,
      responseTimeMs: 0,
      retryCount: 0,
      cached: true,
    })
    return NextResponse.json({
      requestId,
      cached: true,
      geminiContacted: false,
      errorCode: 'cached_scan_reused',
      mode: 'cached-analysis',
      model: cachedModel,
      wall,
      usage: getUsageStats(),
    })
  }

  if (!forceReanalyze) {
    const cached = await findAnalyzedProjectByHash(imageHash)
    if (
      cached &&
      Array.isArray(cached.analysisRecord.walls) &&
      cached.analysisRecord.walls.length > 0
    ) {
      incrementUsageStat('cached_analysis_reuse_count')
      const cachedModel =
        cached.analysisRecord.ai_model ||
        process.env.GEMINI_ANALYSIS_MODEL ||
        'gemini-3.5-flash'
      logScanTrace({ cacheStatus: 'hash_cache_hit', scanLockStatus: 'unlocked', source429: 'none' })
      logGeminiRequest({
        wallId: wall.id,
        imageHash,
        model: cachedModel,
        requestType: 'wall_scan',
        httpStatus: 200,
        responseTimeMs: 0,
        retryCount: 0,
        cached: true,
      })
      const updated = updateRoomWallAndDesign(wall.id, {
        imageHash,
        analysisId: cached.analysisRecord.id,
        walls: cached.analysisRecord.walls.map(
          (w: Record<string, unknown>, i: number) => ({ ...w, selected: i === 0 })
        ),
        exclusions: cached.analysisRecord.exclusions || [],
        scan: cached.analysisRecord.analysis,
        segmentationMask: JSON.stringify({
          type: 'polygon-mask',
          walls: cached.analysisRecord.walls,
          exclusions: cached.analysisRecord.exclusions || [],
        }),
        scanStatus: 'cached_scan_reused',
      })
      return NextResponse.json({
        requestId,
        cached: true,
        geminiContacted: false,
        errorCode: 'cached_scan_reused',
        mode: 'cached-analysis',
        model: cachedModel,
        wall: updated,
        usage: getUsageStats(),
      })
    }
  }

  if (inFlightWallScans.has(wall.id)) {
    logScanTrace({
      cacheStatus: 'cache_miss',
      scanLockStatus: 'locked_duplicate',
      source429: 'in_flight_lock',
    })
    return NextResponse.json(
      {
        requestId,
        error: 'A scan is already in progress for this wall.',
        userMessage: 'AI scan is already running for this wall. Please wait.',
        classification: 'scan_in_progress',
        errorCode: 'scan_in_progress',
      },
      { status: 409 }
    )
  }

  const hadCompletedScan =
    (wall.scanStatus === 'scan_completed' ||
      wall.scanStatus === 'cached_scan_reused' ||
      wall.scanStatus === 'scanned' ||
      wall.scanStatus === 'cached') &&
    Array.isArray(wall.walls) &&
    wall.walls.length > 0
  const currentQuota = getQuotaState()
  if (currentQuota.dailyQuotaExhausted) {
    if (!hadCompletedScan) {
      updateRoomWallAndDesign(wall.id, { scanStatus: 'daily_quota_exhausted' })
    }
    logScanTrace({
      cacheStatus: 'cache_miss',
      scanLockStatus: 'unlocked',
      source429: 'daily_quota_guard',
    })
    return NextResponse.json(
      {
        requestId,
        status: 429,
        geminiContacted: false,
        source429: 'daily_quota_guard',
        errorCode: 'daily_quota_exhausted',
        classification: 'daily_quota_exhausted',
        model: process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3.5-flash',
        userMessage:
          'Daily AI scan limit reached. Your existing scanned walls and material previews are still available. Try again after your API quota resets.',
        error:
          'Daily AI scan limit reached. Your existing scanned walls and material previews are still available. Try again after your API quota resets.',
        quotaState: currentQuota,
        wall: getRoomWallById(wall.id),
        usage: getUsageStats(),
      },
      { status: 429 }
    )
  }

  inFlightWallScans.add(wall.id)
  logScanTrace({ cacheStatus: 'cache_miss', scanLockStatus: 'acquired', source429: 'none' })
  try {
    incrementUsageStat('total_analysis_requests')
    const { model, analysis } = await runDeduplicatedAnalysis({
      imageHash,
      imageBase64: parsed.base64Data,
      mimeType: parsed.mimeType,
      width: body?.width,
      height: body?.height,
      wallId: wall.id,
      requestType: 'wall_scan',
    })

    const wallsJson = (Array.isArray(analysis?.walls) ? analysis.walls : [])
      .filter(
        (w: { polygon?: unknown[] }) => Array.isArray(w?.polygon) && w.polygon.length >= 3
      )
      .map((w: Record<string, unknown>, i: number) => ({
        ...w,
        selected: i === 0,
      }))
    const exclusionsJson = Array.isArray(analysis?.exclusions) ? analysis.exclusions : []

    if (wallsJson.length === 0) {
      incrementUsageStat('failed_wall_scans')
      updateRoomWallAndDesign(wall.id, { scanStatus: 'scan_failed' })
      return NextResponse.json(
        {
          errorCode: 'scan_failed',
          classification: 'segmentation_uncertain',
          userMessage: 'AI could not extract a valid wall boundary mask from this photograph.',
          wall: getRoomWallById(wall.id),
          usage: getUsageStats(),
        },
        { status: 422 }
      )
    }

    incrementUsageStat('successful_wall_scans')
    const maskPayload = JSON.stringify({
      type: 'polygon-mask',
      walls: wallsJson,
      exclusions: exclusionsJson,
    })

    const projId = `proj_${crypto.randomBytes(6).toString('hex')}`
    const analysisId = `ana_${crypto.randomBytes(6).toString('hex')}`
    await createWallProject({
      id: projId,
      sessionId: getSessionId(req),
      roomLabel: wall.wallName,
      originalImage: wall.originalImage,
      imageHash,
      status: 'analyzed',
    })
    await saveWallAnalysis({
      id: analysisId,
      projectId: projId,
      analysisJson: analysis,
      segmentationMask: maskPayload,
      wallsJson,
      exclusionsJson,
      aiProvider: 'gemini',
      aiModel: model,
      status: 'analyzed',
    })

    const updated = updateRoomWallAndDesign(wall.id, {
      imageHash,
      analysisId,
      walls: wallsJson,
      exclusions: exclusionsJson,
      scan: analysis,
      segmentationMask: maskPayload,
      scanStatus: 'scan_completed',
    })

    return NextResponse.json({
      cached: false,
      geminiContacted: true,
      errorCode: null,
      mode: 'gemini-vision',
      model,
      wall: updated,
      usage: getUsageStats(),
    })
  } catch (err) {
    incrementUsageStat('failed_wall_scans')
    const model = process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3.5-flash'
    const classified = classifyGeminiError(err, model, 'wall_scan')
    logScanTrace({
      cacheStatus: 'cache_miss',
      scanLockStatus: 'released',
      source429: classified.status === 429 ? 'upstream_gemini' : classified.classification,
    })
    if (!hadCompletedScan) {
      const nextStatus =
        classified.classification === 'daily_quota_exhausted'
          ? 'daily_quota_exhausted'
          : classified.classification === 'rate_limit_exceeded'
            ? 'temporary_rate_limit'
            : 'scan_failed'
      updateRoomWallAndDesign(wall.id, { scanStatus: nextStatus })
    }
    return NextResponse.json(
      {
        ...classified,
        geminiContacted: true,
        quotaState: getQuotaState(),
        wall: getRoomWallById(wall.id),
        error: classified.userMessage,
        usage: getUsageStats(),
      },
      { status: classified.status }
    )
  } finally {
    inFlightWallScans.delete(wall.id)
  }
}
