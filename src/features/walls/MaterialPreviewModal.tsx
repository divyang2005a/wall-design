"use client"

import { Check, Sparkles, X } from 'lucide-react'
import { getMaterialPreviewDataUrl } from '@/features/materials/textureEngine'
import type { Material } from '@/types/studio'

interface MaterialPreviewModalProps {
  material: Material | null
  activeWallLabel: string
  onClose: () => void
  onApplyDesign: (material: Material) => void
}

export default function MaterialPreviewModal({
  material,
  activeWallLabel,
  onClose,
  onApplyDesign,
}: MaterialPreviewModalProps) {
  if (!material) return null
  const previewUrl = getMaterialPreviewDataUrl(material)

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121110]/70 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-t-3xl border border-[#DFD7CA] bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-56 w-full bg-[#EAE3D8] sm:h-64">
          {previewUrl && (
            <img
              src={previewUrl}
              alt={material.name}
              className="h-full w-full object-cover"
            />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close material preview"
            className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1C1B19] shadow hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
          <span className="absolute bottom-3 left-3 rounded-full bg-[#1C1B19]/85 px-3 py-1 text-[11px] font-semibold text-white">
            {material.subcategory || material.materialType}
          </span>
        </div>

        <div className="p-5">
          <h3 className="font-display text-2xl font-semibold text-[#1C1B19]">
            {material.name}
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-[#FAF8F5] p-3 text-xs">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#857E73]">Type</span>
              <p className="font-semibold text-[#1C1B19]">{material.materialType}</p>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#857E73]">Finish</span>
              <p className="font-semibold text-[#1C1B19]">{material.finishType}</p>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#857E73]">Color</span>
              <p className="font-semibold text-[#1C1B19]">{material.color}</p>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wider text-[#857E73]">
                Dimensions
              </span>
              <p className="font-semibold text-[#1C1B19]">{material.dimensions}</p>
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              data-testid="apply-design-modal-btn"
              onClick={() => onApplyDesign(material)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1C1B19] px-5 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-[#33302C]"
            >
              <Sparkles className="h-4 w-4 text-[#C6A77D]" />
              Design Lagayein ({activeWallLabel})
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-2xl border border-[#DFD7CA] bg-white px-4 py-2.5 text-sm font-semibold text-[#1C1B19] hover:bg-[#FAF8F5]"
            >
              <Check className="h-4 w-4 text-[#B68F5E]" />
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
