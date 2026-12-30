import type { NextRequest } from 'next/server'
import { analyzeRoomWithGemini } from '@/lib/server/geminiService'

const globalForLocks = globalThis as typeof globalThis & {
  __atelierInFlightScans?: Map<string, Promise<{ model: string; analysis: Record<string, unknown> }>>
  __atelierInFlightWallScans?: Set<string>
}

export const inFlightScans =
  globalForLocks.__atelierInFlightScans ??
  (globalForLocks.__atelierInFlightScans = new Map())

export const inFlightWallScans =
  globalForLocks.__atelierInFlightWallScans ??
  (globalForLocks.__atelierInFlightWallScans = new Set())

export function getSessionId(req: NextRequest): string {
  return (
    req.headers.get('x-session-id') ||
    req.nextUrl.searchParams.get('sessionId') ||
    'default-studio-session'
  )
}

export type ParsedDataUrl =
  | { mimeType: string; base64Data: string; buffer: Buffer }
  | { error: string }

export function parseDataUrl(dataUrl: unknown): ParsedDataUrl | null {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return null
  }
  const commaIdx = dataUrl.indexOf(',')
  if (commaIdx === -1) return null
  const meta = dataUrl.slice(0, commaIdx)
  const base64Data = dataUrl.slice(commaIdx + 1)
  const mimeMatch = meta.match(/data:(image\/[a-zA-Z0-9.+-]+);base64/)
  if (!mimeMatch) return null
  const mimeType = mimeMatch[1]
  const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
  if (!allowed.includes(mimeType)) return null
  const buffer = Buffer.from(base64Data, 'base64')
  if (buffer.length > 12 * 1024 * 1024) {
    return { error: 'Image exceeds 12 MB size limit.' }
  }
  return { mimeType, base64Data, buffer }
}

export async function runDeduplicatedAnalysis({
  imageHash,
  imageBase64,
  mimeType,
  width,
  height,
  wallId = null,
  requestType = 'wall_scan',
}: {
  imageHash: string
  imageBase64: string
  mimeType: string
  width?: number
  height?: number
  wallId?: string | null
  requestType?: string
}) {
  const key = imageHash || `${wallId || 'anon'}-${Date.now()}`
  if (inFlightScans.has(key)) {
    return inFlightScans.get(key)!
  }
  const promise = analyzeRoomWithGemini({
    imageBase64,
    mimeType,
    width,
    height,
    wallId,
    imageHash,
    requestType,
  }).finally(() => {
    inFlightScans.delete(key)
  })
  inFlightScans.set(key, promise)
  return promise
}
