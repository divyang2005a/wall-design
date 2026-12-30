import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  addCustomMaterialToRoom,
  ensureDbReady,
  listCustomMaterialsForRoom,
} from '@/lib/server/db'
import { parseDataUrl } from '@/lib/server/apiHelpers'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id } = await context.params
  const customMaterials = listCustomMaterialsForRoom(id)
  return NextResponse.json({ customMaterials })
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await ensureDbReady()
  const { id: roomId } = await context.params
  const body = await req.json().catch(() => ({}))
  const { name, materialType, referenceImage } = body || {}
  const parsed = parseDataUrl(referenceImage)
  if (!parsed || 'error' in parsed) {
    return NextResponse.json(
      { error: parsed?.error || 'Valid JPG, PNG, or WEBP design image is required.' },
      { status: 400 }
    )
  }
  const id = `cmat_${crypto.randomBytes(6).toString('hex')}`
  const customMaterials = addCustomMaterialToRoom({
    id,
    roomProjectId: roomId,
    name: name?.trim() || 'Custom Wall Design',
    materialType: materialType?.trim() || 'Custom Design',
    referenceImage,
  })
  const created = customMaterials.find((m: { id: string }) => m.id === id)
  return NextResponse.json({ material: created, customMaterials }, { status: 201 })
}
