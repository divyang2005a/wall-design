"use client"

import { Check, Filter, Heart, Search, Sparkles, X } from 'lucide-react'
import { getMaterialPreviewDataUrl } from '@/features/materials/textureEngine'
import type { Category, Material, MaterialFacets, MaterialFilters } from '@/types/studio'

interface MaterialGalleryProps {
  categories: Category[]
  materials: Material[]
  facets: MaterialFacets
  activeCategory: string
  onCategoryChange: (catId: string) => void
  filters: MaterialFilters
  onFilterChange: (filters: MaterialFilters) => void
  selectedMaterialId?: string
  favorites: string[]
  onToggleFavorite: (materialId: string) => void
  onSelectDesign: (material: Material) => void
  showFavoritesOnly: boolean
  onToggleFavoritesOnly: (value: boolean) => void
}

export default function MaterialGallery({
  categories,
  materials,
  facets,
  activeCategory,
  onCategoryChange,
  filters,
  onFilterChange,
  selectedMaterialId,
  favorites,
  onToggleFavorite,
  onSelectDesign,
  showFavoritesOnly,
  onToggleFavoritesOnly,
}: MaterialGalleryProps) {
  const activeCatObj = categories.find((c) => c.id === activeCategory)

  const displayedMaterials = showFavoritesOnly
    ? materials.filter((m) => favorites.includes(m.id))
    : materials

  const clearFilters = () => {
    onFilterChange({
      subcategory: 'all',
      color: 'all',
      finish: 'all',
      style: 'all',
      texture: 'all',
      q: '',
    })
    onToggleFavoritesOnly(false)
  }

  const hasActiveFilters =
    filters.subcategory !== 'all' ||
    filters.color !== 'all' ||
    filters.finish !== 'all' ||
    filters.style !== 'all' ||
    filters.texture !== 'all' ||
    filters.q.trim() !== '' ||
    showFavoritesOnly

  return (
    <section id="materials" className="border-t border-[#E6DFD3] bg-[#F5F0E8]/60 py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B68F5E]">
              Material Selection &amp; Design Gallery
            </p>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[#1C1B19] sm:text-4xl">
              {activeCatObj ? activeCatObj.name : 'All Architectural Wall Surfaces'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavoritesOnly(!showFavoritesOnly)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                showFavoritesOnly
                  ? 'border-[#1C1B19] bg-[#1C1B19] text-white'
                  : 'border-[#DCD3C4] bg-white text-[#1C1B19] hover:border-[#B68F5E]'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${showFavoritesOnly ? 'fill-white' : ''}`} />
              Saved Favorites ({favorites.length})
            </button>
          </div>
        </div>

        <div className="mt-6 flex gap-2 overflow-x-auto pb-1 sm:mt-8 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <button
            type="button"
            onClick={() => onCategoryChange('all')}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
              activeCategory === 'all'
                ? 'bg-[#1C1B19] text-white shadow-xs'
                : 'border border-[#DFD7CA] bg-white text-[#4A4640] hover:border-[#1C1B19]'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onCategoryChange(cat.id)}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
                activeCategory === cat.id
                  ? 'bg-[#1C1B19] text-white shadow-xs'
                  : 'border border-[#DFD7CA] bg-white text-[#4A4640] hover:border-[#1C1B19]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {activeCatObj && (
          <div className="mt-4 flex items-center gap-2 overflow-x-auto rounded-2xl border border-[#E5DDD0] bg-white/80 p-3 sm:flex-wrap">
            <span className="shrink-0 px-2 text-[11px] font-semibold uppercase tracking-wider text-[#80796E]">
              Subcategories:
            </span>
            <button
              type="button"
              onClick={() => onFilterChange({ ...filters, subcategory: 'all' })}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                filters.subcategory === 'all'
                  ? 'bg-[#B68F5E] text-white'
                  : 'bg-[#F4EFE8] text-[#4A4640] hover:bg-[#EAE2D6]'
              }`}
            >
              All {activeCatObj.name}
            </button>
            {activeCatObj.subcategories.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => onFilterChange({ ...filters, subcategory: sub })}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                  filters.subcategory === sub
                    ? 'bg-[#B68F5E] text-white'
                    : 'bg-[#F4EFE8] text-[#4A4640] hover:bg-[#EAE2D6]'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 grid gap-3 rounded-2xl border border-[#E5DDD0] bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#857E73]" />
            <input
              type="text"
              value={filters.q}
              onChange={(e) => onFilterChange({ ...filters, q: e.target.value })}
              placeholder="Search designs, stone, oak, marble..."
              className="w-full rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] py-2 pr-3 pl-9 text-xs text-[#1C1B19] outline-none focus:border-[#B68F5E]"
            />
          </div>

          <select
            value={filters.color}
            onChange={(e) => onFilterChange({ ...filters, color: e.target.value })}
            aria-label="Filter by color"
            className="rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-3 py-2 text-xs text-[#1C1B19] outline-none focus:border-[#B68F5E]"
          >
            <option value="all">All Colors</option>
            {facets.colors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={filters.texture}
            onChange={(e) => onFilterChange({ ...filters, texture: e.target.value })}
            aria-label="Filter by texture"
            className="rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-3 py-2 text-xs text-[#1C1B19] outline-none focus:border-[#B68F5E]"
          >
            <option value="all">All Textures</option>
            {facets.textures.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={filters.finish}
            onChange={(e) => onFilterChange({ ...filters, finish: e.target.value })}
            aria-label="Filter by finish"
            className="rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-3 py-2 text-xs text-[#1C1B19] outline-none focus:border-[#B68F5E]"
          >
            <option value="all">All Finishes</option>
            {facets.finishes.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <select
            value={filters.style}
            onChange={(e) => onFilterChange({ ...filters, style: e.target.value })}
            aria-label="Filter by design style"
            className="rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] px-3 py-2 text-xs text-[#1C1B19] outline-none focus:border-[#B68F5E]"
          >
            <option value="all">All Styles</option>
            {facets.styles.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-[#6E675E]">
          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5" />
            <span>
              Showing <strong className="text-[#1C1B19]">{displayedMaterials.length}</strong>{' '}
              architectural designs
            </span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 font-semibold text-[#B68F5E] hover:text-[#1C1B19]"
            >
              <X className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          )}
        </div>

        {displayedMaterials.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-[#D6CCBD] bg-white p-12 text-center">
            <p className="font-display text-2xl font-semibold text-[#1C1B19]">
              No matching wall designs found
            </p>
            <p className="mt-2 text-sm text-[#68635B]">
              Try clearing one of your active filters or switching material categories.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-5 rounded-full bg-[#1C1B19] px-5 py-2.5 text-xs font-semibold text-white"
            >
              Show All Designs
            </button>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {displayedMaterials.map((mat) => {
              const isSelected = selectedMaterialId === mat.id
              const isFav = favorites.includes(mat.id)
              const swatchUrl = getMaterialPreviewDataUrl(mat)

              return (
                <div
                  key={mat.id}
                  className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition-all ${
                    isSelected
                      ? 'border-[#1C1B19] shadow-lg ring-1 ring-[#1C1B19]'
                      : 'border-[#E5DDD0] hover:border-[#B68F5E] hover:shadow-md'
                  }`}
                >
                  <div className="relative h-48 overflow-hidden bg-[#EAE3D8]">
                    {swatchUrl && (
                      <img
                        src={swatchUrl}
                        alt={mat.name}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(mat.id)}
                      aria-label={`Save ${mat.name} to favorites`}
                      className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#1C1B19] shadow-xs backdrop-blur-xs transition hover:scale-105"
                    >
                      <Heart
                        className={`h-4 w-4 ${isFav ? 'fill-[#B68F5E] text-[#B68F5E]' : ''}`}
                      />
                    </button>
                    <span className="absolute bottom-3 left-3 rounded-full bg-[#1C1B19]/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-xs">
                      {mat.subcategory}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#1C1B19] leading-snug">
                        {mat.name}
                      </h3>
                      <div className="mt-2.5 grid grid-cols-2 gap-y-1.5 text-xs text-[#68635B]">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[#9A9286]">
                            Material
                          </span>
                          <p className="font-medium text-[#1C1B19]">{mat.materialType}</p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[#9A9286]">
                            Finish
                          </span>
                          <p className="font-medium text-[#1C1B19]">{mat.finishType}</p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[#9A9286]">
                            Color
                          </span>
                          <p className="font-medium text-[#1C1B19]">{mat.color}</p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-[#9A9286]">
                            Style
                          </span>
                          <p className="font-medium text-[#1C1B19]">{mat.designStyle}</p>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectDesign(mat)}
                      className={`mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
                        isSelected
                          ? 'bg-[#B68F5E] text-white'
                          : 'bg-[#1C1B19] text-[#FAF8F5] hover:bg-[#34312C]'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Applied to Wall
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-[#C6A77D]" />
                          Select Design
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
