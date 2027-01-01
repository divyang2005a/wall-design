"use client"

import { motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, Sparkles, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getSampleRooms } from '@/features/room-3d/sampleRooms'
import { renderPerspectiveWallVisualization } from '@/features/materials/textureEngine'
import type { Material } from '@/types/studio'

interface HeroProps {
  featuredMaterial: Material | null | undefined
  onStartDesigning: () => void
  onExploreMaterials: () => void
}

export default function Hero({
  featuredMaterial,
  onStartDesigning,
  onExploreMaterials,
}: HeroProps) {
  const [heroPreview, setHeroPreview] = useState<string | null>(null)
  const [originalRoom, setOriginalRoom] = useState<string | null>(null)
  const [split, setSplit] = useState(52)

  useEffect(() => {
    const room = getSampleRooms()[0]
    if (!room?.dataUrl) return
    setOriginalRoom(room.dataUrl)
    if (!featuredMaterial) return

    const img = new Image()
    img.onload = () => {
      const out = renderPerspectiveWallVisualization({
        sourceImage: img,
        wallQuad: room.wallQuad,
        exclusionRects: room.exclusionRects,
        material: featuredMaterial,
        variation: { scale: 1, warmth: 6, contrast: 1, opacity: 0.92 },
      })
      setHeroPreview(out.toDataURL('image/jpeg', 0.9))
    }
    img.src = room.dataUrl
  }, [featuredMaterial])

  return (
    <section
      id="top"
      className="relative overflow-hidden border-b border-[#E7E0D4] bg-gradient-to-b from-[#FAF8F5] via-[#F5EFE6] to-[#FAF8F5]"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:gap-12 sm:px-6 sm:py-14 lg:grid-cols-12 lg:px-8 lg:py-20">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="lg:col-span-6"
        >
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#D8CBB8] bg-white/80 px-3.5 py-1.5 text-xs font-medium text-[#5E574E] shadow-xs">
            <Sparkles className="h-3.5 w-3.5 text-[#B68F5E]" />
            AI-Powered Interior Wall Visualization Studio
          </div>

          <h1 className="font-display text-4xl font-semibold tracking-tight text-[#1C1B19] sm:text-5xl lg:text-6xl leading-[1.06]">
            Transform Your Walls Before You Build.
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#5D574F] sm:text-lg">
            Upload your wall. Explore designs. Visualize your dream space.
          </p>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#766F66]">
            Preview architectural wall tiles, fluted timber, bookmatched Italian marble, Venetian
            plaster, and 3D acoustic panels directly on your actual room photograph—preserving
            furniture, windows, and natural lighting.
          </p>

          <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
            <button
              type="button"
              onClick={onStartDesigning}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1C1B19] px-7 py-3.5 text-sm font-semibold text-[#FAF8F5] shadow-md transition hover:bg-[#322F2B] sm:w-auto"
            >
              Start Designing
              <ArrowRight className="h-4 w-4 text-[#C6A77D]" />
            </button>

            <button
              type="button"
              onClick={onExploreMaterials}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[#CFC5B6] bg-white px-7 py-3.5 text-sm font-semibold text-[#1C1B19] transition hover:border-[#1C1B19] hover:bg-[#F5EFE6] sm:w-auto"
            >
              Explore Materials
            </button>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-2.5 border-t border-[#E4DCD0] pt-5 text-xs text-[#615A51] sm:mt-8 sm:grid-cols-3 sm:gap-4 sm:pt-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B68F5E]" />
              <span>6 Material Categories</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B68F5E]" />
              <span>Perspective Wall Mapping</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#B68F5E]" />
              <span>Instant Before &amp; After</span>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.1 }}
          className="lg:col-span-6"
        >
          <div className="relative rounded-3xl border border-[#DFD7CA] bg-white p-3 shadow-xl">
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#EAE3D8]">
              {heroPreview && (
                <img
                  src={heroPreview}
                  alt="AI Redesigned Wall Preview"
                  className="h-full w-full object-cover"
                />
              )}
              {originalRoom && (
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
                >
                  <img
                    src={originalRoom}
                    alt="Original Wall"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}

              <div
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow"
                style={{ left: `${split}%` }}
              >
                <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[#DFD7CA] bg-white text-[#1C1B19] shadow-lg">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
              </div>

              <input
                type="range"
                min={10}
                max={90}
                value={split}
                onChange={(e) => setSplit(Number(e.target.value))}
                aria-label="Hero before and after comparison slider"
                className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
              />

              <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-[#1C1B19]/80 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                Original Wall
              </span>
              <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#1C1B19] shadow-xs backdrop-blur-xs">
                {featuredMaterial ? featuredMaterial.name : 'Fluted Oak'}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between px-2 py-1 text-xs text-[#6B645B]">
              <span>Drag slider to preview wall transformation</span>
              <span className="font-medium text-[#1C1B19]">Live Studio Preview</span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
