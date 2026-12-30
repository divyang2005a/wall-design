import type { SampleRoom } from '@/types/studio'

function createLivingRoomScene(): SampleRoom {
  const w = 1280
  const h = 840
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!

  const wallGrad = ctx.createLinearGradient(0, 0, w, h * 0.72)
  wallGrad.addColorStop(0, '#EBE6DD')
  wallGrad.addColorStop(0.55, '#DFD8CC')
  wallGrad.addColorStop(1, '#CFC6B8')
  ctx.fillStyle = wallGrad
  ctx.fillRect(0, 0, w, h * 0.7)

  ctx.fillStyle = '#F7F4EE'
  ctx.fillRect(0, 0, w, 46)

  const floorGrad = ctx.createLinearGradient(0, h * 0.7, 0, h)
  floorGrad.addColorStop(0, '#A98A67')
  floorGrad.addColorStop(1, '#7D6043')
  ctx.fillStyle = floorGrad
  ctx.fillRect(0, h * 0.7, w, h * 0.3)

  ctx.fillStyle = '#F4F0E8'
  ctx.fillRect(0, h * 0.685, w, 16)

  ctx.fillStyle = '#2A2825'
  ctx.fillRect(72, 95, 220, 380)
  const skyGrad = ctx.createLinearGradient(82, 105, 282, 465)
  skyGrad.addColorStop(0, '#E9F2F8')
  skyGrad.addColorStop(1, '#C5D8E5')
  ctx.fillStyle = skyGrad
  ctx.fillRect(84, 107, 196, 356)
  ctx.fillStyle = '#2A2825'
  ctx.fillRect(179, 107, 6, 356)
  ctx.fillRect(84, 280, 196, 6)

  const sunGlow = ctx.createRadialGradient(310, 260, 20, 420, 300, 420)
  sunGlow.addColorStop(0, 'rgba(255,248,232,0.45)')
  sunGlow.addColorStop(1, 'rgba(255,248,232,0)')
  ctx.fillStyle = sunGlow
  ctx.fillRect(0, 46, w, h * 0.64)

  ctx.fillStyle = 'rgba(0,0,0,0.16)'
  ctx.beginPath()
  ctx.ellipse(710, 625, 310, 26, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#E5DED3'
  ctx.beginPath()
  ctx.roundRect(420, 445, 580, 155, 22)
  ctx.fill()
  ctx.fillStyle = '#D5CCB9'
  ctx.beginPath()
  ctx.roundRect(445, 515, 530, 82, 16)
  ctx.fill()

  ctx.fillStyle = '#C9BFA9'
  ctx.beginPath()
  ctx.roundRect(460, 465, 95, 75, 12)
  ctx.roundRect(865, 465, 95, 75, 12)
  ctx.fill()

  ctx.fillStyle = '#3C342D'
  ctx.beginPath()
  ctx.roundRect(540, 645, 340, 22, 8)
  ctx.fill()
  ctx.fillRect(580, 667, 14, 58)
  ctx.fillRect(826, 667, 14, 58)

  ctx.fillStyle = '#2C2A27'
  ctx.fillRect(1080, 250, 8, 370)
  ctx.beginPath()
  ctx.ellipse(1084, 620, 45, 10, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#F6EFE2'
  ctx.beginPath()
  ctx.moveTo(1042, 255)
  ctx.lineTo(1126, 255)
  ctx.lineTo(1110, 185)
  ctx.lineTo(1058, 185)
  ctx.closePath()
  ctx.fill()

  return {
    id: 'living-room',
    name: 'Sunlit Minimalist Living Room',
    subtitle: 'Daylight window + bouclé sofa',
    dataUrl: c.toDataURL('image/jpeg', 0.92),
    wallQuad: [
      { x: 0.0, y: 0.055 },
      { x: 1.0, y: 0.055 },
      { x: 1.0, y: 0.685 },
      { x: 0.0, y: 0.685 },
    ],
    exclusionRects: [
      { x: 0.056, y: 0.113, w: 0.172, h: 0.452 },
      { x: 0.328, y: 0.53, w: 0.455, h: 0.22 },
    ],
  }
}

function createBedroomScene(): SampleRoom {
  const w = 1280
  const h = 840
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!

  const wallGrad = ctx.createLinearGradient(0, 0, 0, h * 0.72)
  wallGrad.addColorStop(0, '#E3DDD4')
  wallGrad.addColorStop(1, '#CFC7BA')
  ctx.fillStyle = wallGrad
  ctx.fillRect(0, 0, w, h * 0.72)

  ctx.fillStyle = '#F5F2EC'
  ctx.fillRect(0, 0, w, 40)

  ctx.fillStyle = '#C7BCB0'
  ctx.fillRect(0, h * 0.72, w, h * 0.28)
  ctx.fillStyle = '#F0ECE4'
  ctx.fillRect(0, h * 0.705, w, 14)

  ctx.fillStyle = '#4B4640'
  ctx.beginPath()
  ctx.roundRect(350, 340, 580, 260, 18)
  ctx.fill()

  ctx.fillStyle = '#F4F1EA'
  ctx.beginPath()
  ctx.roundRect(370, 480, 540, 210, 14)
  ctx.fill()

  ctx.fillStyle = '#DED6C8'
  ctx.beginPath()
  ctx.roundRect(410, 435, 210, 72, 16)
  ctx.roundRect(660, 435, 210, 72, 16)
  ctx.fill()

  ctx.strokeStyle = '#2A2825'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(270, 40)
  ctx.lineTo(270, 270)
  ctx.moveTo(1010, 40)
  ctx.lineTo(1010, 270)
  ctx.stroke()

  ctx.fillStyle = '#D6B88C'
  ctx.beginPath()
  ctx.arc(270, 290, 26, 0, Math.PI * 2)
  ctx.arc(1010, 290, 26, 0, Math.PI * 2)
  ctx.fill()

  return {
    id: 'master-bedroom',
    name: 'Serene Master Bedroom',
    subtitle: 'Feature headboard accent wall',
    dataUrl: c.toDataURL('image/jpeg', 0.92),
    wallQuad: [
      { x: 0.0, y: 0.048 },
      { x: 1.0, y: 0.048 },
      { x: 1.0, y: 0.705 },
      { x: 0.0, y: 0.705 },
    ],
    exclusionRects: [{ x: 0.273, y: 0.405, w: 0.453, h: 0.35 }],
  }
}

function createDiningScene(): SampleRoom {
  const w = 1280
  const h = 840
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!

  const wallGrad = ctx.createLinearGradient(0, 0, w, 0)
  wallGrad.addColorStop(0, '#D4CCC0')
  wallGrad.addColorStop(0.6, '#E7E1D7')
  wallGrad.addColorStop(1, '#CDC4B7')
  ctx.fillStyle = wallGrad
  ctx.fillRect(0, 0, w, h * 0.7)

  ctx.fillStyle = '#F6F3ED'
  ctx.fillRect(0, 0, w, 42)
  ctx.fillStyle = '#8F7356'
  ctx.fillRect(0, h * 0.7, w, h * 0.3)

  ctx.fillStyle = '#5B402B'
  ctx.beginPath()
  ctx.roundRect(260, 470, 760, 145, 8)
  ctx.fill()
  ctx.fillStyle = '#3B281A'
  ctx.fillRect(290, 615, 16, 45)
  ctx.fillRect(974, 615, 16, 45)

  ctx.fillStyle = '#C9A86A'
  ctx.beginPath()
  ctx.arc(880, 290, 110, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#DCE3E6'
  ctx.beginPath()
  ctx.arc(880, 290, 102, 0, Math.PI * 2)
  ctx.fill()

  return {
    id: 'dining-lounge',
    name: 'Modern Dining & Credenza Wall',
    subtitle: 'Walnut console + brass mirror',
    dataUrl: c.toDataURL('image/jpeg', 0.92),
    wallQuad: [
      { x: 0.04, y: 0.05 },
      { x: 0.96, y: 0.05 },
      { x: 0.96, y: 0.695 },
      { x: 0.04, y: 0.695 },
    ],
    exclusionRects: [
      { x: 0.203, y: 0.56, w: 0.594, h: 0.18 },
      { x: 0.6, y: 0.214, w: 0.175, h: 0.265 },
    ],
  }
}

const SSR_FALLBACK_ROOMS: SampleRoom[] = [
  {
    id: 'living-room',
    name: 'Sunlit Minimalist Living Room',
    subtitle: 'Daylight window + bouclé sofa',
    dataUrl: '',
    wallQuad: [
      { x: 0.0, y: 0.055 },
      { x: 1.0, y: 0.055 },
      { x: 1.0, y: 0.685 },
      { x: 0.0, y: 0.685 },
    ],
    exclusionRects: [
      { x: 0.056, y: 0.113, w: 0.172, h: 0.452 },
      { x: 0.328, y: 0.53, w: 0.455, h: 0.22 },
    ],
  },
]

let cachedRooms: SampleRoom[] | null = null
export function getSampleRooms(): SampleRoom[] {
  if (typeof document === 'undefined') {
    return SSR_FALLBACK_ROOMS
  }
  if (!cachedRooms) {
    cachedRooms = [createLivingRoomScene(), createBedroomScene(), createDiningScene()]
  }
  return cachedRooms
}
