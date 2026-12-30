"use client"

import { Check, CheckCircle2, Eye, Layers, Sparkles } from 'lucide-react'
import { getMaterialPreviewDataUrl } from '@/features/materials/textureEngine'
import type { Material, RoomWall } from '@/types/studio'

interface RoomOverviewProps {
  roomName?: string
  walls: RoomWall[]
  materials: Material[]
  selectedWallIds: string[]
  onToggleSelectWall: (wallId: string) => void
  onSelectActiveWall: (wallId: string) => void
  overviewFilter: 'all' | 'original' | 'designed'
  onOverviewFilterChange: (filter: 'all' | 'original' | 'designed') => void
  previewMap: Record<string, string>
}

export default function RoomOverview({
  roomName,
  walls,
  materials,
  selectedWallIds,
  onToggleSelectWall,
  onSelectActiveWall,
  overviewFilter,
  onOverviewFilterChange,
  previewMap,
}: RoomOverviewProps) {
  return (
    <div className="rounded-3xl border border-[#E5DDD0] bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-3 border-b border-[#EFE8DC] pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#B68F5E]" />
            <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
              {roomName || 'Room'} — Multi-Wall Overview
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[#756E64]">
            Independent wall photographs in this project. Select walls to bulk-apply materials or
            click any wall to edit individually.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] p-1">
          {[
            { id: 'all' as const, label: 'All Walls Overview' },
            { id: 'original' as const, label: 'Original Room Photos' },
            { id: 'designed' as const, label: 'Designed Walls' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onOverviewFilterChange(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                overviewFilter === tab.id
                  ? 'bg-[#1C1B19] text-white'
                  : 'text-[#5D574F] hover:text-[#1C1B19]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {walls.length === 0 ? (
        <div className="py-12 text-center text-xs text-[#756E64]">
          No walls in this room project yet. Upload one or more wall photographs to begin.
        </div>
      ) : (
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {walls.map((w) => {
            const mat = materials.find((m) => m.id === w.design?.materialId) || null
            const renderedUrl = previewMap[w.id] || w.design?.savedPreview || null
            const isChecked = selectedWallIds.includes(w.id)

            const displayImg =
              overviewFilter === 'original'
                ? w.originalImage
                : overviewFilter === 'designed'
                  ? renderedUrl || w.originalImage
                  : renderedUrl || w.originalImage

            const matPreview = mat ? getMaterialPreviewDataUrl(mat) : ''

            return (
              <div
                key={w.id}
                className={`group flex flex-col overflow-hidden rounded-2xl border bg-[#FAF8F5] transition ${
                  isChecked ? 'border-[#1C1B19] ring-2 ring-[#1C1B19]' : 'border-[#E5DDD0]'
                }`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#EAE3D8]">
                  <img
                    src={displayImg}
                    alt={w.wallName}
                    className="h-full w-full object-contain"
                  />

                  <button
                    type="button"
                    onClick={() => onToggleSelectWall(w.id)}
                    aria-label={`Select ${w.wallName} for bulk action`}
                    className={`absolute top-2.5 left-2.5 flex h-6 w-6 items-center justify-center rounded-lg border text-xs font-bold shadow-xs transition ${
                      isChecked
                        ? 'border-[#1C1B19] bg-[#1C1B19] text-white'
                        : 'border-[#DFD7CA] bg-white/90 text-transparent hover:border-[#1C1B19]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>

                  <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#1C1B19]/80 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                    {w.design?.designStatus === 'saved' ? (
                      <>
                        <CheckCircle2 className="h-3 w-3 text-[#C6A77D]" />
                        Saved
                      </>
                    ) : mat ? (
                      <>
                        <Sparkles className="h-3 w-3 text-[#C6A77D]" />
                        Designed
                      </>
                    ) : (
                      'Original'
                    )}
                  </span>

                  {overviewFilter === 'all' && renderedUrl && (
                    <img
                      src={w.originalImage}
                      alt={`${w.wallName} original`}
                      title="Original Wall Photo"
                      className="absolute right-2.5 bottom-2.5 h-12 w-16 rounded-lg border border-white object-cover shadow-md"
                    />
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <h4 className="font-display text-lg font-semibold text-[#1C1B19]">
                      {w.wallName}
                    </h4>
                    <div className="mt-1.5 flex items-center gap-2">
                      {mat ? (
                        <>
                          {matPreview && (
                            <img
                              src={matPreview}
                              alt={mat.name}
                              className="h-6 w-8 rounded border border-[#DFD7CA] object-cover"
                            />
                          )}
                          <span className="truncate text-xs font-medium text-[#4A4640]">
                            {mat.name}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-[#857E73]">No material applied yet</span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[10px] text-[#7D766B]">
                      Grid: {w.design?.gridColumns ?? 8}×{w.design?.gridRows ?? 4} · Grout:{' '}
                      {w.design?.groutGap ?? 3} mm
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectActiveWall(w.id)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1C1B19] py-2 text-xs font-semibold text-white transition hover:bg-[#33302C]"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#C6A77D]" />
                    Edit Wall
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
