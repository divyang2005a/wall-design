"use client"

import { Camera, Layers, ShieldCheck, Sliders, Sparkles, Wand2 } from 'lucide-react'
import { getMaterialPreviewDataUrl } from '@/features/materials/textureEngine'
import type { Material } from '@/types/studio'

const STEPS = [
  {
    icon: Camera,
    step: '01',
    title: 'Upload Your Room Photo',
    desc: 'Drag and drop any JPG, PNG, or WEBP photograph of your room—or start with one of our architectural sample interiors.',
  },
  {
    icon: Sliders,
    step: '02',
    title: 'Detect & Refine Wall Area',
    desc: 'Our wall detector identifies your primary wall plane automatically. Drag the 4 perspective corners anytime for exact alignment.',
  },
  {
    icon: Layers,
    step: '03',
    title: 'Browse & Apply Materials',
    desc: 'Switch effortlessly between wall tiles, fluted wood, Italian marble, wallpaper, Venetian plaster, and 3D acoustic panels.',
  },
  {
    icon: Wand2,
    step: '04',
    title: 'Compare, Vary & Export',
    desc: 'Use the interactive before-and-after slider, test lighting & scale variations, and download or share your final visualization.',
  },
]

const BENEFITS = [
  {
    title: 'Zero Guesswork Before Renovation',
    desc: 'See exact proportions, grout lines, wood fluting rhythm, and stone veining on your real wall before ordering materials.',
  },
  {
    title: 'Preserves Lighting & Furniture',
    desc: 'Doors, windows, sofas, and natural daylight shadows remain intact so the preview feels like a completed interior.',
  },
  {
    title: 'Client-Ready Presentations',
    desc: 'Download high-resolution PNG renders or generate shareable design links for homeowners, architects, and contractors.',
  },
  {
    title: 'Instant Material Switching',
    desc: 'Test 40+ curated surfaces across 6 architectural categories on the same uploaded wall without re-uploading.',
  },
]

interface HowItWorksAndBenefitsProps {
  featuredMaterials: Material[]
  onSelectDesign: (material: Material) => void
}

export default function HowItWorksAndBenefits({
  featuredMaterials,
  onSelectDesign,
}: HowItWorksAndBenefitsProps) {
  return (
    <>
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B68F5E]">
              Architects’ Choice
            </p>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[#1C1B19] sm:text-4xl">
              Featured Signature Surfaces
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#68635B]">
            Click any featured surface below to apply it immediately inside the AI Wall Studio.
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {featuredMaterials.slice(0, 4).map((mat) => {
            const previewUrl = getMaterialPreviewDataUrl(mat)
            return (
              <button
                key={mat.id}
                type="button"
                onClick={() => onSelectDesign(mat)}
                className="group overflow-hidden rounded-2xl border border-[#E5DDD0] bg-white text-left transition hover:border-[#B68F5E] hover:shadow-md"
              >
                <div className="relative h-40 overflow-hidden bg-[#EAE3D8]">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt={mat.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  )}
                  <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold text-[#1C1B19]">
                    {mat.priceTier}
                  </span>
                </div>
                <div className="p-4">
                  <p className="text-[11px] font-medium text-[#B68F5E]">{mat.subcategory}</p>
                  <h3 className="font-display mt-1 text-lg font-semibold text-[#1C1B19]">
                    {mat.name}
                  </h3>
                  <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#1C1B19]">
                    <Sparkles className="h-3 w-3 text-[#B68F5E]" />
                    Try in Studio
                  </p>
                </div>
              </button>
            )
          })}
        </div>
      </section>

      <section id="how-it-works" className="border-t border-[#E6DFD3] bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#B68F5E]">
              Simple 4-Step Workflow
            </p>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[#1C1B19] sm:text-4xl">
              How Atelier Wall Works
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-[#ECE4D8] bg-[#FAF8F5] p-6"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1C1B19] text-[#C6A77D]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="font-display text-2xl font-semibold text-[#C6B9A6]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="font-display mt-5 text-xl font-semibold text-[#1C1B19]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#68635B]">{item.desc}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <section className="border-t border-[#E6DFD3] bg-[#1C1B19] py-16 text-[#FAF8F5]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#3B3833] bg-[#282521] px-3.5 py-1.5 text-xs font-medium text-[#C6A77D]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Built for Homeowners &amp; Design Studios
              </div>
              <h2 className="font-display mt-4 text-3xl font-semibold sm:text-4xl">
                Confidence in Every Material Decision.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#BDB5A8]">
                Eliminate costly renovation surprises by visualizing real textures, scale, and
                room lighting harmony before purchasing a single panel or tile.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              {BENEFITS.map((b) => (
                <div
                  key={b.title}
                  className="rounded-2xl border border-[#33302B] bg-[#25231F] p-5"
                >
                  <h3 className="font-display text-xl font-semibold text-[#FAF8F5]">{b.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#B5ADA0]">{b.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
