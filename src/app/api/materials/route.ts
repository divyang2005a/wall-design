import { NextRequest, NextResponse } from 'next/server'
import { ensureDbReady, getAllMaterialsFromDb } from '@/lib/server/db'

export async function GET(req: NextRequest) {
  await ensureDbReady()
  const sp = req.nextUrl.searchParams
  const category = sp.get('category')
  const subcategory = sp.get('subcategory')
  const color = sp.get('color')
  const finish = sp.get('finish')
  const style = sp.get('style')
  const texture = sp.get('texture')
  const q = sp.get('q')
  const featured = sp.get('featured')

  const allMaterials = await getAllMaterialsFromDb()
  let items = [...allMaterials]

  if (category && category !== 'all') items = items.filter((m) => m.categoryId === category)
  if (subcategory && subcategory !== 'all') items = items.filter((m) => m.subcategory === subcategory)
  if (color && color !== 'all') items = items.filter((m) => m.color === color)
  if (finish && finish !== 'all') items = items.filter((m) => m.finishType === finish)
  if (style && style !== 'all') items = items.filter((m) => m.designStyle === style)
  if (texture && texture !== 'all') items = items.filter((m) => m.textureType === texture)
  if (featured === 'true') items = items.filter((m) => m.featured)
  if (q && q.trim()) {
    const query = q.trim().toLowerCase()
    items = items.filter(
      (m) =>
        m.name.toLowerCase().includes(query) ||
        m.subcategory.toLowerCase().includes(query) ||
        m.materialType.toLowerCase().includes(query) ||
        m.color.toLowerCase().includes(query) ||
        m.designStyle.toLowerCase().includes(query)
    )
  }

  const categoryPool =
    category && category !== 'all'
      ? allMaterials.filter((m) => m.categoryId === category)
      : allMaterials

  const facets = {
    colors: [...new Set(categoryPool.map((m) => m.color))].sort(),
    finishes: [...new Set(categoryPool.map((m) => m.finishType))].sort(),
    styles: [...new Set(categoryPool.map((m) => m.designStyle))].sort(),
    textures: [...new Set(categoryPool.map((m) => m.textureType))].sort(),
    subcategories: [...new Set(categoryPool.map((m) => m.subcategory))],
  }

  return NextResponse.json({ materials: items, facets, total: items.length })
}
