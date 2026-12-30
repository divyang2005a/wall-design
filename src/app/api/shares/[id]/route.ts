import { NextRequest, NextResponse } from 'next/server'
import { ensureDbReady, getShareRecord } from '@/lib/server/db'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id } = await context.params
  const record = await getShareRecord(id)
  if (!record) {
    return NextResponse.json({ error: 'Shared visualization not found.' }, { status: 404 })
  }
  return NextResponse.json({ record })
}
