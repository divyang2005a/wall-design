import { NextResponse } from 'next/server'
import { ensureDbReady, getAllCategoriesFromDb } from '@/lib/server/db'

export async function GET() {
  await ensureDbReady()
  const categories = await getAllCategoriesFromDb()
  return NextResponse.json({ categories })
}
