"use client"

import { useState } from 'react'
import { Grid3X3, RotateCcw, SlidersHorizontal, X, ZoomIn, ZoomOut } from 'lucide-react'
import { computePerspectiveGridLines, orderQuadCorners } from '@/features/materials/textureEngine'
import type { ExclusionObject, TilePattern, WallPolygon } from '@/types/studio'

interface WallPreviewModalProps {
  open: boolean
  wallTitle: string
  originalImage: string
  designedImage: string | null
  materialName?: string | null
  wallPolygons?: WallPolygon[]
  exclusions?: ExclusionObject[]
  showGrid?: boolean
  gridCols?: number
  gridRows?: number
  groutColor?: string
  groutMm?: number
  tilePattern?: TilePattern | string
  onToggleGrid?: () => void
  onClose: () => void
}

export default function WallPreviewModal({
  open,
  wallTitle,
  originalImage,
  designedImage,
  materialName,
  wallPolygons = [],
  exclusions = [],
  showGrid = false,
  gridCols = 8,
  gridRows = 4,
  groutColor = 'rgba(255,255,255,0.75)',
  groutMm = 3,
  tilePattern = 'straight',
  onToggleGrid,
  onClose,
}: WallPreviewModalProps) {
  const [zoom, setZoom] = useState(1)
  const [mode, setMode] = useState<'original' | 'designed' | 'compare'>(
    designedImage ? 'compare' : 'original'
  )
  const [sliderPos, setSliderPos] = useState(50)

  if (!open || !originalImage) return null

  const activeMode = designedImage ? mode : 'original'

  return (
    <div
      data-testid="wall-preview-modal"
      className="fixed inset-0 z-50 flex flex-col bg-[#121110]/95 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <h3 className="truncate font-display text-xl font-semibold sm:text-2xl">
            {wallTitle}
            {materialName && activeMode !== 'original' ? ` · ${materialName}` : ''}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {designedImage && (
            <div className="inline-flex rounded-xl border border-white/15 bg-white/10 p-1">
              <button
                type="button"
                onClick={() => setMode('original')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  activeMode === 'original' ? 'bg-white text-[#1C1B19]' : 'text-white/80'
                }`}
              >
                Original Photo
              </button>
              <button
                type="button"
                onClick={() => setMode('compare')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  activeMode === 'compare' ? 'bg-white text-[#1C1B19]' : 'text-white/80'
                }`}
              >
                Before / After
              </button>
              <button
                type="button"
                onClick={() => setMode('designed')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  activeMode === 'designed' ? 'bg-white text-[#1C1B19]' : 'text-white/80'
                }`}
              >
                Design Preview
              </button>
            </div>
          )}

          {onToggleGrid && (
            <button
              type="button"
              data-testid="modal-grid-toggle-btn"
              onClick={onToggleGrid}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                showGrid
                  ? 'border-[#C6A77D] bg-[#C6A77D] text-[#1C1B19]'
                  : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              {showGrid ? 'Hide Grid' : 'Show Grid'}
            </button>
          )}
          <button
            type="button"
            data-testid="preview-zoom-out"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.2).toFixed(2))))}
            aria-label="Zoom out"
            className="rounded-lg border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span
            data-testid="preview-zoom-value"
            className="min-w-[42px] text-center text-xs font-semibold"
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            data-testid="preview-zoom-in"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
            aria-label="Zoom in"
            className="rounded-lg border border-white/20 bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            data-testid="preview-fit-btn"
            onClick={() => setZoom(1)}
            className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            Fit to Screen
          </button>
          <button
            type="button"
            data-testid="preview-reset-btn"
            onClick={() => {
              setZoom(1)
              setSliderPos(50)
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Zoom
          </button>
          <button
            type="button"
            data-testid="preview-close-btn"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        className="relative mx-auto mt-3 flex flex-1 w-full max-w-6xl items-center justify-center overflow-auto rounded-2xl border border-white/15 bg-black p-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
          className="relative inline-block max-h-full max-w-full transition-transform duration-150"
        >
          <img
            src={activeMode === 'original' || !designedImage ? originalImage : designedImage}
            alt={wallTitle}
            className="block max-h-[76vh] w-auto max-w-full object-contain"
            draggable={false}
          />

          {activeMode === 'compare' && designedImage && (
            <>
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
              >
                <img
                  src={originalImage}
                  alt={`${wallTitle} original`}
                  className="h-full w-full object-contain"
                  draggable={false}
                />
              </div>
              <div
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-white"
                style={{ left: `${sliderPos}%` }}
              >
                <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#1C1B19] shadow-xl">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPos}
                onChange={(e) => setSliderPos(Number(e.target.value))}
                aria-label="Wall preview before and after slider"
                className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
              />
            </>
          )}
          {showGrid && wallPolygons.some((w) => w.selected && w.polygon?.length >= 3) && (
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-20 h-full w-full"
            >
              <defs>
                <mask id="modal-wall-grid-mask">
                  <rect x="0" y="0" width="100" height="100" fill="black" />
                  {wallPolygons.map((w) =>
                    w.selected && w.polygon?.length >= 3 ? (
                      <polygon
                        key={`m-mask-${w.id}`}
                        points={w.polygon.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                        fill="white"
                      />
                    ) : null
                  )}
                  {exclusions.map((ex) =>
                    ex.polygon && ex.polygon.length >= 3 ? (
                      <polygon
                        key={`m-ex-${ex.id}`}
                        points={ex.polygon.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                        fill="black"
                      />
                    ) : null
                  )}
                </mask>
              </defs>
              <g mask="url(#modal-wall-grid-mask)">
                {wallPolygons.map((w) => {
                  if (!w.selected || !w.polygon || w.polygon.length < 3) return null
                  const quad = orderQuadCorners(w.polygon)
                  const lines = computePerspectiveGridLines({
                    quad,
                    cols: gridCols,
                    rows: gridRows,
                    pattern: tilePattern,
                  })
                  return (
                    <g key={`m-grid-${w.id}`}>
                      {[...lines.vertical, ...lines.horizontal].map((ln, idx) => (
                        <line
                          key={idx}
                          x1={ln.start.x * 100}
                          y1={ln.start.y * 100}
                          x2={ln.end.x * 100}
                          y2={ln.end.y * 100}
                          stroke={groutColor || 'rgba(255,255,255,0.75)'}
                          strokeWidth={Math.max(0.18, groutMm * 0.08)}
                        />
                      ))}
                    </g>
                  )
                })}
              </g>
            </svg>
          )}
        </div>
      </div>
    </div>
  )
}
