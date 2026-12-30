"use client"

import { useEffect, useMemo, useState } from 'react'
import { apiUrl } from '@/lib/api'
import { FALLBACK_CATEGORIES, FALLBACK_MATERIALS } from '@/lib/fallbackCatalog'
import Navbar from '@/components/Navbar'
import Hero from '@/components/Hero'
import CategoryShowcase from '@/components/CategoryShowcase'
import WallStudio from '@/features/walls/WallStudio'
import MaterialGallery from '@/components/MaterialGallery'
import HowItWorksAndBenefits from '@/components/HowItWorksAndBenefits'
import type { Category, Material, MaterialFilters } from '@/types/studio'

function getSessionId(): string {
  if (typeof window === 'undefined') return 'sess_ssr'
  const key = 'atelier_wall_session_id'
  let id = localStorage.getItem(key)
  if (!id) {
    id = `sess_${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(key, id)
  }
  return id
}

export default function StudioApp() {
  const [categories, setCategories] = useState<Category[]>([])
  const [materials, setMaterials] = useState<Material[]>([])
  const [activeCategory, setActiveCategory] = useState('all')
  const [filters, setFilters] = useState<MaterialFilters>({
    subcategory: 'all',
    color: 'all',
    finish: 'all',
    style: 'all',
    texture: 'all',
    q: '',
  })
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null)
  const [favorites, setFavorites] = useState<string[]>([])
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('atelier_wall_favorites') || '[]')
      if (Array.isArray(saved)) setFavorites(saved)
    } catch {
      // ignore invalid localStorage
    }

    const sessionId = getSessionId()
    async function loadInitial() {
      try {
        const [catRes, matRes, favRes] = await Promise.all([
          fetch(apiUrl('/api/categories')),
          fetch(apiUrl('/api/materials')),
          fetch(apiUrl('/api/favorites'), { headers: { 'x-session-id': sessionId } }),
        ])
        if (!catRes.ok || !matRes.ok) {
          throw new Error('Backend API not available')
        }
        const catData = await catRes.json()
        const matData = await matRes.json()
        const favData = favRes.ok ? await favRes.json() : { favorites: [] }

        setCategories(catData.categories?.length ? catData.categories : FALLBACK_CATEGORIES)
        const loadedMaterials: Material[] = matData.materials?.length
          ? matData.materials
          : FALLBACK_MATERIALS
        setMaterials(loadedMaterials)
        if (Array.isArray(favData.favorites) && favData.favorites.length > 0) {
          setFavorites(favData.favorites)
        }
        const defaultMat =
          loadedMaterials.find((m) => m.id === 'ww-fluted-oak') || loadedMaterials[0]
        setSelectedMaterial(defaultMat || null)
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error'
        console.warn('Backend unreachable, using built-in studio catalog:', msg)
        setCategories(FALLBACK_CATEGORIES)
        setMaterials(FALLBACK_MATERIALS)
        setSelectedMaterial(
          FALLBACK_MATERIALS.find((m) => m.id === 'ww-fluted-oak') || FALLBACK_MATERIALS[0]
        )
      } finally {
        setLoading(false)
      }
    }
    loadInitial()
  }, [])

  const handleCategoryChange = (catId: string) => {
    setActiveCategory(catId)
    setShowFavoritesOnly(false)
    setFilters((prev) => ({ ...prev, subcategory: 'all' }))
  }

  const handleSelectCategoryFromShowcase = (catId: string) => {
    handleCategoryChange(catId)
    document.getElementById('materials')?.scrollIntoView({ behavior: 'smooth' })
  }

  const handleSelectDesign = (mat: Material) => {
    setSelectedMaterial(mat)
    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' })
  }

  const handleToggleFavorite = async (materialId: string) => {
    const nextLocal = favorites.includes(materialId)
      ? favorites.filter((id) => id !== materialId)
      : [...favorites, materialId]
    setFavorites(nextLocal)
    localStorage.setItem('atelier_wall_favorites', JSON.stringify(nextLocal))

    try {
      const res = await fetch(apiUrl('/api/favorites/toggle'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': getSessionId(),
        },
        body: JSON.stringify({ materialId }),
      })
      if (!res.ok) return
      const data = await res.json()
      if (Array.isArray(data.favorites)) {
        setFavorites(data.favorites)
        localStorage.setItem('atelier_wall_favorites', JSON.stringify(data.favorites))
      }
    } catch {
      // LocalStorage persistence already updated
    }
  }

  const categoryPool = useMemo(
    () =>
      activeCategory === 'all'
        ? materials
        : materials.filter((m) => m.categoryId === activeCategory),
    [materials, activeCategory]
  )

  const facets = useMemo(
    () => ({
      colors: [...new Set(categoryPool.map((m) => m.color))].sort(),
      finishes: [...new Set(categoryPool.map((m) => m.finishType))].sort(),
      styles: [...new Set(categoryPool.map((m) => m.designStyle))].sort(),
      textures: [...new Set(categoryPool.map((m) => m.textureType))].sort(),
    }),
    [categoryPool]
  )

  const filteredMaterials = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return categoryPool.filter((m) => {
      if (filters.subcategory !== 'all' && m.subcategory !== filters.subcategory) return false
      if (filters.color !== 'all' && m.color !== filters.color) return false
      if (filters.finish !== 'all' && m.finishType !== filters.finish) return false
      if (filters.style !== 'all' && m.designStyle !== filters.style) return false
      if (filters.texture !== 'all' && m.textureType !== filters.texture) return false
      if (
        query &&
        !m.name.toLowerCase().includes(query) &&
        !m.subcategory.toLowerCase().includes(query) &&
        !m.materialType.toLowerCase().includes(query) &&
        !m.color.toLowerCase().includes(query)
      ) {
        return false
      }
      return true
    })
  }, [categoryPool, filters])

  const featuredMaterials = useMemo(() => materials.filter((m) => m.featured), [materials])

  const scrollToStudio = () =>
    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth' })
  const scrollToMaterials = () =>
    document.getElementById('materials')?.scrollIntoView({ behavior: 'smooth' })

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF8F5] text-[#1C1B19]">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#C6A77D] border-t-[#1C1B19]" />
        <p className="font-display mt-4 text-2xl font-semibold">Loading Atelier Wall Studio…</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1B19]">
      <Navbar
        favoriteCount={favorites.length}
        onStartDesigning={scrollToStudio}
        onExploreMaterials={scrollToMaterials}
        onShowFavorites={() => {
          setShowFavoritesOnly(true)
          scrollToMaterials()
        }}
      />

      <main>
        <Hero
          featuredMaterial={selectedMaterial || featuredMaterials[0]}
          onStartDesigning={scrollToStudio}
          onExploreMaterials={scrollToMaterials}
        />

        <CategoryShowcase
          categories={categories}
          materials={materials}
          activeCategory={activeCategory}
          onSelectCategory={handleSelectCategoryFromShowcase}
        />

        <WallStudio
          categories={categories}
          materials={materials}
          selectedMaterial={selectedMaterial}
          onSelectMaterial={setSelectedMaterial}
          favorites={favorites}
          onToggleFavorite={handleToggleFavorite}
        />

        <MaterialGallery
          categories={categories}
          materials={filteredMaterials}
          facets={facets}
          activeCategory={activeCategory}
          onCategoryChange={handleCategoryChange}
          filters={filters}
          onFilterChange={setFilters}
          selectedMaterialId={selectedMaterial?.id}
          favorites={favorites}
          onToggleFavorite={handleToggleFavorite}
          onSelectDesign={handleSelectDesign}
          showFavoritesOnly={showFavoritesOnly}
          onToggleFavoritesOnly={setShowFavoritesOnly}
        />

        <HowItWorksAndBenefits
          featuredMaterials={featuredMaterials}
          onSelectDesign={handleSelectDesign}
        />
      </main>

      <footer className="border-t border-[#E5DDD0] bg-[#FAF8F5] py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-[#756E64] sm:flex-row sm:px-6 lg:px-8">
          <p className="font-display text-lg font-semibold text-[#1C1B19]">
            ATELIER WALL · AI Smart Wall Design &amp; Visualization Studio
          </p>
          <p>
            Interactive Demo Mode: Perspective texture mapping &amp; room lighting preservation.
            MySQL &amp; AI API ready.
          </p>
        </div>
      </footer>
    </div>
  )
}
