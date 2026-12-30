import { NextRequest, NextResponse } from 'next/server'
import { ensureDbReady, getWallProjectWithDetails } from '@/lib/server/db'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id } = await context.params
  const project = await getWallProjectWithDetails(id)
  if (!project) {
    return NextResponse.json({ error: 'Wall project not found.' }, { status: 404 })
  }
  return NextResponse.json({ project })
}
