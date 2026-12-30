import { NextRequest, NextResponse } from 'next/server'
import { ensureDbReady, getFavorites } from '@/lib/server/db'
import { getSessionId } from '@/lib/server/apiHelpers'

export async function GET(req: NextRequest) {
  await ensureDbReady()
  const favorites = await getFavorites(getSessionId(req))
  return NextResponse.json({ favorites })
}
