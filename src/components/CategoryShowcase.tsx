"use client"

import { motion } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'
import { getMaterialPreviewDataUrl } from '@/features/materials/textureEngine'
import type { Category, Material } from '@/types/studio'

interface CategoryShowcaseProps {
  categories: Category[]
  materials: Material[]
  activeCategory: string
  onSelectCategory: (catId: string) => void
}

export default function CategoryShowcase({
  categories,
  materials,
  activeCategory,
  onSelectCategory,
}: CategoryShowcaseProps) {
  return (
    <section id="categories" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B68F5E]">
            Material Collections
          </p>
          <h2 className="font-display mt-2 text-3xl font-semibold text-[#1C1B19] sm:text-4xl">
            Curated Wall Categories
          </h2>
        </div>
        <p className="max-w-md text-sm text-[#68635B]">
          Select any architectural surface family to filter the design gallery and preview textures
          directly on your room wall.
        </p>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((cat, idx) => {
          const sampleMat = materials.find((m) => m.categoryId === cat.id)
          const previewUrl = sampleMat ? getMaterialPreviewDataUrl(sampleMat) : ''
          const isSelected = activeCategory === cat.id

          return (
            <motion.button
              key={cat.id}
              type="button"
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: idx * 0.05 }}
              onClick={() => onSelectCategory(cat.id)}
              className={`group flex flex-col overflow-hidden rounded-2xl border text-left transition-all ${
                isSelected
                  ? 'border-[#1C1B19] bg-white shadow-lg ring-1 ring-[#1C1B19]'
                  : 'border-[#E5DDD0] bg-white hover:border-[#B68F5E] hover:shadow-md'
              }`}
            >
              <div className="relative h-44 w-full overflow-hidden bg-[#EAE3D8]">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={cat.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#1C1B19]/65 via-[#1C1B19]/10 to-transparent" />
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-xs font-bold text-[#1C1B19]">
                    {cat.code}
                  </span>
                  <span className="rounded-full bg-[#1C1B19]/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                    {cat.designCount || cat.subcategories.length} Designs
                  </span>
                </div>
                <div className="absolute right-3 bottom-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#1C1B19] transition group-hover:bg-[#1C1B19] group-hover:text-white">
                  <ArrowUpRight className="h-4 w-4" />
                </div>
                <div className="absolute bottom-3 left-3 right-12">
                  <h3 className="font-display text-2xl font-semibold text-white">{cat.name}</h3>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <p className="text-xs leading-relaxed text-[#68635B]">{cat.description}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {cat.subcategories.slice(0, 4).map((sub) => (
                    <span
                      key={sub}
                      className="rounded-full bg-[#F4EFE8] px-2.5 py-0.5 text-[11px] font-medium text-[#4A4640]"
                    >
                      {sub}
                    </span>
                  ))}
                  {cat.subcategories.length > 4 && (
                    <span className="rounded-full bg-[#FAF8F5] px-2 py-0.5 text-[11px] text-[#857E73]">
                      +{cat.subcategories.length - 4} more
                    </span>
                  )}
                </div>
              </div>
            </motion.button>
          )
        })}
      </div>
    </section>
  )
}
