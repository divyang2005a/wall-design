"use client"

import { FolderOpen, Layers, Loader2, X } from 'lucide-react'

export interface SavedRoomSummary {
  id: string
  room_name: string
  wall_count: number
  updated_at: string
}

interface SavedProjectsModalProps {
  open: boolean
  loading: boolean
  rooms: SavedRoomSummary[]
  activeRoomId: string | null
  onClose: () => void
  onOpenRoom: (roomId: string) => void
}

export default function SavedProjectsModal({
  open,
  loading,
  rooms,
  activeRoomId,
  onClose,
  onOpenRoom,
}: SavedProjectsModalProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121110]/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#DFD7CA] bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#EFE8DC] px-5 py-4">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-[#B68F5E]" />
            <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
              Saved Room Projects
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved projects"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FAF8F5] text-[#1C1B19] hover:bg-[#F2ECE3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-[#68635B]">
              <Loader2 className="h-4 w-4 animate-spin text-[#B68F5E]" />
              Loading saved projects…
            </div>
          ) : rooms.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#68635B]">
              No saved room projects found yet. Upload a wall photo to start a project.
            </p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {rooms.map((r) => {
                const isCurrent = r.id === activeRoomId
                return (
                  <div
                    key={r.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                      isCurrent
                        ? 'border-[#1C1B19] bg-[#FAF6EF]'
                        : 'border-[#E5DDD0] bg-[#FAF8F5] hover:border-[#B68F5E]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-display text-lg font-semibold text-[#1C1B19]">
                        {r.room_name}
                      </p>
                      <p className="flex items-center gap-2 text-[11px] text-[#68635B]">
                        <span className="inline-flex items-center gap-1">
                          <Layers className="h-3 w-3 text-[#B68F5E]" />
                          {r.wall_count} wall(s)
                        </span>
                        <span>·</span>
                        <span>{new Date(r.updated_at).toLocaleDateString()}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenRoom(r.id)}
                      className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                        isCurrent
                          ? 'bg-[#B68F5E] text-white'
                          : 'bg-[#1C1B19] text-white hover:bg-[#33302C]'
                      }`}
                    >
                      {isCurrent ? 'Active' : 'Open'}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
