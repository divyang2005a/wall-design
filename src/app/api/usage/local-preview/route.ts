import { NextResponse } from 'next/server'
import { ensureDbReady, getUsageStats, incrementUsageStat } from '@/lib/server/db'

export async function POST() {
  await ensureDbReady()
  incrementUsageStat('local_preview_render_count')
  return NextResponse.json({ ok: true, usage: getUsageStats() })
}
