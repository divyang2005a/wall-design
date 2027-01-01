import { GoogleGenAI } from '@google/genai'

const geminiRequestLogs = []
const MAX_REQUEST_LOGS = 100

const quotaState = {
  dailyQuotaExhausted: false,
  lastExhaustedAt: null,
  lastModel: null,
  reason: null,
}

export function setQuotaExhausted(model, reason = '') {
  quotaState.dailyQuotaExhausted = true
  quotaState.lastExhaustedAt = new Date().toISOString()
  quotaState.lastModel = model || null
  quotaState.reason = String(reason || '').slice(0, 300)
}

export function clearQuotaExhausted() {
  quotaState.dailyQuotaExhausted = false
  quotaState.lastExhaustedAt = null
  quotaState.lastModel = null
  quotaState.reason = null
}

export function getQuotaState() {
  if (quotaState.dailyQuotaExhausted && quotaState.lastExhaustedAt) {
    const elapsed = Date.now() - new Date(quotaState.lastExhaustedAt).getTime()
    if (elapsed > 24 * 60 * 60 * 1000) {
      clearQuotaExhausted()
    }
  }
  return { ...quotaState }
}

export function logGeminiRequest({
  wallId = null,
  imageHash = null,
  model = null,
  requestType = 'unknown',
  httpStatus = 200,
  responseTimeMs = 0,
  retryCount = 0,
  cached = false,
  classification = null,
}) {
  const entry = {
    timestamp: new Date().toISOString(),
    wallId: wallId || null,
    imageHash: imageHash ? String(imageHash).slice(0, 16) : null,
    model: model || null,
    requestType,
    httpStatus,
    responseTimeMs: Math.round(responseTimeMs),
    retryCount,
    cached: Boolean(cached),
    ...(classification ? { classification } : {}),
  }
  geminiRequestLogs.unshift(entry)
  if (geminiRequestLogs.length > MAX_REQUEST_LOGS) {
    geminiRequestLogs.length = MAX_REQUEST_LOGS
  }
  console.log('[GeminiRequest]', JSON.stringify(entry))
  return entry
}

export function getGeminiRequestLogs() {
  return geminiRequestLogs.slice()
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.')
    err.status = 503
    err.classification = 'unconfigured'
    throw err
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  })
}

export function isDailyQuotaExhaustedMessage(rawMsg = '') {
  return /generate_content_free_tier_requests|free_tier.*limit:\s*0|PerDay|RequestsPerDay|daily.*quota|billing.*quota/i.test(
    rawMsg
  )
}

export function extractRetryAfterMs(err) {
  const headerVal =
    err?.headers?.['retry-after'] ||
    err?.response?.headers?.get?.('retry-after') ||
    err?.response?.headers?.['retry-after']
  if (headerVal) {
    const sec = Number(headerVal)
    if (Number.isFinite(sec) && sec > 0) return Math.min(sec * 1000, 15000)
  }
  const rawMsg = String(err?.message || '')
  const match = rawMsg.match(/retry\s*(?:in|after)\s*([0-9]+(?:\.[0-9]+)?)\s*s/i)
  if (match) {
    const sec = Number(match[1])
    if (Number.isFinite(sec) && sec > 0) return Math.min(Math.ceil(sec * 1000), 15000)
  }
  return null
}

export function classifyGeminiError(err, model, requestType = 'wall_scan') {
  const rawMsg = String(err?.message || 'Gemini API request failed')
  let status = Number(err?.status || 500)
  let classification = 'server_error'
  let errorCode = 'server_error'
  let userMessage = 'Gemini AI service encountered an error. You can continue designing using Demo Mode.'

  if (/API_KEY_INVALID|API key not valid|401/i.test(rawMsg)) {
    status = 401
    classification = 'invalid_api_key'
    errorCode = 'server_error'
    userMessage = 'Invalid Gemini API key. Please check server configuration.'
  } else if (status === 429 || /RESOURCE_EXHAUSTED|quota|429/i.test(rawMsg)) {
    status = 429
    const dailyExhausted = isDailyQuotaExhaustedMessage(rawMsg)
    if (dailyExhausted) {
      classification = 'daily_quota_exhausted'
      errorCode = 'daily_quota_exhausted'
      setQuotaExhausted(model, rawMsg)
      userMessage =
        requestType === 'wall_generate'
          ? 'AI image generation quota has been exhausted. You can continue designing using Demo Mode.'
          : 'Daily AI scan limit reached. Your existing scanned walls and material previews are still available. Try again after your API quota resets.'
    } else {
      classification = 'rate_limit_exceeded'
      errorCode = 'rate_limit_exceeded'
      userMessage =
        requestType === 'wall_generate'
          ? 'AI image generation is temporarily busy. Please try again shortly.'
          : 'AI scanning is temporarily busy. Please try again shortly.'
    }
  } else if (/NOT_FOUND|not found|unsupported|404/i.test(rawMsg)) {
    status = 404
    classification = 'unsupported_model'
    errorCode = 'server_error'
    userMessage = `Selected Gemini model (${model}) is not supported on this endpoint.`
  } else if (/PERMISSION_DENIED|403/i.test(rawMsg)) {
    status = 403
    classification = 'permission_denied'
    errorCode = 'server_error'
    userMessage = 'Gemini API permission denied for this key or model.'
  } else if (/fetch failed|ENOTFOUND|ECONNREFUSED|network/i.test(rawMsg)) {
    status = 502
    classification = 'network_error'
    errorCode = 'server_error'
    userMessage = 'Unable to reach Gemini API. Check internet connection or continue in Demo Mode.'
  }

  return {
    status,
    errorCode,
    classification,
    model,
    userMessage,
    diagnostic: rawMsg.slice(0, 400),
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function executeWithRateLimitBackoff(fn, { maxRetries = 2 } = {}) {
  let retryCount = 0
  while (true) {
    try {
      const result = await fn()
      return { result, retryCount }
    } catch (err) {
      const rawMsg = String(err?.message || '')
      const is429 = Number(err?.status) === 429 || /RESOURCE_EXHAUSTED|429/i.test(rawMsg)
      const isDailyQuota = isDailyQuotaExhaustedMessage(rawMsg)
      if (!is429 || isDailyQuota || retryCount >= maxRetries) {
        err.retryCount = retryCount
        throw err
      }
      retryCount += 1
      const retryAfterMs = extractRetryAfterMs(err)
      const expDelayMs = 1000 * Math.pow(2, retryCount - 1)
      const jitterMs = Math.floor(Math.random() * 400)
      const waitMs = retryAfterMs ?? expDelayMs + jitterMs
      await sleep(waitMs)
    }
  }
}

export async function analyzeRoomWithGemini({
  imageBase64,
  mimeType,
  width,
  height,
  wallId = null,
  imageHash = null,
  requestType = 'wall_scan',
}) {
  const model = process.env.GEMINI_ANALYSIS_MODEL || 'gemini-3.5-flash'
  const ai = getGeminiClient()
  const startedAt = Date.now()

  const prompt = `You are an expert architectural interior vision analyzer.
Analyze this room photograph (${width || 'unknown'}x${height || 'unknown'}) and return ONLY valid JSON with this structure:
{
  "roomType": "string",
  "lighting": "string describing light direction and shadows",
  "uncertainty": "string describing any occluded or uncertain boundaries, or 'none'",
  "walls": [
    {
      "id": "wall-1",
      "label": "Main Accent Wall",
      "perspective": "frontal | angled-left | angled-right",
      "redesignable": true,
      "confidence": 0.92,
      "polygon": [{"x": 0.05, "y": 0.08}, {"x": 0.95, "y": 0.08}, {"x": 0.95, "y": 0.68}, {"x": 0.05, "y": 0.68}]
    }
  ],
  "floor": {
    "detected": true,
    "confidence": 0.9,
    "uncertain": false,
    "polygon": [{"x": 0.0, "y": 0.70}, {"x": 1.0, "y": 0.70}, {"x": 1.0, "y": 1.0}, {"x": 0.0, "y": 1.0}]
  },
  "ceiling": {
    "detected": true,
    "polygon": [{"x": 0.0, "y": 0.0}, {"x": 1.0, "y": 0.0}, {"x": 1.0, "y": 0.07}, {"x": 0.0, "y": 0.07}]
  },
  "exclusions": [
    {
      "id": "excl-1",
      "type": "sofa | chair | table | curtain | door | window | wall_decor | ac_unit | switch | socket | tv | artwork | furniture",
      "label": "Split AC Unit",
      "polygon": [{"x": 0.2, "y": 0.1}, {"x": 0.4, "y": 0.1}, {"x": 0.4, "y": 0.2}, {"x": 0.2, "y": 0.2}]
    }
  ]
}
Rules:
- All x and y coordinates MUST be normalized between 0.0 and 1.0.
- Trace actual wall boundaries and corners (do NOT force a rectangle if the wall is angled). Do NOT include the floor or ceiling inside "walls".
- Segment the visible floor region in "floor". If no floor is visible in the photo, set "floor.detected": false and "floor.polygon": [].
- If the floor-wall boundary is occluded by furniture or unclear, set "floor.uncertain": true.
- Detect EVERY sofa, chair, table, curtain, door, window, wall decoration, AC unit, electrical switch, socket, TV, artwork, and furniture in "exclusions" so they are preserved and never treated as floor or wall material.
- If multiple walls are visible, include each distinct wall in "walls".`

  try {
    const { result: response, retryCount } = await executeWithRateLimitBackoff(() =>
      ai.models.generateContent({
        model,
        contents: [
          { inlineData: { mimeType, data: imageBase64 } },
          prompt,
        ],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      })
    )

    const parsed = JSON.parse(response.text || '{}')
    logGeminiRequest({
      wallId,
      imageHash,
      model,
      requestType,
      httpStatus: 200,
      responseTimeMs: Date.now() - startedAt,
      retryCount,
      cached: false,
    })
    return { model, analysis: parsed, retryCount }
  } catch (err) {
    const classified = classifyGeminiError(err, model, requestType)
    logGeminiRequest({
      wallId,
      imageHash,
      model,
      requestType,
      httpStatus: classified.status,
      responseTimeMs: Date.now() - startedAt,
      retryCount: err?.retryCount || 0,
      cached: false,
      classification: classified.classification,
    })
    throw err
  }
}

export async function editWallWithGemini({
  imageBase64,
  imageMimeType,
  maskBase64,
  material,
  materialRefBase64,
  materialRefMimeType,
  variation = 'natural',
  wallLabel = 'selected wall',
  exclusionsSummary = '',
  modelOverride,
  wallId = null,
  imageHash = null,
}) {
  const model = modelOverride || process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image'
  const ai = getGeminiClient()
  const startedAt = Date.now()

  const variationLabels = {
    natural: 'Natural Daylight',
    warm: 'Warm Evening Lighting',
    bold: 'Large Scale Architectural Proportions',
    subtle: 'Soft Architectural Daylight',
  }
  const lightingMood = variationLabels[variation] || variationLabels.natural

  const prompt = [
    `Redesign ONLY the selected wall surface (${wallLabel}) in the first room photograph using the material shown in the reference swatch.`,
    `Selected Material: ${material.name} (${material.materialType}, ${material.subcategory}).`,
    `Properties: ${material.color} color, ${material.finishType} finish, ${material.textureType} texture, ${material.designStyle} style, dimensions ${material.dimensions || 'architectural standard'}.`,
    `Lighting mood: ${lightingMood}.`,
    maskBase64 ? `Use the provided segmentation mask image (transparent/white target wall vs protected black regions) as the editing boundary.` : '',
    exclusionsSummary ? `Strictly preserve and do NOT alter these objects: ${exclusionsSummary}.` : '',
    `Preserve exact original room architecture, camera perspective, ceiling, floor, furniture, AC units, switches, windows, doors, and natural shadows.`,
    `Do not modify unselected walls. Output a photorealistic redesigned room photograph.`,
  ]
    .filter(Boolean)
    .join(' ')

  const contents = [
    { inlineData: { mimeType: imageMimeType, data: imageBase64 } },
  ]
  if (maskBase64) {
    contents.push({ inlineData: { mimeType: 'image/png', data: maskBase64 } })
  }
  if (materialRefBase64) {
    contents.push({
      inlineData: { mimeType: materialRefMimeType || 'image/jpeg', data: materialRefBase64 },
    })
  }
  contents.push(prompt)

  try {
    const { result: response, retryCount } = await executeWithRateLimitBackoff(() =>
      ai.models.generateContent({
        model,
        contents,
        config: {
          responseModalities: ['IMAGE', 'TEXT'],
        },
      })
    )

    const parts = response.candidates?.[0]?.content?.parts || []
    const imgPart = parts.find((p) => p.inlineData?.data)
    if (!imgPart) {
      const err = new Error('Gemini did not return an edited image.')
      err.status = 502
      throw err
    }

    const outMime = imgPart.inlineData.mimeType || 'image/png'
    logGeminiRequest({
      wallId,
      imageHash,
      model,
      requestType: 'wall_generate',
      httpStatus: 200,
      responseTimeMs: Date.now() - startedAt,
      retryCount,
      cached: false,
    })
    return {
      model,
      imageDataUrl: `data:${outMime};base64,${imgPart.inlineData.data}`,
      retryCount,
    }
  } catch (err) {
    const classified = classifyGeminiError(err, model, 'wall_generate')
    logGeminiRequest({
      wallId,
      imageHash,
      model,
      requestType: 'wall_generate',
      httpStatus: classified.status,
      responseTimeMs: Date.now() - startedAt,
      retryCount: err?.retryCount || 0,
      cached: false,
      classification: classified.classification,
    })
    throw err
  }
}
