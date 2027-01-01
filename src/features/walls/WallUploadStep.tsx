"use client"

import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  ImagePlus,
  Loader2,
  RefreshCw,
  Scan,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import type { RoomWall, WallSlot } from '@/types/studio'

const REQUIRED_SLOTS: WallSlot[] = ['front', 'left', 'right', 'back']

const WALL_UPLOAD_CARDS: {
  slot: WallSlot
  title: string
  subtitle: string
  optional?: boolean
}[] = [
  { slot: 'front', title: '1. Front Wall', subtitle: 'Required main wall' },
  { slot: 'left', title: '2. Left Wall', subtitle: 'Required left wall' },
  { slot: 'right', title: '3. Right Wall', subtitle: 'Required right wall' },
  { slot: 'back', title: '4. Back Wall', subtitle: 'Required back wall' },
  { slot: 'floor', title: 'Optional: Floor', subtitle: 'Optional floor tiles or wood', optional: true },
]

export type SequentialScanStatus =
  | 'empty'
  | 'photo_added'
  | 'waiting'
  | 'scanning'
  | 'scan_complete'
  | 'scan_failed'

export function isWallScanned(rw: RoomWall | null | undefined): boolean {
  if (!rw) return false
  const s = rw.scanStatus
  return (
    (s === 'scan_completed' ||
      s === 'cached_scan_reused' ||
      s === 'scanned' ||
      s === 'cached') &&
    Array.isArray(rw.walls) &&
    rw.walls.some((p) => Array.isArray(p.polygon) && p.polygon.length >= 3)
  )
}

function getCardScanState(
  rw: RoomWall | null,
  slot: WallSlot,
  queueState: Record<string, SequentialScanStatus>
): { status: SequentialScanStatus; label: string } {
  if (!rw) return { status: 'empty', label: 'No Photo' }
  if (slot === 'floor') return { status: 'scan_complete', label: 'Floor Ready' }

  const override = queueState[rw.id]
  if (override === 'scanning') return { status: 'scanning', label: 'Scanning' }
  if (override === 'waiting') return { status: 'waiting', label: 'Waiting' }
  if (override === 'scan_complete') return { status: 'scan_complete', label: 'Scan Complete' }
  if (override === 'scan_failed') return { status: 'scan_failed', label: 'Scan Failed' }

  if (isWallScanned(rw)) {
    return { status: 'scan_complete', label: 'Scan Complete' }
  }
  const s = rw.scanStatus
  if (s === 'scan_failed' || s === 'daily_quota_exhausted' || s === 'temporary_rate_limit') {
    return { status: 'scan_failed', label: 'Scan Failed' }
  }
  if (s === 'scan_in_progress') {
    return { status: 'scanning', label: 'Scanning' }
  }
  return { status: 'photo_added', label: 'Photo Added' }
}

interface WallUploadStepProps {
  roomWalls: RoomWall[]
  previewMap: Record<string, string>
  scanQueueState: Record<string, SequentialScanStatus>
  isScanningAll: boolean
  scanProgressText: string
  onUploadPhoto: (slot: WallSlot, file: File) => void
  onRequestRemovePhoto: (wall: RoomWall, wallTitle: string) => void
  onPreviewWall: (wall: RoomWall, wallTitle: string) => void
  onScanAllWalls: () => void
  onRetryWallScan: (wallId: string) => void
  onProceedToDesign: () => void
}

export default function WallUploadStep({
  roomWalls,
  previewMap,
  scanQueueState,
  isScanningAll,
  scanProgressText,
  onUploadPhoto,
  onRequestRemovePhoto,
  onPreviewWall,
  onScanAllWalls,
  onRetryWallScan,
  onProceedToDesign,
}: WallUploadStepProps) {
  const requiredWalls = REQUIRED_SLOTS.map(
    (slot) => roomWalls.find((w) => w.wallSlot === slot) || null
  ).filter((w): w is RoomWall => w !== null)

  const uploadedRequiredCount = requiredWalls.length
  const allFourUploaded = uploadedRequiredCount === 4

  const scannedRequiredCount = requiredWalls.filter((w) => {
    const { status } = getCardScanState(w, w.wallSlot || 'front', scanQueueState)
    return status === 'scan_complete'
  }).length
  const allFourScanned = allFourUploaded && scannedRequiredCount === 4

  const hasWallsNeedingScan = requiredWalls.some((w) => {
    const { status } = getCardScanState(w, w.wallSlot || 'front', scanQueueState)
    return status !== 'scan_complete'
  })

  return (
    <div
      data-testid="wall-upload-step"
      className="rounded-3xl border border-[#E5DDD0] bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-[#EFE8DC] pb-4 md:flex-row md:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF6EF] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#B68F5E]">
            <ImagePlus className="h-3.5 w-3.5" />
            Step 1 &amp; 2 · Wall Ki Photo Add Karein
          </span>
          <h3 className="font-display mt-2 text-2xl font-semibold text-[#1C1B19] sm:text-3xl">
            Apna Ghar Design Karein
          </h3>
          <p className="mt-1 text-xs text-[#68635B] sm:text-sm">
            Upload all 4 required walls (Front, Left, Right, Back) + optional Floor. Scanning starts
            only when you click <strong>Sabhi Walls Scan Karein</strong>.
          </p>
        </div>

        <div className="flex flex-col items-start gap-1.5 rounded-2xl border border-[#E5DDD0] bg-[#FAF8F5] px-4 py-2.5 md:items-end">
          <span className="text-xs font-bold text-[#1C1B19]" data-testid="walls-added-progress">
            {uploadedRequiredCount} of 4 Walls Added
          </span>
          {allFourUploaded && (
            <span
              data-testid="all-four-walls-badge"
              className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[10px] font-bold text-white"
            >
              Sabhi 4 Walls Add Ho Gayi Hain!
            </span>
          )}
          {allFourUploaded && (
            <span className="text-[11px] font-semibold text-[#5D574F]" data-testid="scan-progress-text">
              {scanProgressText || `${scannedRequiredCount} of 4 Walls Scan Ho Chuki Hain`}
            </span>
          )}
          <div className="h-1.5 w-48 overflow-hidden rounded-full bg-[#E5DDD0]">
            <div
              className="h-full bg-[#B68F5E] transition-all duration-300"
              style={{
                width: `${
                  allFourUploaded
                    ? Math.round((scannedRequiredCount / 4) * 100)
                    : Math.round((uploadedRequiredCount / 4) * 100)
                }%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* 4 Required Wall Cards + Optional Floor */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {WALL_UPLOAD_CARDS.map((card) => {
          const rw = roomWalls.find((w) => w.wallSlot === card.slot) || null
          const { status, label } = getCardScanState(rw, card.slot, scanQueueState)

          return (
            <div
              key={card.slot}
              data-testid={`upload-card-${card.slot}`}
              className={`flex flex-col overflow-hidden rounded-2xl border transition ${
                status === 'scan_complete'
                  ? 'border-emerald-600/40 bg-[#FAFDFB]'
                  : status === 'scan_failed'
                    ? 'border-red-300 bg-red-50/30'
                    : rw
                      ? 'border-[#B68F5E] bg-[#FAF6EF]'
                      : 'border-dashed border-[#D6CCBD] bg-[#FAF8F5]'
              }`}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EAE3D8]">
                {rw ? (
                  <img
                    src={previewMap[rw.id] || rw.originalImage}
                    alt={card.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center p-4 text-center text-[#857E73]">
                    <ImagePlus className="h-8 w-8 text-[#B68F5E]" />
                    <span className="mt-2 text-xs font-semibold text-[#1C1B19]">
                      {card.title}
                    </span>
                    <span className="mt-0.5 text-[11px]">{card.subtitle}</span>
                  </div>
                )}

                <span
                  className={`absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide shadow-xs ${
                    status === 'scan_complete'
                      ? 'bg-emerald-700 text-white'
                      : status === 'scanning'
                        ? 'bg-[#1C1B19] text-white'
                        : status === 'waiting'
                          ? 'bg-amber-600 text-white'
                          : status === 'scan_failed'
                            ? 'bg-red-600 text-white'
                            : status === 'photo_added'
                              ? 'bg-[#B68F5E] text-white'
                              : 'bg-white/90 text-[#5D574F]'
                  }`}
                >
                  {status === 'scanning' && <Loader2 className="h-3 w-3 animate-spin" />}
                  {status === 'waiting' && <Clock className="h-3 w-3" />}
                  {status === 'scan_complete' && <CheckCircle2 className="h-3 w-3" />}
                  {status === 'scan_failed' && <AlertCircle className="h-3 w-3" />}
                  {label}
                </span>

                {rw && (
                  <button
                    type="button"
                    onClick={() => onPreviewWall(rw, card.title)}
                    aria-label={`Preview ${card.title}`}
                    className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-[#1C1B19]/85 px-2.5 py-1 text-[10px] font-semibold text-white shadow backdrop-blur-xs hover:bg-[#1C1B19]"
                  >
                    <Eye className="h-3 w-3 text-[#C6A77D]" />
                    Photo Dekhein
                  </button>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-3">
                <div>
                  <h4 className="text-sm font-bold text-[#1C1B19]">{card.title}</h4>
                  <p className="truncate text-[11px] text-[#68635B]">
                    {rw ? `Status: ${label}` : card.subtitle}
                  </p>
                </div>

                <div className="mt-3 flex flex-col gap-1.5">
                  {rw && (
                    <button
                      type="button"
                      data-testid={`preview-wall-${card.slot}`}
                      onClick={() => onPreviewWall(rw, card.title)}
                      className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#DFD7CA] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1C1B19] transition hover:border-[#B68F5E]"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#B68F5E]" />
                      Photo Dekhein
                    </button>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    <label className="inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-[#1C1B19] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#33302C]">
                      <Upload className="h-3.5 w-3.5 text-[#C6A77D]" />
                      {rw ? 'Photo Badlein' : 'Gallery'}
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        className="hidden"
                        data-testid={`gallery-upload-${card.slot}`}
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) onUploadPhoto(card.slot, f)
                          e.target.value = ''
                        }}
                      />
                    </label>

                    <label
                      title="Take photo with camera"
                      className="inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#DFD7CA] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1C1B19] transition hover:border-[#B68F5E]"
                    >
                      <Camera className="h-3.5 w-3.5 text-[#B68F5E]" />
                      <span className="sm:hidden lg:inline">Camera</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) onUploadPhoto(card.slot, f)
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </div>

                  {rw && (
                    <button
                      type="button"
                      data-testid={`remove-wall-${card.slot}`}
                      disabled={isScanningAll}
                      onClick={() => onRequestRemovePhoto(rw, card.title)}
                      className="inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Photo Hatayein
                    </button>
                  )}

                  {rw && status === 'scan_failed' && (
                    <button
                      type="button"
                      disabled={isScanningAll}
                      onClick={() => onRetryWallScan(rw.id)}
                      className="inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-40"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Retry Failed Wall
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Action Footer: Scan All Walls + Proceed to Design */}
      <div className="mt-6 flex flex-col items-stretch justify-between gap-3 border-t border-[#EFE8DC] pt-4 sm:flex-row sm:items-center">
        <p className="text-xs text-[#68635B]">
          {!allFourUploaded
            ? `Upload all 4 required walls (${4 - uploadedRequiredCount} remaining) before scanning and creating your 3D room.`
            : !allFourScanned
              ? 'All 4 walls uploaded! Click "Sabhi Walls Scan Karein" to scan each wall sequentially.'
              : 'All 4 walls scanned! Proceed to select designs independently for each wall.'}
        </p>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <button
            type="button"
            data-testid="scan-all-walls-btn"
            disabled={!allFourUploaded || isScanningAll || !hasWallsNeedingScan}
            onClick={onScanAllWalls}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#1C1B19] px-6 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-[#33302C] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isScanningAll ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#C6A77D]" />
            ) : (
              <Scan className="h-4 w-4 text-[#C6A77D]" />
            )}
            {isScanningAll
              ? 'Scanning Walls One by One…'
              : !allFourUploaded
                ? `Sabhi Walls Scan Karein (${uploadedRequiredCount}/4)`
                : hasWallsNeedingScan
                  ? 'Sabhi Walls Scan Karein'
                  : 'All 4 Walls Scanned'}
          </button>

          {allFourScanned && (
            <button
              type="button"
              data-testid="proceed-to-design-btn"
              onClick={onProceedToDesign}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#B68F5E] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#9E7A4D]"
            >
              <Sparkles className="h-4 w-4" />
              Design Chunein (4/4 Ready)
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
