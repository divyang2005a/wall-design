"use client"

import { Heart, Layers, Sparkles } from 'lucide-react'

interface NavbarProps {
  favoriteCount: number
  onStartDesigning: () => void
  onExploreMaterials: () => void
  onShowFavorites: () => void
}

export default function Navbar({
  favoriteCount,
  onStartDesigning,
  onExploreMaterials,
  onShowFavorites,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#E5DDD0] bg-[#FAF8F5]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <a href="#top" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1C1B19] text-[#FAF8F5] shadow-sm">
            <Layers className="h-5 w-5 text-[#C6A77D]" />
          </div>
          <div>
            <span className="font-display block text-xl font-semibold tracking-tight text-[#1C1B19] leading-none">
              ATELIER WALL
            </span>
            <span className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#7A7368]">
              AI Visualization Studio
            </span>
          </div>
        </a>

        <nav className="hidden items-center gap-7 text-sm font-medium text-[#4A4640] md:flex">
          <a href="#categories" className="transition hover:text-[#1C1B19]">
            Categories
          </a>
          <a href="#materials" className="transition hover:text-[#1C1B19]">
            Design Gallery
          </a>
          <a href="#studio" className="transition hover:text-[#1C1B19]">
            AI Studio
          </a>
          <a href="#how-it-works" className="transition hover:text-[#1C1B19]">
            How It Works
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onShowFavorites}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD7CA] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C1B19] transition hover:border-[#B68F5E]"
            title="View saved favorite designs"
          >
            <Heart className={`h-3.5 w-3.5 ${favoriteCount > 0 ? 'fill-[#B68F5E] text-[#B68F5E]' : ''}`} />
            <span className="hidden sm:inline">Saved</span>
            <span className="rounded-full bg-[#F2ECE3] px-1.5 py-0.5 text-[11px]">
              {favoriteCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onExploreMaterials}
            className="hidden rounded-full border border-[#1C1B19]/20 px-4 py-2 text-xs font-semibold text-[#1C1B19] transition hover:bg-[#F2ECE3] sm:inline-flex"
          >
            Explore Materials
          </button>

          <button
            type="button"
            onClick={onStartDesigning}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#1C1B19] px-4 py-2 text-xs font-semibold text-[#FAF8F5] shadow-sm transition hover:bg-[#33302C]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C6A77D]" />
            Start Designing
          </button>
        </div>
      </div>
    </header>
  )
}
