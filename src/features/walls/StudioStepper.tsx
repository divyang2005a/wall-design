"use client"

import {
  BookmarkCheck,
  Box,
  Check,
  Download,
  FolderOpen,
  ImagePlus,
  Palette,
  Redo2,
  Scan,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from 'lucide-react'

export type StudioStep = 1 | 2 | 3 | 4 | 5 | 6

export const STUDIO_STEPS: { id: StudioStep; title: string; shortLabel: string }[] = [
  { id: 1, title: 'Add Wall Photos', shortLabel: '1. Photos' },
  { id: 2, title: 'Scan All Walls', shortLabel: '2. Scan' },
  { id: 3, title: 'Select Wall Designs', shortLabel: '3. Design' },
  { id: 4, title: 'Create 3D Room', shortLabel: '4. 3D Room' },
  { id: 5, title: 'Live 3D Editing', shortLabel: '5. Live Edit' },
  { id: 6, title: 'Save & Download', shortLabel: '6. Save' },
]

interface StudioStepperProps {
  currentStep: StudioStep
  onSelectStep: (step: StudioStep) => void
  advancedMode: boolean
  onToggleAdvancedMode: (val: boolean) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onOpenSavedProjects: () => void
  autoSaveStatus: string
  has3DRoom: boolean
  canAccessDesign: boolean
  canAccess3D: boolean
}

const STEP_ICONS = {
  1: ImagePlus,
  2: Scan,
  3: Palette,
  4: Box,
  5: SlidersHorizontal,
  6: Download,
}

export default function StudioStepper({
  currentStep,
  onSelectStep,
  advancedMode,
  onToggleAdvancedMode,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenSavedProjects,
  autoSaveStatus,
  has3DRoom,
  canAccessDesign,
  canAccess3D,
}: StudioStepperProps) {
  return (
    <div className="rounded-2xl border border-[#E5DDD0] bg-white p-3 shadow-xs sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#EFE8DC] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E5DDD0] bg-[#FAF8F5] p-1">
            <button
              type="button"
              data-testid="mode-easy-btn"
              onClick={() => onToggleAdvancedMode(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                !advancedMode
                  ? 'bg-[#1C1B19] text-white shadow-xs'
                  : 'text-[#5D574F] hover:text-[#1C1B19]'
              }`}
            >
              Easy Mode
            </button>
            <button
              type="button"
              data-testid="mode-advanced-btn"
              onClick={() => onToggleAdvancedMode(true)}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                advancedMode
                  ? 'bg-[#1C1B19] text-white shadow-xs'
                  : 'text-[#5D574F] hover:text-[#1C1B19]'
              }`}
            >
              <SlidersHorizontal className="h-3 w-3 text-[#C6A77D]" />
              Advanced Mode
            </button>
          </div>

          {autoSaveStatus && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF6EF] px-2.5 py-1 text-[11px] font-medium text-[#68635B]">
              <BookmarkCheck className="h-3 w-3 text-[#B68F5E]" />
              {autoSaveStatus}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo last design change"
            aria-label="Undo"
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#DFD7CA] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-semibold text-[#1C1B19] transition hover:border-[#B68F5E] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Undo</span>
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo design change"
            aria-label="Redo"
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#DFD7CA] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-semibold text-[#1C1B19] transition hover:border-[#B68F5E] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Redo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Redo</span>
          </button>
          <button
            type="button"
            onClick={onOpenSavedProjects}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#DFD7CA] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1B19] transition hover:border-[#B68F5E]"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#B68F5E]" />
            Saved Projects
          </button>
        </div>
      </div>

      {/* 6-Step Progress Indicator */}
      <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 sm:grid sm:grid-cols-6 sm:overflow-visible sm:pb-0">
        {STUDIO_STEPS.map((st) => {
          const Icon = STEP_ICONS[st.id]
          const isCurrent = currentStep === st.id
          const isCompleted = currentStep > st.id || (st.id === 4 && has3DRoom)
          const isDisabled =
            (st.id >= 3 && !canAccessDesign) || (st.id >= 5 && !canAccess3D)
          return (
            <button
              key={st.id}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectStep(st.id)}
              className={`flex min-w-[118px] shrink-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition sm:min-w-0 disabled:cursor-not-allowed disabled:opacity-45 ${
                isCurrent
                  ? 'border-[#1C1B19] bg-[#1C1B19] text-white shadow-sm'
                  : isCompleted
                    ? 'border-[#B68F5E]/50 bg-[#FAF6EF] text-[#1C1B19] hover:border-[#B68F5E]'
                    : 'border-[#E5DDD0] bg-[#FAF8F5] text-[#68635B] hover:border-[#B68F5E]'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  isCurrent
                    ? 'bg-[#C6A77D] text-[#1C1B19]'
                    : isCompleted
                      ? 'bg-[#B68F5E] text-white'
                      : 'bg-white text-[#68635B]'
                }`}
              >
                {isCompleted && !isCurrent ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold leading-tight">{st.shortLabel}</p>
                <p
                  className={`hidden truncate text-[10px] lg:block ${
                    isCurrent ? 'text-[#DCD5CA]' : 'text-[#857E73]'
                  }`}
                >
                  {st.title}
                </p>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
