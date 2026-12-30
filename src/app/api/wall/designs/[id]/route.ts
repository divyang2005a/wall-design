import { NextRequest, NextResponse } from 'next/server'
import { ensureDbReady, getDesignGenerationById } from '@/lib/server/db'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id } = await context.params
  const design = await getDesignGenerationById(id)
  if (!design) {
    return NextResponse.json({ error: 'Design generation not found.' }, { status: 404 })
  }
  return NextResponse.json({ design })
}
