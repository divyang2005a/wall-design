"use client"

import { useState } from 'react'
import { Heart, Layers, Menu, Sparkles, X } from 'lucide-react'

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleNavClick = (fn?: () => void) => {
    setMobileMenuOpen(false)
    fn?.()
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5DDD0] bg-[#FAF8F5]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-3.5 lg:px-8">
        <a href="#top" className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1C1B19] text-[#FAF8F5] shadow-sm sm:h-10 sm:w-10">
            <Layers className="h-4 w-4 text-[#C6A77D] sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <span className="font-display block truncate text-lg font-semibold leading-none tracking-tight text-[#1C1B19] sm:text-xl">
              ATELIER WALL
            </span>
            <span className="block truncate text-[9px] font-medium uppercase tracking-[0.18em] text-[#7A7368] sm:text-[10px] sm:tracking-[0.22em]">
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

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={onShowFavorites}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DFD7CA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C1B19] transition hover:border-[#B68F5E] sm:px-3.5 sm:py-2"
            title="View saved favorite designs"
          >
            <Heart
              className={`h-3.5 w-3.5 ${favoriteCount > 0 ? 'fill-[#B68F5E] text-[#B68F5E]' : ''}`}
            />
            <span className="hidden sm:inline">Saved</span>
            <span className="rounded-full bg-[#F2ECE3] px-1.5 py-0.5 text-[11px]">
              {favoriteCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onExploreMaterials}
            className="hidden rounded-full border border-[#1C1B19]/20 px-4 py-2 text-xs font-semibold text-[#1C1B19] transition hover:bg-[#F2ECE3] lg:inline-flex"
          >
            Explore Materials
          </button>

          <button
            type="button"
            onClick={onStartDesigning}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#1C1B19] px-3 py-1.5 text-xs font-semibold text-[#FAF8F5] shadow-sm transition hover:bg-[#33302C] sm:px-4 sm:py-2"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C6A77D]" />
            <span className="hidden min-[380px]:inline">Start Designing</span>
            <span className="min-[380px]:hidden">Studio</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#DFD7CA] bg-white text-[#1C1B19] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-[#E5DDD0] bg-[#FAF8F5] px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1 text-sm font-medium text-[#4A4640]">
            <a
              href="#categories"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3 py-2.5 transition hover:bg-[#F2ECE3] hover:text-[#1C1B19]"
            >
              Categories
            </a>
            <a
              href="#materials"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3 py-2.5 transition hover:bg-[#F2ECE3] hover:text-[#1C1B19]"
            >
              Design Gallery
            </a>
            <a
              href="#studio"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3 py-2.5 transition hover:bg-[#F2ECE3] hover:text-[#1C1B19]"
            >
              AI Studio
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-xl px-3 py-2.5 transition hover:bg-[#F2ECE3] hover:text-[#1C1B19]"
            >
              How It Works
            </a>
            <button
              type="button"
              onClick={() => handleNavClick(onExploreMaterials)}
              className="mt-1 rounded-xl border border-[#DFD7CA] bg-white px-3 py-2.5 text-left text-xs font-semibold text-[#1C1B19]"
            >
              Explore All Materials
            </button>
          </nav>
        </div>
      )}
    </header>
  )
}
