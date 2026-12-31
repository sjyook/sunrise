import * as THREE from 'three'
import { ANIMALS, CAT } from '../shared.ts'

type Ctx = CanvasRenderingContext2D

const INK = '#2a2036'
const textures = new Map<string, THREE.CanvasTexture>()

function paint(key: string, width: number, height: number, draw: (c: Ctx) => void) {
  const cached = textures.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')!
  c.lineCap = 'round'
  c.lineJoin = 'round'
  draw(c)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  textures.set(key, texture)
  return texture
}

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rotation = 0) {
  c.fillStyle = fill
  c.beginPath()
  c.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2)
  c.fill()
}

function line(c: Ctx, points: [number, number][], width: number, color: string) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(...points[0])
  if (points.length === 3) c.quadraticCurveTo(...points[1], ...points[2])
  else points.slice(1).forEach((p) => c.lineTo(...p))
  c.stroke()
}

const EYE = { gap: 122, y: 188, r: 34 }
const LINE = 11

function buttonEye(c: Ctx, x: number, y: number, ring: string | null, scale = 1) {
  const r = EYE.r * scale
  if (ring) oval(c, x, y, r + 7, r + 7, ring)
  oval(c, x, y, r, r, INK)
  c.strokeStyle = '#6a5a7a'
  c.lineWidth = 5
  c.beginPath()
  c.arc(x, y, r * 0.76, 0, Math.PI * 2)
  c.stroke()
  const k = 9 * scale
  line(c, [[x - k, y - k], [x + k, y + k]], 5, '#fff3df')
  line(c, [[x + k, y - k], [x - k, y + k]], 5, '#fff3df')
  oval(c, x - r * 0.42, y - r * 0.5, r * 0.2, r * 0.15, 'rgba(255,255,255,.85)', -0.6)
}

export function faceTexture(face: number, dark: boolean, mouthOnFace: boolean, blink: boolean) {
  return paint(`face|${face}|${dark}|${mouthOnFace}|${blink}`, 640, 384, (c) => {
    const { gap, y, r: rx } = EYE
    const stroke = dark ? '#fff3df' : INK
    const ring = dark ? '#fff3df' : null
    const width = LINE
    const arc = (x: number, bend: number) => line(c, [[x - rx - 6, y], [x, y + bend], [x + rx + 6, y]], width, stroke)
    const blush = face === 6 ? 0.85 : face === 1 ? 0.6 : 0.42
    for (const side of [-1, 1]) {
      const x = 320 + side * gap
      const glow = c.createRadialGradient(x + side * 52, y + 74, 4, x + side * 52, y + 74, 46)
      glow.addColorStop(0, `rgba(255,96,110,${blush})`)
      glow.addColorStop(1, 'rgba(255,96,110,0)')
      c.fillStyle = glow
      c.fillRect(x + side * 52 - 50, y + 24, 100, 100)
      if (blink && ![1, 6, 8].includes(face)) arc(x, 30)
      else if (face === 1) arc(x, -58)
      else if (face === 2) buttonEye(c, x, y, ring, 1.18)
      else if (face === 3 && side === 1) arc(x, -44)
      else if (face === 4) {
        buttonEye(c, x, y, ring)
        c.save()
        c.globalCompositeOperation = 'destination-out'
        c.fillRect(x - 60, y - 80, 120, 80)
        c.restore()
        line(c, [[x - rx - 8, y], [x + rx + 8, y]], width, stroke)
      } else if (face === 5) {
        oval(c, x, y, rx + 22, rx + 26, '#fff')
        oval(c, x, y, rx * 0.62, rx * 0.72, INK)
      } else if (face === 6) arc(x, 44)
      else if (face === 7) {
        buttonEye(c, x, y, ring, 1.1)
        oval(c, x + side * 26, y + 50, 13, 17, '#8fd4ff')
        oval(c, x + side * 22, y + 44, 4, 5, '#fff')
      } else if (face === 8) {
        line(c, [[x + side * 28, y - 26], [x - side * 22, y], [x + side * 28, y + 26]].map(([a, b]) => [a, b]) as [number, number][], width, stroke)
      } else buttonEye(c, x, y, ring)
      if (face === 9) line(c, [[x + side * 36, y - 84], [x - side * 26, y - 62]], width + 3, stroke)
      if (face === 7) line(c, [[x + side * 30, y - 66], [x - side * 20, y - 80]], width, stroke)
    }
    if (mouthOnFace) {
      c.translate(320 - 128, 214)
      mouth(c, face, stroke)
    }
  })
}

function mouth(c: Ctx, face: number, stroke: string) {
  const width = 9
  const open = (w: number, h: number) => {
    c.fillStyle = '#8c2f45'
    c.beginPath()
    c.moveTo(128 - w, 88)
    c.quadraticCurveTo(128, 100, 128 + w, 88)
    c.quadraticCurveTo(128 + w * 0.8, 88 + h, 128, 88 + h)
    c.quadraticCurveTo(128 - w * 0.8, 88 + h, 128 - w, 88)
    c.fill()
    c.save()
    c.clip()
    oval(c, 128, 88 + h, w * 0.7, h * 0.4, '#ff8d93')
    c.restore()
  }
  if (face === 1) open(46, 58)
  else if (face === 2) open(28, 38)
  else if (face === 5) oval(c, 128, 108, 17, 22, '#8c2f45')
  else if (face === 4 || face === 7) {
    line(c, [[100, 104], [114, 90], [128, 104]], width, stroke)
    line(c, [[128, 104], [142, 118], [156, 104]], width, stroke)
  } else if (face === 8) {
    c.fillStyle = '#ff7f88'
    c.beginPath()
    c.roundRect(120, 98, 34, 44, 17)
    c.fill()
    line(c, [[84, 90], [128, 114], [172, 90]], width, stroke)
  } else if (face === 6) line(c, [[108, 98], [128, 112], [148, 98]], width, stroke)
  else if (face === 9) line(c, [[92, 104], [128, 108], [168, 90]], width, stroke)
  else {
    line(c, [[88, 92], [108, 114], [128, 94]], width, stroke)
    line(c, [[128, 94], [148, 114], [168, 92]], width, stroke)
  }
}

export const mouthTexture = (face: number, dark: boolean) =>
  paint(`mouth|${face}|${dark}`, 256, 192, (c) => mouth(c, face, dark ? '#fff3df' : INK))

const MARKINGS: Record<string, (c: Ctx, oval: (lon: number, lat: number, w: number, h: number, color: string, turn?: number) => void) => void> = {
  tiger: (_, o) => {
    o(0, -34, 46, 30, '#fff4e4')
    for (const lat of [66, 52, 40]) o(0, lat, 21 - (lat - 40) * 0.2, 3.2, '#3d2c35')
    for (const s of [-1, 1]) {
      o(s * 72, 8, 17, 3.6, '#3d2c35', s * 0.12)
      o(s * 74, -10, 15, 3.4, '#3d2c35')
      o(s * 70, -27, 13, 3.2, '#3d2c35', -s * 0.12)
      o(s * 140, 30, 22, 4, '#3d2c35')
      o(s * 145, 6, 22, 4, '#3d2c35')
    }
    o(180, 48, 30, 4, '#3d2c35')
  },
  ox: (_, o) => {
    o(0, 40, 13, 34, '#fff4e4')
    o(120, 30, 34, 26, '#fff4e4')
    o(-140, -8, 28, 24, '#fff4e4')
  },
  dog: (_, o) => {
    o(0, -30, 40, 28, '#fff7ee')
    o(27, 12, 22, 24, '#a5673c')
  },
  monkey: (_, o) => {
    o(-21, 6, 27, 27, '#ffdcc0')
    o(21, 6, 27, 27, '#ffdcc0')
    o(0, -26, 44, 30, '#ffdcc0')
  },
  horse: (_, o) => o(0, 24, 9, 46, '#fff4e4'),
  rat: (_, o) => o(0, -36, 44, 30, '#f4eff4'),
  dragon: (_, o) => o(0, -42, 46, 28, '#fdf0c4'),
  snake: (_, o) => {
    o(0, -40, 60, 30, '#fbf3c8')
    for (const lon of [-150, -115, 115, 150, 180]) o(lon, 24, 11, 13, '#5f9c4c')
    o(0, 58, 13, 9, '#5f9c4c')
  },
  sheep: (_, o) => o(0, -4, 58, 58, '#ffe3cb'),
  cat: (_, o) => {
    o(0, -36, 42, 28, '#fff7ee')
    for (const lon of [-13, 0, 13]) o(lon, 52, 3.4, 13, '#7a5648')
    for (const s of [-1, 1]) o(s * 74, -4, 13, 3, '#7a5648')
  },
}

export function markingTexture(animal: number) {
  const id = animal === CAT ? 'cat' : ANIMALS[animal].id
  const draw = MARKINGS[id]
  if (!draw) return null
  return paint(`marking|${id}`, 1024, 512, (c) =>
    draw(c, (lon, lat, w, h, color, turn = 0) => {
      const x = 256 + (lon / 360) * 1024
      const y = 256 - (lat / 180) * 512
      for (const wrap of [-1024, 0, 1024]) oval(c, x + wrap, y, (w / 360) * 1024, (h / 180) * 512, color, turn)
    }),
  )
}
