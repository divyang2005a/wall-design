"use client"

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { Box, Check, Eye, Grid3X3, Minus, Plus, RotateCcw, Trash2, Upload, ZoomIn, ZoomOut } from 'lucide-react'
import { computePerspectiveGridLines } from '@/features/materials/textureEngine'
import type { RoomWall, TilePattern, WallSlot } from '@/types/studio'

const WALL_SLOTS: { id: WallSlot; label: string }[] = [
  { id: 'front', label: 'Front Wall' },
  { id: 'left', label: 'Left Wall' },
  { id: 'right', label: 'Right Wall' },
  { id: 'back', label: 'Back Wall' },
  { id: 'floor', label: 'Floor' },
]

function makePlaceholderTexture(label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 384
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#EAE4DA'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.strokeStyle = '#D5CCC0'
  ctx.lineWidth = 4
  ctx.strokeRect(14, 14, c.width - 28, c.height - 28)
  ctx.fillStyle = '#7A7267'
  ctx.font = '600 22px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(label, c.width / 2, c.height / 2 - 8)
  ctx.fillStyle = '#9C9488'
  ctx.font = '14px sans-serif'
  ctx.fillText('Click to select · Assign photo below', c.width / 2, c.height / 2 + 22)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#C9B9A3'
  ctx.fillRect(0, 0, 512, 512)
  ctx.strokeStyle = '#B5A38C'
  ctx.lineWidth = 2
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 512)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(512, i)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

interface RoomCube3DProps {
  roomWalls?: RoomWall[]
  activeWallId: string | null
  activeWallSlot: WallSlot
  selectedWallIds?: string[]
  onToggleSelectWall?: (wallId: string) => void
  onSelectWallBySlot: (slot: WallSlot) => void
  onAssignWallPhoto: (slot: WallSlot, file: File) => void
  onReassignSlot: (wallId: string, slot: WallSlot) => void
  onRemoveWall?: (wallId: string) => void
  previewMap?: Record<string, string>
  roomWidthM?: number
  roomDepthM?: number
  roomHeightM?: number
  onDimensionsChange: (dims: { roomWidthM?: number; roomDepthM?: number; roomHeightM?: number }) => void
  cameraPreset?: string
  onCameraPresetChange?: (preset: string) => void
  gridCols?: number
  gridRows?: number
  showGrid?: boolean
  selectedWallShowGrid?: boolean
  onGridColsChange?: (cols: number) => void
  onGridRowsChange?: (rows: number) => void
  onToggleSelectedWallGrid?: () => void
  globalShowGrid?: boolean
  onToggleGlobalGrid?: () => void
  tilePattern?: TilePattern | string
  groutColor?: string
  groutOpacity?: number
  onRegisterSnapshot?: (fn: () => string | null) => void
}

export default function RoomCube3D({
  roomWalls = [],
  activeWallId,
  activeWallSlot,
  selectedWallIds = [],
  onToggleSelectWall,
  onSelectWallBySlot,
  onAssignWallPhoto,
  onReassignSlot,
  onRemoveWall,
  previewMap = {},
  roomWidthM = 4.8,
  roomDepthM = 4.2,
  roomHeightM = 2.9,
  onDimensionsChange,
  cameraPreset = 'perspective',
  onCameraPresetChange,
  gridCols = 8,
  gridRows = 4,
  showGrid = true,
  selectedWallShowGrid = true,
  onGridColsChange,
  onGridRowsChange,
  onToggleSelectedWallGrid,
  globalShowGrid = false,
  onToggleGlobalGrid,
  tilePattern = 'straight',
  groutColor = '#FFFFFF',
  groutOpacity = 0.72,
  onRegisterSnapshot,
}: RoomCube3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const targetCamPosRef = useRef<THREE.Vector3 | null>(null)
  const wallMeshesRef = useRef<Record<string, THREE.Mesh>>({})
  const highlightGroupRef = useRef<THREE.Group | null>(null)
  const textureCacheRef = useRef<Map<string, THREE.Texture>>(new Map())
  const maxAnisotropyRef = useRef(4)
  const slotFileInputRef = useRef<HTMLInputElement | null>(null)
  const [pendingSlotUpload, setPendingSlotUpload] = useState<WallSlot>('front')

  const slotWallMap: Partial<Record<WallSlot, RoomWall | null>> = {}
  for (const slot of WALL_SLOTS) {
    slotWallMap[slot.id] = roomWalls.find((w) => w.wallSlot === slot.id) || null
  }

  const getTextureForUrl = (
    url: string | null | undefined,
    wallAspect: number,
    fallbackLabel: string
  ): THREE.Texture => {
    const key = `${url || `placeholder_${fallbackLabel}`}_${wallAspect.toFixed(2)}`
    if (textureCacheRef.current.has(key)) {
      return textureCacheRef.current.get(key)!
    }
    if (!url) {
      const tex = makePlaceholderTexture(fallbackLabel)
      textureCacheRef.current.set(key, tex)
      return tex
    }
    const loader = new THREE.TextureLoader()
    const tex = loader.load(url, (loadedTex) => {
      const img = loadedTex.image as { width?: number; height?: number } | undefined
      if (img && img.width && img.height) {
        const imgAspect = img.width / img.height
        if (imgAspect > wallAspect) {
          const scaleX = wallAspect / imgAspect
          loadedTex.repeat.set(scaleX, 1)
          loadedTex.offset.set((1 - scaleX) / 2, 0)
        } else {
          const scaleY = imgAspect / wallAspect
          loadedTex.repeat.set(1, scaleY)
          loadedTex.offset.set(0, (1 - scaleY) / 2)
        }
        loadedTex.anisotropy = maxAnisotropyRef.current
        loadedTex.generateMipmaps = true
        loadedTex.minFilter = THREE.LinearMipmapLinearFilter
        loadedTex.magFilter = THREE.LinearFilter
        loadedTex.needsUpdate = true
      }
    })
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = maxAnisotropyRef.current
    if (textureCacheRef.current.size > 24) {
      const oldestKey = textureCacheRef.current.keys().next().value
      if (oldestKey) {
        const oldestTex = textureCacheRef.current.get(oldestKey)
        if (oldestTex && typeof oldestTex.dispose === 'function') oldestTex.dispose()
        textureCacheRef.current.delete(oldestKey)
      }
    }
    textureCacheRef.current.set(key, tex)
    return tex
  }

  const applyCameraPreset = (preset: string) => {
    const cam = cameraRef.current
    const ctrl = controlsRef.current
    if (!cam || !ctrl) return
    const W = roomWidthM
    const D = roomDepthM
    const H = roomHeightM
    if (onCameraPresetChange) onCameraPresetChange(preset)
    ctrl.target.set(0, H * 0.48, 0)
    if (preset === 'front') {
      targetCamPosRef.current = new THREE.Vector3(0, H * 0.5, D * 1.15)
    } else if (preset === 'left') {
      targetCamPosRef.current = new THREE.Vector3(W * 1.1, H * 0.5, 0)
    } else if (preset === 'right') {
      targetCamPosRef.current = new THREE.Vector3(-W * 1.1, H * 0.5, 0)
    } else if (preset === 'top') {
      targetCamPosRef.current = new THREE.Vector3(0, H * 2.15, D * 0.35)
    } else {
      targetCamPosRef.current = new THREE.Vector3(W * 0.72, H * 0.78, D * 1.12)
    }
  }

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    const width = container.clientWidth || 720
    const height = container.clientHeight || 440

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#F3EFE8')
    sceneRef.current = scene

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100)
    camera.position.set(roomWidthM * 0.72, roomHeightM * 0.78, roomDepthM * 1.12)
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    maxAnisotropyRef.current = Math.min(16, renderer.capabilities.getMaxAnisotropy() || 4)
    container.innerHTML = ''
    container.appendChild(renderer.domElement)
    if (onRegisterSnapshot) {
      onRegisterSnapshot(() => {
        try {
          renderer.render(scene, camera)
          return renderer.domElement.toDataURL('image/png')
        } catch {
          return null
        }
      })
    }

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.07
    controls.minDistance = 1.5
    controls.maxDistance = 14
    controls.maxPolarAngle = Math.PI * 0.85
    controls.target.set(0, roomHeightM * 0.48, 0)
    controls.update()
    controlsRef.current = controls

    const ambient = new THREE.AmbientLight(0xffffff, 0.95)
    scene.add(ambient)
    const dirLight = new THREE.DirectionalLight(0xfff8ee, 0.45)
    dirLight.position.set(3, 6, 4)
    scene.add(dirLight)

    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let downPos = { x: 0, y: 0 }

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY }
      targetCamPosRef.current = null
    }
    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y)
      if (dist > 6) return
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const meshes = Object.values(wallMeshesRef.current)
      const hits = raycaster.intersectObjects(meshes, false)
      if (hits.length > 0) {
        const hitSlot = hits[0].object.userData?.wallSlot as WallSlot | undefined
        if (hitSlot) {
          onSelectWallBySlot(hitSlot)
        }
      }
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointerup', onPointerUp)

    const onResize = () => {
      if (!container) return
      const w = container.clientWidth || 720
      const h = container.clientHeight || 440
      if (w <= 0 || h <= 0) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => onResize()) : null
    resizeObserver?.observe(container)

    let animId = 0
    const animate = () => {
      animId = requestAnimationFrame(animate)
      if (targetCamPosRef.current) {
        camera.position.lerp(targetCamPosRef.current, 0.1)
        if (camera.position.distanceTo(targetCamPosRef.current) < 0.03) {
          camera.position.copy(targetCamPosRef.current)
          targetCamPosRef.current = null
        }
      }
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', onResize)
      resizeObserver?.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      controls.dispose()
      renderer.dispose()
      textureCacheRef.current.forEach((tex) => tex.dispose())
      textureCacheRef.current.clear()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return

    Object.values(wallMeshesRef.current).forEach((m) => {
      scene.remove(m)
      m.geometry?.dispose?.()
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => mat.dispose())
      } else {
        m.material?.dispose?.()
      }
    })
    wallMeshesRef.current = {}
    if (highlightGroupRef.current) {
      highlightGroupRef.current.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        mesh.geometry?.dispose?.()
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((mat) => mat.dispose())
        } else {
          mesh.material?.dispose?.()
        }
      })
      scene.remove(highlightGroupRef.current)
      highlightGroupRef.current = null
    }
    scene.children
      .filter((c) => c.userData?.isRoomShell)
      .forEach((c) => {
        scene.remove(c)
        const mesh = c as THREE.Mesh
        mesh.geometry?.dispose?.()
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((mat) => mat.dispose())
        } else {
          mesh.material?.dispose?.()
        }
      })

    const W = Math.max(2, Number(roomWidthM || 4.8))
    const D = Math.max(2, Number(roomDepthM || 4.2))
    const H = Math.max(2, Number(roomHeightM || 2.9))

    const assignedFloor = slotWallMap['floor']
    const hasFloorDesignOrPhoto = Boolean(
      assignedFloor &&
        (assignedFloor.design?.materialId ||
          (assignedFloor.originalImage && assignedFloor.wallName !== 'Floor'))
    )
    const floorTexUrl = hasFloorDesignOrPhoto && assignedFloor
      ? previewMap[assignedFloor.id] || assignedFloor.design?.savedPreview || assignedFloor.originalImage
      : null
    const floorTex = floorTexUrl
      ? getTextureForUrl(floorTexUrl, W / D, 'Floor')
      : makeFloorTexture()
    const floorGeo = new THREE.PlaneGeometry(W, D)
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.82,
      side: THREE.FrontSide,
    })
    const floorMesh = new THREE.Mesh(floorGeo, floorMat)
    floorMesh.rotation.x = -Math.PI / 2
    floorMesh.position.set(0, 0, 0)
    floorMesh.userData = { wallSlot: 'floor', wallId: assignedFloor?.id || null }
    scene.add(floorMesh)
    wallMeshesRef.current['floor'] = floorMesh

    const ceilGeo = new THREE.PlaneGeometry(W, D)
    const ceilMat = new THREE.MeshStandardMaterial({
      color: 0xf7f4ee,
      roughness: 0.9,
      side: THREE.FrontSide,
    })
    const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat)
    ceilMesh.rotation.x = Math.PI / 2
    ceilMesh.position.set(0, H, 0)
    ceilMesh.userData = { isRoomShell: true }
    scene.add(ceilMesh)

    const wallSpecs: {
      id: WallSlot
      label: string
      w: number
      h: number
      pos: [number, number, number]
      rotY: number
    }[] = [
      { id: 'front', label: 'Front Wall', w: W, h: H, pos: [0, H / 2, -D / 2], rotY: 0 },
      { id: 'back', label: 'Back Wall', w: W, h: H, pos: [0, H / 2, D / 2], rotY: Math.PI },
      { id: 'left', label: 'Left Wall', w: D, h: H, pos: [-W / 2, H / 2, 0], rotY: Math.PI / 2 },
      { id: 'right', label: 'Right Wall', w: D, h: H, pos: [W / 2, H / 2, 0], rotY: -Math.PI / 2 },
    ]

    for (const spec of wallSpecs) {
      const assigned = slotWallMap[spec.id]
      const texUrl = assigned
        ? previewMap[assigned.id] || assigned.design?.savedPreview || assigned.originalImage
        : null
      const tex = getTextureForUrl(texUrl, spec.w / spec.h, spec.label)

      const geo = new THREE.PlaneGeometry(spec.w, spec.h)
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.78,
        side: THREE.FrontSide,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(...spec.pos)
      mesh.rotation.y = spec.rotY
      mesh.userData = { wallSlot: spec.id, wallId: assigned?.id || null }
      scene.add(mesh)
      wallMeshesRef.current[spec.id] = mesh
    }
  }, [roomWalls, previewMap, roomWidthM, roomDepthM, roomHeightM]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return

    if (highlightGroupRef.current) {
      highlightGroupRef.current.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        mesh.geometry?.dispose?.()
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((mat) => mat.dispose())
        } else {
          mesh.material?.dispose?.()
        }
      })
      scene.remove(highlightGroupRef.current)
      highlightGroupRef.current = null
    }

    const W = Math.max(2, Number(roomWidthM || 4.8))
    const D = Math.max(2, Number(roomDepthM || 4.2))
    const H = Math.max(2, Number(roomHeightM || 2.9))

    const highlightGroup = new THREE.Group()
    highlightGroupRef.current = highlightGroup
    scene.add(highlightGroup)

    const surfaceSpecs: {
      id: WallSlot
      w: number
      h: number
      pos: [number, number, number]
      rotX: number
      rotY: number
    }[] = [
      { id: 'front', w: W, h: H, pos: [0, H / 2, -D / 2], rotX: 0, rotY: 0 },
      { id: 'back', w: W, h: H, pos: [0, H / 2, D / 2], rotX: 0, rotY: Math.PI },
      { id: 'left', w: D, h: H, pos: [-W / 2, H / 2, 0], rotX: 0, rotY: Math.PI / 2 },
      { id: 'right', w: D, h: H, pos: [W / 2, H / 2, 0], rotX: 0, rotY: -Math.PI / 2 },
      { id: 'floor', w: W, h: D, pos: [0, 0, 0], rotX: -Math.PI / 2, rotY: 0 },
    ]

    for (const spec of surfaceSpecs) {
      const assigned = slotWallMap[spec.id]
      const isSelected =
        (assigned && assigned.id === activeWallId) || (!assigned && activeWallSlot === spec.id)

      if (isSelected) {
        const borderPts = [
          new THREE.Vector3(-spec.w / 2, -spec.h / 2, 0.015),
          new THREE.Vector3(spec.w / 2, -spec.h / 2, 0.015),
          new THREE.Vector3(spec.w / 2, spec.h / 2, 0.015),
          new THREE.Vector3(-spec.w / 2, spec.h / 2, 0.015),
        ]
        const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts)
        const borderMat = new THREE.LineBasicMaterial({ color: 0xb68f5e })
        const borderLoop = new THREE.LineLoop(borderGeo, borderMat)
        borderLoop.position.set(...spec.pos)
        borderLoop.rotation.x = spec.rotX
        borderLoop.rotation.y = spec.rotY
        highlightGroup.add(borderLoop)
      }

      const d = assigned?.design || {}
      const sShowGrid = isSelected ? showGrid : Boolean(d.showGrid ?? false) && Boolean(d.materialId)
      const sCols = isSelected ? gridCols : Number(d.gridColumns || 8)
      const sRows = isSelected ? gridRows : Number(d.gridRows || 4)
      const sPattern = isSelected ? tilePattern : d.tilePattern || 'straight'
      const sGroutColor = isSelected ? groutColor : d.groutColor || '#FFFFFF'
      const sGroutOpacity = isSelected ? groutOpacity : Number(d.groutOpacity ?? 0.72)

      if (globalShowGrid && sShowGrid && (sCols > 1 || sRows > 1)) {
        const lines = computePerspectiveGridLines({
          quad: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ],
          cols: sCols,
          rows: sRows,
          pattern: sPattern,
        })
        const gridPts: THREE.Vector3[] = []
        for (const ln of [...lines.vertical, ...lines.horizontal]) {
          const x1 = -spec.w / 2 + ln.start.x * spec.w
          const y1 = spec.h / 2 - ln.start.y * spec.h
          const x2 = -spec.w / 2 + ln.end.x * spec.w
          const y2 = spec.h / 2 - ln.end.y * spec.h
          gridPts.push(new THREE.Vector3(x1, y1, 0.012), new THREE.Vector3(x2, y2, 0.012))
        }
        const gGeo = new THREE.BufferGeometry().setFromPoints(gridPts)
        const gMat = new THREE.LineBasicMaterial({
          color: new THREE.Color(sGroutColor || '#FFFFFF'),
          transparent: true,
          opacity: Math.min(1, Math.max(0.15, sGroutOpacity * 0.85)),
        })
        const gLines = new THREE.LineSegments(gGeo, gMat)
        gLines.position.set(...spec.pos)
        gLines.rotation.x = spec.rotX
        gLines.rotation.y = spec.rotY
        highlightGroup.add(gLines)
      }
    }
  }, [
    roomWalls,
    activeWallId,
    activeWallSlot,
    roomWidthM,
    roomDepthM,
    roomHeightM,
    gridCols,
    gridRows,
    showGrid,
    globalShowGrid,
    tilePattern,
    groutColor,
    groutOpacity,
  ])

  const handleZoom = (factor: number) => {
    const cam = cameraRef.current
    const ctrl = controlsRef.current
    if (!cam || !ctrl) return
    const dir = new THREE.Vector3().subVectors(cam.position, ctrl.target)
    dir.multiplyScalar(factor)
    if (dir.length() >= 1.5 && dir.length() <= 14) {
      cam.position.copy(ctrl.target).add(dir)
      ctrl.update()
    }
  }

  return (
    <div className="rounded-3xl border border-[#DFD7CA] bg-white p-3 shadow-lg sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE8DC] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Box className="h-4 w-4 text-[#B68F5E]" />
          <h3 className="font-display text-lg font-semibold text-[#1C1B19] sm:text-xl">
            Interactive 3D Room Cube
          </h3>
          <span className="rounded-full bg-[#F4EFE8] px-2.5 py-0.5 text-[10px] font-semibold text-[#5D574F]">
            Drag to Rotate · Pinch/Scroll to Zoom
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'perspective', label: 'Perspective' },
            { id: 'front', label: 'Front View' },
            { id: 'left', label: 'Left View' },
            { id: 'right', label: 'Right View' },
            { id: 'top', label: 'Top View' },
          ].map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => applyCameraPreset(v.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                cameraPreset === v.id
                  ? 'bg-[#1C1B19] text-white'
                  : 'border border-[#E5DDD0] bg-[#FAF8F5] text-[#4A4640]'
              }`}
            >
              {v.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleZoom(0.82)}
            aria-label="Zoom in 3D room"
            className="rounded-lg border border-[#E5DDD0] p-1.5 text-[#4A4640] hover:bg-[#FAF8F5]"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(1.22)}
            aria-label="Zoom out 3D room"
            className="rounded-lg border border-[#E5DDD0] p-1.5 text-[#4A4640] hover:bg-[#FAF8F5]"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="3d-grid-toggle-btn"
            onClick={onToggleGlobalGrid}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              globalShowGrid
                ? 'bg-[#1C1B19] text-white'
                : 'border border-[#E5DDD0] bg-[#FAF8F5] text-[#4A4640] hover:border-[#B68F5E]'
            }`}
          >
            <Grid3X3 className="h-3 w-3" />
            {globalShowGrid ? 'Hide Grid' : 'Show Grid'}
          </button>
          <button
            type="button"
            onClick={() => applyCameraPreset('perspective')}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5DDD0] px-2.5 py-1 text-[11px] font-medium text-[#4A4640] hover:bg-[#FAF8F5]"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Camera
          </button>
        </div>
      </div>

      <div
        ref={mountRef}
        className="mt-3 h-[280px] w-full cursor-grab touch-none overflow-hidden rounded-2xl border border-[#E5DDD0] bg-[#F3EFE8] active:cursor-grabbing sm:h-[360px] lg:h-[440px]"
      />

      {(onGridRowsChange || onGridColsChange || onToggleSelectedWallGrid) && (
        <div
          data-testid="3d-selected-wall-grid-controls"
          className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E5DDD0] bg-[#FAF8F5] px-3 py-2.5"
        >
          <span className="text-[11px] font-bold text-[#1C1B19]">
            {WALL_SLOTS.find((s) => s.id === activeWallSlot)?.label || 'Selected Wall'} Grid
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {onGridRowsChange && (
              <div className="inline-flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#68635B]">
                  Grid Rows
                </span>
                <div className="inline-flex items-center gap-1 rounded-xl border border-[#E5DDD0] bg-white px-1.5 py-1">
                  <button
                    type="button"
                    data-testid="3d-grid-rows-minus"
                    disabled={gridRows <= 1}
                    onClick={() => onGridRowsChange(Math.max(1, gridRows - 1))}
                    aria-label="Decrease 3D wall grid rows"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFD7CA] bg-[#FAF8F5] text-[#1C1B19] hover:bg-[#EFE8DC] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    data-testid="3d-grid-rows-input"
                    aria-label="3D wall grid rows"
                    value={gridRows}
                    onChange={(e) => {
                      const n = Number(e.target.value)
                      if (Number.isFinite(n) && n >= 1) onGridRowsChange(Math.min(100, Math.round(n)))
                    }}
                    className="w-12 rounded-md border border-[#E5DDD0] bg-white py-0.5 text-center text-xs font-bold text-[#1C1B19]"
                  />
                  <button
                    type="button"
                    data-testid="3d-grid-rows-plus"
                    disabled={gridRows >= 100}
                    onClick={() => onGridRowsChange(Math.min(100, gridRows + 1))}
                    aria-label="Increase 3D wall grid rows"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFD7CA] bg-[#FAF8F5] text-[#1C1B19] hover:bg-[#EFE8DC] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {onGridColsChange && (
              <div className="inline-flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#68635B]">
                  Grid Columns
                </span>
                <div className="inline-flex items-center gap-1 rounded-xl border border-[#E5DDD0] bg-white px-1.5 py-1">
                  <button
                    type="button"
                    data-testid="3d-grid-cols-minus"
                    disabled={gridCols <= 1}
                    onClick={() => onGridColsChange(Math.max(1, gridCols - 1))}
                    aria-label="Decrease 3D wall grid columns"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFD7CA] bg-[#FAF8F5] text-[#1C1B19] hover:bg-[#EFE8DC] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    data-testid="3d-grid-cols-input"
                    aria-label="3D wall grid columns"
                    value={gridCols}
                    onChange={(e) => {
                      const n = Number(e.target.value)
                      if (Number.isFinite(n) && n >= 1) onGridColsChange(Math.min(100, Math.round(n)))
                    }}
                    className="w-12 rounded-md border border-[#E5DDD0] bg-white py-0.5 text-center text-xs font-bold text-[#1C1B19]"
                  />
                  <button
                    type="button"
                    data-testid="3d-grid-cols-plus"
                    disabled={gridCols >= 100}
                    onClick={() => onGridColsChange(Math.min(100, gridCols + 1))}
                    aria-label="Increase 3D wall grid columns"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFD7CA] bg-[#FAF8F5] text-[#1C1B19] hover:bg-[#EFE8DC] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {onToggleSelectedWallGrid && (
              <button
                type="button"
                data-testid="3d-selected-wall-grid-toggle"
                onClick={onToggleSelectedWallGrid}
                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  selectedWallShowGrid
                    ? 'border-[#1C1B19] bg-[#1C1B19] text-white'
                    : 'border-[#E5DDD0] bg-white text-[#4A4640] hover:border-[#B68F5E]'
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                {selectedWallShowGrid ? 'Hide Grid' : 'Show Grid'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-3 grid gap-3 lg:grid-cols-12">
        <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:grid-cols-3 lg:col-span-8">
          <input
            ref={slotFileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onAssignWallPhoto(pendingSlotUpload, f)
              e.target.value = ''
            }}
          />
          {WALL_SLOTS.map((slot) => {
            const assigned = slotWallMap[slot.id]
            const isSelected =
              (assigned && assigned.id === activeWallId) || (!assigned && activeWallSlot === slot.id)
            const isChecked = Boolean(assigned && selectedWallIds.includes(assigned.id))
            return (
              <div
                key={slot.id}
                onClick={() => onSelectWallBySlot(slot.id)}
                className={`cursor-pointer rounded-xl border p-2.5 transition ${
                  isSelected
                    ? 'border-[#1C1B19] bg-[#FAF6EF] ring-1 ring-[#1C1B19]'
                    : 'border-[#E5DDD0] bg-[#FAF8F5] hover:border-[#B68F5E]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    {assigned && onToggleSelectWall && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onToggleSelectWall(assigned.id)
                        }}
                        aria-label={`Select ${slot.label} for bulk apply`}
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          isChecked
                            ? 'border-[#1C1B19] bg-[#1C1B19] text-white'
                            : 'border-[#CFC5B6] bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-2.5 w-2.5" />
                      </button>
                    )}
                    <span className="text-[11px] font-bold text-[#1C1B19]">{slot.label}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {assigned && onRemoveWall && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onRemoveWall(assigned.id)
                        }}
                        aria-label={`Remove ${slot.label} photo`}
                        className="text-[#857E73] hover:text-red-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                    <Eye className="h-3 w-3 text-[#857E73]" />
                  </div>
                </div>
                <p className="mt-0.5 truncate text-[10px] text-[#68635B]">
                  {assigned ? assigned.wallName : 'Placeholder'}
                </p>
                <div className="mt-2 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setPendingSlotUpload(slot.id)
                      slotFileInputRef.current?.click()
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#1C1B19] px-2 py-1 text-[10px] font-semibold text-white"
                  >
                    <Upload className="h-2.5 w-2.5 text-[#C6A77D]" />
                    {assigned ? 'Replace' : 'Upload'}
                  </button>
                  {roomWalls.length > 0 && (
                    <select
                      value={assigned?.id || ''}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        if (e.target.value) onReassignSlot(e.target.value, slot.id)
                      }}
                      aria-label={`Assign existing wall to ${slot.label}`}
                      className="max-w-[70px] rounded-lg border border-[#DFD7CA] bg-white px-1 py-1 text-[10px]"
                    >
                      <option value="">Assign…</option>
                      {roomWalls.map((rw) => (
                        <option key={rw.id} value={rw.id}>
                          {rw.wallName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="lg:col-span-4 rounded-xl border border-[#EDE6DA] bg-[#FAF8F5] p-2.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#7D766B]">
            3D Room Proportions (m)
          </p>
          <div className="mt-1.5 grid grid-cols-3 gap-2 text-[10px]">
            <label className="text-[#5D574F]">
              Width
              <input
                type="number"
                step="0.2"
                min="2"
                max="12"
                value={roomWidthM}
                onChange={(e) =>
                  onDimensionsChange({ roomWidthM: Math.max(2, Number(e.target.value)) })
                }
                className="mt-0.5 w-full rounded border border-[#DFD7CA] bg-white px-1.5 py-1 text-xs font-semibold text-[#1C1B19]"
              />
            </label>
            <label className="text-[#5D574F]">
              Depth
              <input
                type="number"
                step="0.2"
                min="2"
                max="12"
                value={roomDepthM}
                onChange={(e) =>
                  onDimensionsChange({ roomDepthM: Math.max(2, Number(e.target.value)) })
                }
                className="mt-0.5 w-full rounded border border-[#DFD7CA] bg-white px-1.5 py-1 text-xs font-semibold text-[#1C1B19]"
              />
            </label>
            <label className="text-[#5D574F]">
              Height
              <input
                type="number"
                step="0.1"
                min="2"
                max="6"
                value={roomHeightM}
                onChange={(e) =>
                  onDimensionsChange({ roomHeightM: Math.max(2, Number(e.target.value)) })
                }
                className="mt-0.5 w-full rounded border border-[#DFD7CA] bg-white px-1.5 py-1 text-xs font-semibold text-[#1C1B19]"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  )
}
