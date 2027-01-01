import type {
  ExclusionObject,
  ExclusionRect,
  Material,
  PatternConfig,
  Point2D,
  TilePattern,
  VariationPreset,
} from '@/types/studio'

const swatchCache = new Map<string, string>()
const customImageCache = new Map<string, HTMLImageElement>()

export function loadImageElement(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === 'undefined') return Promise.resolve(null)
  if (customImageCache.has(src)) {
    return Promise.resolve(customImageCache.get(src) || null)
  }
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      if (customImageCache.size > 30) {
        const oldest = customImageCache.keys().next().value
        if (oldest) customImageCache.delete(oldest)
      }
      customImageCache.set(src, img)
      resolve(img)
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hashString(str = 'atelier'): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function drawMarbleVeins(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  veinColor: string,
  veinColor2: string | undefined,
  rand: () => number,
  count = 7
) {
  for (let v = 0; v < count; v++) {
    ctx.save()
    ctx.beginPath()
    let x = rand() * w
    let y = (v / count) * h
    ctx.moveTo(x, y)
    const steps = 12
    for (let s = 1; s <= steps; s++) {
      x += (rand() - 0.35) * (w / 5)
      y += (rand() - 0.45) * (h / 4)
      ctx.lineTo(x, y)
    }
    ctx.strokeStyle = v % 2 === 0 ? veinColor : veinColor2 || veinColor
    ctx.globalAlpha = v % 2 === 0 ? 0.42 : 0.24
    ctx.lineWidth = 0.8 + rand() * 2.2
    ctx.stroke()
    ctx.restore()
  }
}

export function renderMaterialCanvas(
  patternConfig: PatternConfig = {},
  width = 512,
  height = 512,
  scale = 1
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const rand = mulberry32(hashString(JSON.stringify(patternConfig)))

  const {
    kind = 'texture-plaster',
    base = '#E6DDD0',
    secondary = '#D0C3B1',
    accent = '#C6A77D',
    highlight = '#F2ECE3',
    light = '#F7F4EE',
    shadow = '#5C544B',
    grout = '#DCD5CA',
    vein = '#9B9891',
    vein2 = '#C7C1B8',
    grain = '#8C6E4B',
    gap = '#232220',
    mortar = '#8E806D',
    speck1 = '#9C8769',
    speck2 = '#E7DAC4',
    cols = 6,
    rows = 5,
    ribs = 22,
    slats = 18,
    gloss = 0.15,
  } = patternConfig

  const scaledCols = Math.max(2, Math.round(Number(cols) / scale))
  const scaledRows = Math.max(2, Math.round(Number(rows) / scale))

  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  if (kind === 'tile-marble' || kind === 'tile-grid' || kind === 'tile-stone') {
    const cw = width / scaledCols
    const ch = height / scaledRows
    for (let r = 0; r < scaledRows; r++) {
      for (let c = 0; c < scaledCols; c++) {
        const x = c * cw
        const y = r * ch
        ctx.fillStyle = (r + c) % 2 === 0 ? base : secondary
        ctx.globalAlpha = 0.92
        ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4)
        if (kind === 'tile-marble') {
          ctx.save()
          ctx.beginPath()
          ctx.rect(x + 2, y + 2, cw - 4, ch - 4)
          ctx.clip()
          drawMarbleVeins(ctx, width, height, vein, secondary, rand, 3)
          ctx.restore()
        }
        if (Number(gloss) > 0.2) {
          const grad = ctx.createLinearGradient(x, y, x + cw, y + ch)
          grad.addColorStop(0, 'rgba(255,255,255,0.22)')
          grad.addColorStop(0.5, 'rgba(255,255,255,0)')
          grad.addColorStop(1, 'rgba(0,0,0,0.08)')
          ctx.fillStyle = grad
          ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4)
        }
      }
    }
    ctx.strokeStyle = grout
    ctx.lineWidth = 3
    for (let c = 0; c <= scaledCols; c++) {
      ctx.beginPath()
      ctx.moveTo(c * cw, 0)
      ctx.lineTo(c * cw, height)
      ctx.stroke()
    }
    for (let r = 0; r <= scaledRows; r++) {
      ctx.beginPath()
      ctx.moveTo(0, r * ch)
      ctx.lineTo(width, r * ch)
      ctx.stroke()
    }
  } else if (kind === 'tile-subway') {
    const cw = width / scaledCols
    const ch = height / scaledRows
    ctx.fillStyle = grout
    ctx.fillRect(0, 0, width, height)
    for (let r = 0; r < scaledRows; r++) {
      const offset = r % 2 === 0 ? 0 : -cw / 2
      for (let c = -1; c <= scaledCols + 1; c++) {
        const x = c * cw + offset
        const y = r * ch
        const g = ctx.createLinearGradient(x, y, x, y + ch)
        g.addColorStop(0, base)
        g.addColorStop(0.85, secondary)
        g.addColorStop(1, 'rgba(0,0,0,0.16)')
        ctx.fillStyle = g
        ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4)
        if (Number(gloss) > 0.25) {
          ctx.fillStyle = 'rgba(255,255,255,0.16)'
          ctx.fillRect(x + 5, y + 4, cw - 10, 4)
        }
      }
    }
  } else if (kind === 'tile-3d-wave') {
    const cw = width / scaledCols
    const ch = height / scaledRows
    for (let r = 0; r < scaledRows; r++) {
      for (let c = 0; c < scaledCols; c++) {
        const x = c * cw
        const y = r * ch
        const g = ctx.createLinearGradient(x, y, x + cw, y + ch)
        g.addColorStop(0, base)
        g.addColorStop(0.5, secondary)
        g.addColorStop(1, base)
        ctx.fillStyle = g
        ctx.fillRect(x, y, cw, ch)
        ctx.beginPath()
        ctx.moveTo(x, y + ch * 0.5)
        ctx.bezierCurveTo(x + cw * 0.35, y, x + cw * 0.65, y + ch, x + cw, y + ch * 0.5)
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'
        ctx.lineWidth = 3
        ctx.stroke()
      }
    }
  } else if (kind === 'tile-geometric') {
    const cw = width / scaledCols
    const ch = height / scaledRows
    for (let r = 0; r < scaledRows; r++) {
      for (let c = 0; c < scaledCols; c++) {
        const x = c * cw
        const y = r * ch
        ctx.fillStyle = (r + c) % 2 === 0 ? base : secondary
        ctx.fillRect(x, y, cw, ch)
        ctx.strokeStyle = accent
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.moveTo(x + cw / 2, y + 4)
        ctx.lineTo(x + cw - 4, y + ch / 2)
        ctx.lineTo(x + cw / 2, y + ch - 4)
        ctx.lineTo(x + 4, y + ch / 2)
        ctx.closePath()
        ctx.stroke()
      }
    }
  } else if (kind === 'wood-fluted' || kind === 'wood-slats') {
    const count = Math.max(8, Math.round(Number(kind === 'wood-fluted' ? ribs : slats) / scale))
    const rw = width / count
    for (let i = 0; i < count; i++) {
      const x = i * rw
      if (kind === 'wood-slats') {
        ctx.fillStyle = gap
        ctx.fillRect(x, 0, rw * 0.24, height)
        const g = ctx.createLinearGradient(x + rw * 0.24, 0, x + rw, 0)
        g.addColorStop(0, highlight)
        g.addColorStop(0.55, base)
        g.addColorStop(1, gap)
        ctx.fillStyle = g
        ctx.fillRect(x + rw * 0.24, 0, rw * 0.76, height)
      } else {
        const g = ctx.createLinearGradient(x, 0, x + rw, 0)
        g.addColorStop(0, shadow)
        g.addColorStop(0.28, highlight)
        g.addColorStop(0.65, base)
        g.addColorStop(1, shadow)
        ctx.fillStyle = g
        ctx.fillRect(x, 0, rw, height)
      }
    }
  } else if (kind === 'wood-plank' || kind === 'wood-geometric') {
    const cw = width / scaledCols
    for (let c = 0; c < scaledCols; c++) {
      const x = c * cw
      ctx.fillStyle = c % 2 === 0 ? base : secondary
      ctx.fillRect(x, 0, cw, height)
      ctx.strokeStyle = grain
      ctx.globalAlpha = 0.28
      for (let g = 0; g < 10; g++) {
        const gx = x + rand() * cw
        ctx.beginPath()
        ctx.moveTo(gx, 0)
        ctx.bezierCurveTo(
          gx + (rand() - 0.5) * 14,
          height * 0.33,
          gx + (rand() - 0.5) * 14,
          height * 0.66,
          gx,
          height
        )
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }
    if (kind === 'wood-geometric') {
      const ch = height / scaledRows
      ctx.strokeStyle = highlight
      ctx.globalAlpha = 0.35
      ctx.lineWidth = 2
      for (let r = 0; r <= scaledRows; r++) {
        for (let c = 0; c < scaledCols; c++) {
          ctx.beginPath()
          ctx.moveTo(c * cw, r * ch)
          ctx.lineTo((c + 0.5) * cw, (r + 0.5) * ch)
          ctx.lineTo((c + 1) * cw, r * ch)
          ctx.stroke()
        }
      }
      ctx.globalAlpha = 1
    }
  } else if (kind === 'marble-slab') {
    const g = ctx.createLinearGradient(0, 0, width, height)
    g.addColorStop(0, base)
    g.addColorStop(0.5, secondary)
    g.addColorStop(1, base)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
    drawMarbleVeins(ctx, width, height, vein, vein2, rand, 12)
  } else if (kind === 'stone-travertine') {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    for (let y = 0; y < height; y += 6) {
      ctx.fillStyle = rand() > 0.5 ? secondary : vein
      ctx.globalAlpha = 0.14 + rand() * 0.2
      ctx.fillRect(0, y, width, 2 + rand() * 4)
    }
    ctx.globalAlpha = 1
  } else if (kind === 'stone-speckle') {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = i % 3 === 0 ? speck1 : i % 3 === 1 ? speck2 : secondary
      ctx.globalAlpha = 0.35
      ctx.fillRect(rand() * width, rand() * height, 1.5 + rand() * 2.5, 1.5 + rand() * 2.5)
    }
    ctx.globalAlpha = 1
  } else if (kind === 'stone-blocks') {
    const cw = width / scaledCols
    const ch = height / scaledRows
    ctx.fillStyle = mortar
    ctx.fillRect(0, 0, width, height)
    for (let r = 0; r < scaledRows; r++) {
      const off = r % 2 === 0 ? 0 : -cw * 0.45
      for (let c = -1; c <= scaledCols + 1; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? base : secondary
        ctx.fillRect(c * cw + off + 2, r * ch + 2, cw - 4, ch - 4)
      }
    }
  } else if (kind === 'wallpaper-floral' || kind === 'wallpaper-nature') {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    for (let i = 0; i < 28; i++) {
      const cx = rand() * width
      const cy = rand() * height
      const rad = (24 + rand() * 38) * scale
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(rand() * Math.PI)
      ctx.fillStyle = i % 3 === 0 ? secondary : accent
      ctx.globalAlpha = 0.25
      ctx.beginPath()
      ctx.ellipse(0, 0, rad, rad * 0.42, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  } else if (kind === 'wallpaper-geo' || kind === 'wallpaper-3d') {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    const step = 64 * scale
    ctx.strokeStyle = secondary
    ctx.lineWidth = 2
    for (let y = 0; y < height + step; y += step) {
      for (let x = 0; x < width + step; x += step) {
        ctx.beginPath()
        ctx.arc(x, y, step * 0.48, 0, Math.PI)
        ctx.stroke()
      }
    }
  } else if (kind === 'wallpaper-abstract') {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 === 0 ? secondary : accent
      ctx.globalAlpha = 0.16 + rand() * 0.18
      ctx.beginPath()
      ctx.arc(rand() * width, rand() * height, 60 + rand() * 110, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  } else if (kind === 'wallpaper-silk' || kind === 'texture-metallic') {
    const g = ctx.createLinearGradient(0, 0, width, height)
    g.addColorStop(0, base)
    g.addColorStop(0.5, accent)
    g.addColorStop(1, secondary)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, width, height)
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'
    for (let y = 0; y < height; y += 3) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }
  } else if (kind === 'panel-3d-facet') {
    const cw = width / scaledCols
    const ch = height / scaledRows
    for (let r = 0; r < scaledRows; r++) {
      for (let c = 0; c < scaledCols; c++) {
        const x = c * cw
        const y = r * ch
        const cx = x + cw * 0.5
        const cy = y + ch * 0.5
        ctx.fillStyle = light
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + cw, y)
        ctx.lineTo(cx, cy)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = base
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(cx, cy)
        ctx.lineTo(x, y + ch)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = shadow
        ctx.beginPath()
        ctx.moveTo(x + cw, y)
        ctx.lineTo(x + cw, y + ch)
        ctx.lineTo(cx, cy)
        ctx.closePath()
        ctx.fill()
      }
    }
  } else if (kind === 'panel-designer-brass') {
    const cw = width / scaledCols
    for (let c = 0; c < scaledCols; c++) {
      const x = c * cw
      ctx.fillStyle = c % 2 === 0 ? base : secondary
      ctx.fillRect(x, 0, cw - 3, height)
      ctx.fillStyle = accent
      ctx.fillRect(x + cw - 3, 0, 3, height)
    }
  } else {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = i % 2 === 0 ? secondary : accent
      ctx.globalAlpha = 0.08 + rand() * 0.1
      ctx.beginPath()
      ctx.ellipse(
        rand() * width,
        rand() * height,
        30 + rand() * 70,
        20 + rand() * 50,
        rand() * Math.PI,
        0,
        Math.PI * 2
      )
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  return canvas
}

export function getMaterialPreviewDataUrl(material: Material | null | undefined): string {
  if (!material) return ''
  if (material.referenceImage) return material.referenceImage
  if (typeof document === 'undefined') return ''
  if (swatchCache.has(material.id)) {
    return swatchCache.get(material.id) || ''
  }
  const canvas = renderMaterialCanvas(material.patternConfig, 420, 320, 1)
  const url = canvas.toDataURL('image/jpeg', 0.88)
  swatchCache.set(material.id, url)
  return url
}

export function detectWallAutomatically(img: HTMLImageElement): Point2D[] {
  try {
    const w = 160
    const h = 120
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d')!
    ctx.drawImage(img, 0, 0, w, h)
    const { data } = ctx.getImageData(0, 0, w, h)

    let sumR = 0
    let sumG = 0
    let sumB = 0
    let count = 0
    for (let y = Math.floor(h * 0.15); y < Math.floor(h * 0.45); y++) {
      for (let x = Math.floor(w * 0.25); x < Math.floor(w * 0.75); x++) {
        const idx = (y * w + x) * 4
        sumR += data[idx]
        sumG += data[idx + 1]
        sumB += data[idx + 2]
        count++
      }
    }
    const avgR = sumR / count
    const avgG = sumG / count
    const avgB = sumB / count

    let bottomRow = Math.floor(h * 0.68)
    for (let y = Math.floor(h * 0.45); y < Math.floor(h * 0.85); y++) {
      let matches = 0
      for (let x = Math.floor(w * 0.2); x < Math.floor(w * 0.8); x += 2) {
        const idx = (y * w + x) * 4
        const diff =
          Math.abs(data[idx] - avgR) +
          Math.abs(data[idx + 1] - avgG) +
          Math.abs(data[idx + 2] - avgB)
        if (diff < 85) matches++
      }
      if (matches > 18) {
        bottomRow = y
      }
    }

    const bottomNorm = Math.min(0.82, Math.max(0.55, bottomRow / h))
    return [
      { x: 0.06, y: 0.06 },
      { x: 0.94, y: 0.06 },
      { x: 0.94, y: bottomNorm },
      { x: 0.06, y: bottomNorm },
    ]
  } catch {
    return [
      { x: 0.06, y: 0.06 },
      { x: 0.94, y: 0.06 },
      { x: 0.94, y: 0.68 },
      { x: 0.06, y: 0.68 },
    ]
  }
}

function bilerpQuad(quad: Point2D[], u: number, v: number, w: number, h: number): Point2D {
  const [tl, tr, br, bl] = quad
  const x =
    (1 - u) * (1 - v) * tl.x +
    u * (1 - v) * tr.x +
    u * v * br.x +
    (1 - u) * v * bl.x
  const y =
    (1 - u) * (1 - v) * tl.y +
    u * (1 - v) * tr.y +
    u * v * br.y +
    (1 - u) * v * bl.y
  return { x: x * w, y: y * h }
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement | HTMLImageElement,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  u2: number,
  v2: number
) {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.closePath()
  ctx.clip()

  const denom = u0 * (v1 - v2) - v0 * (u1 - u2) + (u1 * v2 - u2 * v1)
  if (Math.abs(denom) < 1e-6) {
    ctx.restore()
    return
  }

  const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / denom
  const b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / denom
  const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / denom
  const d = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / denom
  const e =
    (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / denom
  const f =
    (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / denom

  ctx.transform(a, b, c, d, e, f)
  ctx.drawImage(img, 0, 0)
  ctx.restore()
}

export function renderPerspectiveWallVisualization({
  sourceImage,
  wallQuad,
  exclusionRects = [],
  material,
  variation = { scale: 1, warmth: 0, contrast: 1, opacity: 0.92 },
}: {
  sourceImage: HTMLImageElement
  wallQuad: Point2D[]
  exclusionRects?: ExclusionRect[]
  material: Material | null | undefined
  variation?: Partial<VariationPreset>
}): HTMLCanvasElement {
  const width = sourceImage.naturalWidth || sourceImage.width || 1200
  const height = sourceImage.naturalHeight || sourceImage.height || 800

  const outCanvas = document.createElement('canvas')
  outCanvas.width = width
  outCanvas.height = height
  const ctx = outCanvas.getContext('2d')!

  ctx.drawImage(sourceImage, 0, 0, width, height)

  if (!material || !wallQuad || wallQuad.length !== 4) {
    return outCanvas
  }

  const texCanvas = renderMaterialCanvas(
    material.patternConfig,
    900,
    700,
    variation.scale || 1
  )

  const warpCanvas = document.createElement('canvas')
  warpCanvas.width = width
  warpCanvas.height = height
  const wCtx = warpCanvas.getContext('2d')!

  wCtx.save()
  wCtx.beginPath()
  wCtx.moveTo(wallQuad[0].x * width, wallQuad[0].y * height)
  for (let i = 1; i < 4; i++) {
    wCtx.lineTo(wallQuad[i].x * width, wallQuad[i].y * height)
  }
  wCtx.closePath()
  wCtx.clip()

  const steps = 22
  const tw = texCanvas.width
  const th = texCanvas.height

  for (let iy = 0; iy < steps; iy++) {
    for (let ix = 0; ix < steps; ix++) {
      const u0 = ix / steps
      const v0 = iy / steps
      const u1 = (ix + 1) / steps
      const v1 = (iy + 1) / steps

      const p00 = bilerpQuad(wallQuad, u0, v0, width, height)
      const p10 = bilerpQuad(wallQuad, u1, v0, width, height)
      const p11 = bilerpQuad(wallQuad, u1, v1, width, height)
      const p01 = bilerpQuad(wallQuad, u0, v1, width, height)

      drawTexturedTriangle(
        wCtx,
        texCanvas,
        p00.x,
        p00.y,
        p10.x,
        p10.y,
        p11.x,
        p11.y,
        u0 * tw,
        v0 * th,
        u1 * tw,
        v0 * th,
        u1 * tw,
        v1 * th
      )
      drawTexturedTriangle(
        wCtx,
        texCanvas,
        p00.x,
        p00.y,
        p11.x,
        p11.y,
        p01.x,
        p01.y,
        u0 * tw,
        v0 * th,
        u1 * tw,
        v1 * th,
        u0 * tw,
        v1 * th
      )
    }
  }
  wCtx.restore()

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(wallQuad[0].x * width, wallQuad[0].y * height)
  for (let i = 1; i < 4; i++) {
    ctx.lineTo(wallQuad[i].x * width, wallQuad[i].y * height)
  }
  ctx.closePath()
  ctx.clip()

  ctx.globalAlpha = variation.opacity ?? 0.92
  ctx.drawImage(warpCanvas, 0, 0)

  ctx.globalCompositeOperation = 'multiply'
  ctx.globalAlpha = 0.42
  ctx.drawImage(sourceImage, 0, 0, width, height)

  ctx.globalCompositeOperation = 'soft-light'
  ctx.globalAlpha = 0.28
  ctx.drawImage(sourceImage, 0, 0, width, height)

  if (variation.warmth && variation.warmth !== 0) {
    ctx.globalCompositeOperation = 'overlay'
    ctx.globalAlpha = Math.min(0.22, Math.abs(variation.warmth) / 100)
    ctx.fillStyle = variation.warmth > 0 ? '#FFB870' : '#A6C8FF'
    ctx.fillRect(0, 0, width, height)
  }
  ctx.restore()

  for (const rect of exclusionRects) {
    const rx = rect.x * width
    const ry = rect.y * height
    const rw = rect.w * width
    const rh = rect.h * height
    ctx.drawImage(sourceImage, rx, ry, rw, rh, rx, ry, rw, rh)
  }

  return outCanvas
}

export function buildWallEditMaskDataUrl({
  width = 1024,
  height = 768,
  wallPolygons = [],
  exclusions = [],
}: {
  width?: number
  height?: number
  wallPolygons?: Point2D[][]
  exclusions?: ExclusionObject[]
}): string {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = 'rgba(0, 0, 0, 1)'
  ctx.fillRect(0, 0, width, height)

  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = 'rgba(0, 0, 0, 1)'
  for (const poly of wallPolygons) {
    if (!Array.isArray(poly) || poly.length < 3) continue
    ctx.beginPath()
    ctx.moveTo(poly[0].x * width, poly[0].y * height)
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x * width, poly[i].y * height)
    }
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  ctx.save()
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = 'rgba(0, 0, 0, 1)'
  for (const ex of exclusions) {
    const poly = ex.polygon
    if (Array.isArray(poly) && poly.length >= 3) {
      ctx.beginPath()
      ctx.moveTo(poly[0].x * width, poly[0].y * height)
      for (let i = 1; i < poly.length; i++) {
        ctx.lineTo(poly[i].x * width, poly[i].y * height)
      }
      ctx.closePath()
      ctx.fill()
    } else if (
      typeof ex.x === 'number' &&
      typeof ex.y === 'number' &&
      typeof ex.w === 'number' &&
      typeof ex.h === 'number'
    ) {
      ctx.fillRect(ex.x * width, ex.y * height, ex.w * width, ex.h * height)
    }
  }
  ctx.restore()

  return canvas.toDataURL('image/png')
}

export function imageElementToPngDataUrl(
  img: HTMLImageElement,
  maxDim = 1024
): { dataUrl: string; width: number; height: number } {
  const nw = img.naturalWidth || img.width || 1024
  const nh = img.naturalHeight || img.height || 768
  const ratio = Math.min(1, maxDim / Math.max(nw, nh))
  const w = Math.max(1, Math.round(nw * ratio))
  const h = Math.max(1, Math.round(nh * ratio))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
  return { dataUrl: canvas.toDataURL('image/png'), width: w, height: h }
}

export function orderQuadCorners(poly: Point2D[]): Point2D[] {
  if (!Array.isArray(poly) || poly.length < 3) return poly
  let pts = poly
  if (poly.length > 4) {
    let minX = 1,
      maxX = 0,
      minY = 1,
      maxY = 0
    for (const p of poly) {
      if (p.x < minX) minX = p.x
      if (p.x > maxX) maxX = p.x
      if (p.y < minY) minY = p.y
      if (p.y > maxY) maxY = p.y
    }
    const targets = [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
    ]
    pts = targets.map((t) =>
      poly.reduce((best, p) => {
        const dBest = (best.x - t.x) ** 2 + (best.y - t.y) ** 2
        const dCurr = (p.x - t.x) ** 2 + (p.y - t.y) ** 2
        return dCurr < dBest ? p : best
      }, poly[0])
    )
  }
  const byY = [...pts].sort((a, b) => a.y - b.y)
  const top = byY.slice(0, 2).sort((a, b) => a.x - b.x)
  const bottom = byY.slice(2, 4).sort((a, b) => a.x - b.x)
  return [top[0], top[1], bottom[1], bottom[0]]
}

function derivePerspectiveQuadFromPolygon(poly: Point2D[]): Point2D[] {
  return orderQuadCorners(poly)
}

export interface GridLineSegment {
  start: Point2D
  end: Point2D
}

export function computePerspectiveGridLines({
  quad,
  cols = 6,
  rows = 4,
  pattern = 'straight',
}: {
  quad: Point2D[]
  cols?: number
  rows?: number
  pattern?: TilePattern | string
}): { vertical: GridLineSegment[]; horizontal: GridLineSegment[] } {
  const ordered = orderQuadCorners(quad)
  if (!ordered || ordered.length !== 4) return { vertical: [], horizontal: [] }
  const vertical: GridLineSegment[] = []
  const horizontal: GridLineSegment[] = []

  if (pattern === 'brick') {
    for (let r = 1; r < rows; r++) {
      const v = r / rows
      horizontal.push({
        start: bilerpQuad(ordered, 0, v, 1, 1),
        end: bilerpQuad(ordered, 1, v, 1, 1),
      })
    }
    for (let r = 0; r < rows; r++) {
      const v0 = r / rows
      const v1 = (r + 1) / rows
      const offset = r % 2 === 1 ? 0.5 / cols : 0
      for (let c = 0; c <= cols; c++) {
        const u = c / cols + offset
        if (u > 0.005 && u < 0.995) {
          vertical.push({
            start: bilerpQuad(ordered, u, v0, 1, 1),
            end: bilerpQuad(ordered, u, v1, 1, 1),
          })
        }
      }
    }
  } else if (pattern === 'herringbone') {
    const stepsU = Math.max(2, cols)
    const stepsV = Math.max(2, rows)
    for (let r = 0; r < stepsV; r++) {
      for (let c = 0; c < stepsU; c++) {
        const u0 = c / stepsU
        const u1 = (c + 1) / stepsU
        const v0 = r / stepsV
        const v1 = (r + 1) / stepsV
        const uMid = (u0 + u1) / 2
        const vMid = (v0 + v1) / 2
        if ((r + c) % 2 === 0) {
          vertical.push({ start: bilerpQuad(ordered, u0, v0, 1, 1), end: bilerpQuad(ordered, u1, v1, 1, 1) })
          horizontal.push({ start: bilerpQuad(ordered, uMid, v0, 1, 1), end: bilerpQuad(ordered, u1, vMid, 1, 1) })
          horizontal.push({ start: bilerpQuad(ordered, u0, vMid, 1, 1), end: bilerpQuad(ordered, uMid, v1, 1, 1) })
        } else {
          vertical.push({ start: bilerpQuad(ordered, u1, v0, 1, 1), end: bilerpQuad(ordered, u0, v1, 1, 1) })
          horizontal.push({ start: bilerpQuad(ordered, u0, v0, 1, 1), end: bilerpQuad(ordered, uMid, vMid, 1, 1) })
          horizontal.push({ start: bilerpQuad(ordered, uMid, vMid, 1, 1), end: bilerpQuad(ordered, u1, v1, 1, 1) })
        }
      }
    }
  } else if (pattern === 'diagonal') {
    const n = Math.max(2, Math.round((cols + rows) / 2))
    for (let i = -n + 1; i < n; i++) {
      const k = i / n
      const p1 = k >= 0 ? { u: k, v: 0 } : { u: 0, v: -k }
      const p2 = k >= 0 ? { u: 1, v: 1 - k } : { u: 1 + k, v: 1 }
      vertical.push({
        start: bilerpQuad(ordered, p1.u, p1.v, 1, 1),
        end: bilerpQuad(ordered, p2.u, p2.v, 1, 1),
      })
      const s = 1 + k
      const q1 = s <= 1 ? { u: 0, v: s } : { u: s - 1, v: 1 }
      const q2 = s <= 1 ? { u: s, v: 0 } : { u: 1, v: s - 1 }
      horizontal.push({
        start: bilerpQuad(ordered, q1.u, q1.v, 1, 1),
        end: bilerpQuad(ordered, q2.u, q2.v, 1, 1),
      })
    }
  } else if (pattern === 'vertical-stack') {
    const vRows = Math.max(1, Math.round(rows * 0.6))
    for (let c = 1; c < cols; c++) {
      const u = c / cols
      vertical.push({
        start: bilerpQuad(ordered, u, 0, 1, 1),
        end: bilerpQuad(ordered, u, 1, 1, 1),
      })
    }
    for (let r = 1; r < vRows; r++) {
      const v = r / vRows
      horizontal.push({
        start: bilerpQuad(ordered, 0, v, 1, 1),
        end: bilerpQuad(ordered, 1, v, 1, 1),
      })
    }
  } else if (pattern === 'horizontal-stack') {
    const hCols = Math.max(1, Math.round(cols * 0.6))
    for (let c = 1; c < hCols; c++) {
      const u = c / hCols
      vertical.push({
        start: bilerpQuad(ordered, u, 0, 1, 1),
        end: bilerpQuad(ordered, u, 1, 1, 1),
      })
    }
    for (let r = 1; r < rows; r++) {
      const v = r / rows
      horizontal.push({
        start: bilerpQuad(ordered, 0, v, 1, 1),
        end: bilerpQuad(ordered, 1, v, 1, 1),
      })
    }
  } else {
    for (let c = 1; c < cols; c++) {
      const u = c / cols
      vertical.push({
        start: bilerpQuad(ordered, u, 0, 1, 1),
        end: bilerpQuad(ordered, u, 1, 1, 1),
      })
    }
    for (let r = 1; r < rows; r++) {
      const v = r / rows
      horizontal.push({
        start: bilerpQuad(ordered, 0, v, 1, 1),
        end: bilerpQuad(ordered, 1, v, 1, 1),
      })
    }
  }
  return { vertical, horizontal }
}

export interface LocalRenderGridConfig {
  showGrid?: boolean
  showGridLines?: boolean
  cols?: number
  rows?: number
  groutMm?: number
  groutColor?: string
  groutOpacity?: number
  groutStyle?: string
  tilePattern?: TilePattern | string
  textureScale?: number
  textureRotation?: number
  textureOffsetX?: number
  textureOffsetY?: number
  textureBrightness?: number
  textureRepeat?: number
}

export function renderPolygonDemoWallVisualization({
  sourceImage,
  wallPolygons = [],
  exclusions = [],
  material,
  variation = { scale: 1, warmth: 0, contrast: 1, opacity: 0.9 },
  gridConfig = { showGrid: true, cols: 6, rows: 4, groutMm: 3, showGridLines: true },
}: {
  sourceImage: HTMLImageElement
  wallPolygons?: Point2D[][]
  exclusions?: ExclusionObject[]
  material: Material | null | undefined
  variation?: Partial<VariationPreset>
  gridConfig?: LocalRenderGridConfig
}): HTMLCanvasElement {
  const width = sourceImage.naturalWidth || sourceImage.width || 1200
  const height = sourceImage.naturalHeight || sourceImage.height || 800

  const outCanvas = document.createElement('canvas')
  outCanvas.width = width
  outCanvas.height = height
  const ctx = outCanvas.getContext('2d')!

  ctx.drawImage(sourceImage, 0, 0, width, height)
  if (!material || wallPolygons.length === 0) return outCanvas

  const cols = Math.max(1, Number(gridConfig.cols || 6))
  const rows = Math.max(1, Number(gridConfig.rows || 4))
  const groutMm = Math.max(0, Number(gridConfig.groutMm ?? 3))
  const textureScale = Math.max(0.4, Number(gridConfig.textureScale ?? variation.scale ?? 1))
  const textureRotation = Number(gridConfig.textureRotation ?? 0)
  const textureOffsetX = Number(gridConfig.textureOffsetX ?? 0)
  const textureOffsetY = Number(gridConfig.textureOffsetY ?? 0)
  const textureBrightness = Math.min(1.6, Math.max(0.4, Number(gridConfig.textureBrightness ?? 1)))
  const textureRepeat = Math.min(6, Math.max(1, Math.round(Number(gridConfig.textureRepeat ?? 1))))

  const effectivePattern: PatternConfig = {
    ...material.patternConfig,
    cols: cols * textureRepeat,
    rows: rows * textureRepeat,
    ribs: Math.max(6, cols * textureRepeat * 4),
    slats: Math.max(6, cols * textureRepeat * 3),
  }

  let texCanvas: HTMLCanvasElement
  const customImg =
    material.isCustom && material.referenceImage
      ? customImageCache.get(material.referenceImage)
      : null

  if (customImg) {
    texCanvas = document.createElement('canvas')
    texCanvas.width = 900
    texCanvas.height = 700
    const tCtx = texCanvas.getContext('2d')!
    const rep = Math.max(1, Math.round(textureRepeat / Math.max(0.4, textureScale)))
    const cellW = texCanvas.width / rep
    const cellH = texCanvas.height / rep
    for (let r = 0; r < rep; r++) {
      for (let c = 0; c < rep; c++) {
        tCtx.drawImage(customImg, c * cellW, r * cellH, cellW, cellH)
      }
    }
  } else {
    texCanvas = renderMaterialCanvas(effectivePattern, 900, 700, textureScale)
  }

  if (textureRotation !== 0 || textureOffsetX !== 0 || textureOffsetY !== 0 || textureBrightness !== 1) {
    const modCanvas = document.createElement('canvas')
    modCanvas.width = texCanvas.width
    modCanvas.height = texCanvas.height
    const mCtx = modCanvas.getContext('2d')!
    if (textureBrightness !== 1) {
      mCtx.filter = `brightness(${Math.round(textureBrightness * 100)}%)`
    }
    mCtx.translate(modCanvas.width / 2, modCanvas.height / 2)
    mCtx.rotate((textureRotation * Math.PI) / 180)
    const ox = textureOffsetX * modCanvas.width
    const oy = textureOffsetY * modCanvas.height
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        mCtx.drawImage(
          texCanvas,
          -modCanvas.width / 2 + ox + dx * modCanvas.width,
          -modCanvas.height / 2 + oy + dy * modCanvas.height
        )
      }
    }
    texCanvas = modCanvas
  }

  const tw = texCanvas.width
  const th = texCanvas.height
  const steps = 18

  for (const poly of wallPolygons) {
    if (!Array.isArray(poly) || poly.length < 3) continue
    const quad = derivePerspectiveQuadFromPolygon(poly)

    const warpCanvas = document.createElement('canvas')
    warpCanvas.width = width
    warpCanvas.height = height
    const wCtx = warpCanvas.getContext('2d')!

    wCtx.save()
    wCtx.beginPath()
    wCtx.moveTo(poly[0].x * width, poly[0].y * height)
    for (let i = 1; i < poly.length; i++) {
      wCtx.lineTo(poly[i].x * width, poly[i].y * height)
    }
    wCtx.closePath()
    wCtx.clip()

    for (let iy = 0; iy < steps; iy++) {
      for (let ix = 0; ix < steps; ix++) {
        const u0 = ix / steps
        const v0 = iy / steps
        const u1 = (ix + 1) / steps
        const v1 = (iy + 1) / steps

        const p00 = bilerpQuad(quad, u0, v0, width, height)
        const p10 = bilerpQuad(quad, u1, v0, width, height)
        const p11 = bilerpQuad(quad, u1, v1, width, height)
        const p01 = bilerpQuad(quad, u0, v1, width, height)

        drawTexturedTriangle(
          wCtx,
          texCanvas,
          p00.x,
          p00.y,
          p10.x,
          p10.y,
          p11.x,
          p11.y,
          u0 * tw,
          v0 * th,
          u1 * tw,
          v0 * th,
          u1 * tw,
          v1 * th
        )
        drawTexturedTriangle(
          wCtx,
          texCanvas,
          p00.x,
          p00.y,
          p11.x,
          p11.y,
          p01.x,
          p01.y,
          u0 * tw,
          v0 * th,
          u1 * tw,
          v1 * th,
          u0 * tw,
          v1 * th
        )
      }
    }
    wCtx.restore()

    ctx.save()
    ctx.beginPath()
    ctx.moveTo(poly[0].x * width, poly[0].y * height)
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x * width, poly[i].y * height)
    }
    ctx.closePath()
    ctx.clip()

    ctx.globalAlpha = variation.opacity ?? 0.9
    ctx.drawImage(warpCanvas, 0, 0)

    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha = 0.42
    ctx.drawImage(sourceImage, 0, 0, width, height)

    ctx.globalCompositeOperation = 'soft-light'
    ctx.globalAlpha = 0.28
    ctx.drawImage(sourceImage, 0, 0, width, height)

    if (variation.warmth && variation.warmth !== 0) {
      ctx.globalCompositeOperation = 'overlay'
      ctx.globalAlpha = Math.min(0.2, Math.abs(variation.warmth) / 100)
      ctx.fillStyle = variation.warmth > 0 ? '#FFB870' : '#A6C8FF'
      ctx.fillRect(0, 0, width, height)
    }

    if (gridConfig.showGrid && gridConfig.showGridLines && groutMm > 0) {
      const pattern = gridConfig.tilePattern || 'straight'
      const lines = computePerspectiveGridLines({ quad, cols, rows, pattern })
      const groutOpacity = Math.min(1, Math.max(0.05, Number(gridConfig.groutOpacity ?? 0.85)))
      const groutColor = gridConfig.groutColor || '#DCD5CA'
      const groutStyle = gridConfig.groutStyle || 'solid'
      const lineW = Math.max(1, groutMm * 0.72)

      ctx.globalCompositeOperation = 'source-over'
      if (groutStyle === 'recessed') {
        ctx.save()
        ctx.globalAlpha = groutOpacity * 0.45
        ctx.strokeStyle = '#1C1B19'
        ctx.lineWidth = lineW + 2
        for (const ln of [...lines.vertical, ...lines.horizontal]) {
          ctx.beginPath()
          ctx.moveTo(ln.start.x * width, ln.start.y * height)
          ctx.lineTo(ln.end.x * width, ln.end.y * height)
          ctx.stroke()
        }
        ctx.restore()
      }

      ctx.globalAlpha = groutStyle === 'flush' ? groutOpacity * 0.55 : groutOpacity
      ctx.strokeStyle = groutColor
      ctx.lineWidth = lineW
      for (const ln of [...lines.vertical, ...lines.horizontal]) {
        ctx.beginPath()
        ctx.moveTo(ln.start.x * width, ln.start.y * height)
        ctx.lineTo(ln.end.x * width, ln.end.y * height)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
    }
    ctx.restore()
  }

  for (const ex of exclusions) {
    const poly = ex.polygon
    if (!Array.isArray(poly) || poly.length < 3) continue
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(poly[0].x * width, poly[0].y * height)
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x * width, poly[i].y * height)
    }
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(sourceImage, 0, 0, width, height)
    ctx.restore()
  }

  return outCanvas
}

/**
 * Extracts a perspective-rectified, wall-only texture for 3D room mapping.
 * Excludes any detected floor region so floor pixels never appear on 3D walls,
 * while preserving foreground objects (doors, windows, curtains, sofas, etc.)
 * that overlap the wall region. Zero AI calls.
 */
export function extractWallTextureFor3D({
  sourceImage,
  wallPolygons = [],
  floorPolygon = [],
  outputWidth = 1024,
  outputHeight = 768,
}: {
  sourceImage: HTMLImageElement
  wallPolygons?: Point2D[][]
  floorPolygon?: Point2D[]
  outputWidth?: number
  outputHeight?: number
}): string | null {
  if (typeof document === 'undefined' || !sourceImage) return null
  const primaryPoly = wallPolygons.find((p) => Array.isArray(p) && p.length >= 3)
  if (!primaryPoly) return null

  const quad = orderQuadCorners(primaryPoly)
  if (!quad || quad.length !== 4) return null

  // If a floor polygon is detected, clamp wall bottom corners above the floor top edge
  const [tl, tr, brRaw, blRaw] = quad
  let br = { ...brRaw }
  let bl = { ...blRaw }
  if (Array.isArray(floorPolygon) && floorPolygon.length >= 3) {
    const floorTopY = Math.min(...floorPolygon.map((p) => p.y))
    if (floorTopY > 0.25 && floorTopY < 0.98) {
      br.y = Math.min(br.y, floorTopY)
      bl.y = Math.min(bl.y, floorTopY)
    }
  }
  const safeQuad = [tl, tr, br, bl]

  const srcW = sourceImage.naturalWidth || sourceImage.width || 1200
  const srcH = sourceImage.naturalHeight || sourceImage.height || 800

  // Draw sourceImage onto an offscreen canvas so drawTexturedTriangle can sample it
  const srcCanvas = document.createElement('canvas')
  srcCanvas.width = srcW
  srcCanvas.height = srcH
  srcCanvas.getContext('2d')!.drawImage(sourceImage, 0, 0, srcW, srcH)

  const outCanvas = document.createElement('canvas')
  outCanvas.width = outputWidth
  outCanvas.height = outputHeight
  const ctx = outCanvas.getContext('2d')!

  const steps = 16
  for (let iy = 0; iy < steps; iy++) {
    for (let ix = 0; ix < steps; ix++) {
      const u0 = ix / steps
      const v0 = iy / steps
      const u1 = (ix + 1) / steps
      const v1 = (iy + 1) / steps

      const s00 = bilerpQuad(safeQuad, u0, v0, srcW, srcH)
      const s10 = bilerpQuad(safeQuad, u1, v0, srcW, srcH)
      const s11 = bilerpQuad(safeQuad, u1, v1, srcW, srcH)
      const s01 = bilerpQuad(safeQuad, u0, v1, srcW, srcH)

      const dx0 = u0 * outputWidth
      const dy0 = v0 * outputHeight
      const dx1 = u1 * outputWidth
      const dy1 = v1 * outputHeight

      drawTexturedTriangle(
        ctx,
        srcCanvas,
        dx0,
        dy0,
        dx1,
        dy0,
        dx1,
        dy1,
        s00.x,
        s00.y,
        s10.x,
        s10.y,
        s11.x,
        s11.y
      )
      drawTexturedTriangle(
        ctx,
        srcCanvas,
        dx0,
        dy0,
        dx1,
        dy1,
        dx0,
        dy1,
        s00.x,
        s00.y,
        s11.x,
        s11.y,
        s01.x,
        s01.y
      )
    }
  }

  return outCanvas.toDataURL('image/jpeg', 0.9)
}
