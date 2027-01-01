"use client"

import { AlertTriangle, Trash2, X } from 'lucide-react'

interface RemovePhotoConfirmModalProps {
  open: boolean
  wallTitle: string
  onCancel: () => void
  onConfirm: () => void
}

export default function RemovePhotoConfirmModal({
  open,
  wallTitle,
  onCancel,
  onConfirm,
}: RemovePhotoConfirmModalProps) {
  if (!open) return null

  return (
    <div
      data-testid="remove-photo-confirm-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#121110]/70 p-4 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[#DFD7CA] bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-[#1C1B19]">
                Remove {wallTitle} Photo
              </h3>
              <p className="text-xs text-[#68635B]">Only this wall will be cleared.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation"
            className="rounded-full p-1.5 text-[#68635B] hover:bg-[#FAF8F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-sm font-medium text-[#1C1B19]">
          Are you sure you want to remove this wall photo?
        </p>
        <p className="mt-1 text-xs text-[#68635B]">
          This clears only {wallTitle}&apos;s photo and scan mask. Other walls and their scan
          results remain unchanged.
        </p>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            data-testid="cancel-remove-photo-btn"
            onClick={onCancel}
            className="min-h-[40px] rounded-xl border border-[#DFD7CA] bg-white px-4 py-2 text-xs font-semibold text-[#1C1B19] hover:bg-[#FAF8F5]"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-remove-photo-btn"
            onClick={onConfirm}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove Photo
          </button>
        </div>
      </div>
    </div>
  )
}
