export type Solid = { x: number; z: number; w: number; d?: number; turn?: number; top: number; tall?: number; drop?: number }

export const STEP = 0.5
const STEP_IN_AIR = 0.25
const STEP_FROM_BOAT = 0.95
export const GRAVITY = 22
export const JUMP = 7.4
const HIGHEST_JUMP = 13
const TAP_SECONDS = 0.16
const CHARGE_SECONDS = 0.85
export const chargeOf = (held: number) => Math.min(1, Math.max(0, (held - TAP_SECONDS) / CHARGE_SECONDS))
export const leap = (power: number) => JUMP + (HIGHEST_JUMP - JUMP) * power
export const DECK = 0.06
const BODY = 0.4
const EDGE = 0.12
const WADE = -0.3
const SEA_FROM_SHORE = 0.9

export const SOLIDS: Solid[] = []
const add = (solid: Solid) => {
  SOLIDS.push(solid)
  return solid
}
export const block = (x: number, z: number, w: number, top = Infinity, tall?: number) => add({ x, z, w, top, tall })
export const blockBox = (x: number, z: number, w: number, d: number, turn = 0, top = Infinity, tall?: number, drop?: number) => add({ x, z, w, d, turn, top, tall, drop })

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const shoreZ = (x: number) => -9 + Math.sin(x * 0.13) * 1.1 + Math.sin(x * 0.37 + 1) * 0.35

export function groundHeight(x: number, z: number) {
  const into = shoreZ(x) + 1.4 - z
  const away = Math.abs(x)
  return (
    (into > 0 ? -into * 0.16 : 0) +
    smooth(12, 17, z) * 0.9 +
    smooth(24, 56, z) * (8.6 + Math.sin(x * 0.06 + 0.8) * 1.6 + Math.sin(x * 0.15) * 0.7) +
    smooth(60, 170, z) * 7 +
    smooth(44, 53, away) * smooth(10.5, 21, z + Math.sin(x * 0.11) * 1.5) * 6.6 +
    Math.sin(x * 0.7 + z * 0.3) * 0.02
  )
}

function local(solid: Solid, x: number, z: number) {
  const dx = x - solid.x
  const dz = z - solid.z
  const cos = Math.cos(solid.turn ?? 0)
  const sin = Math.sin(solid.turn ?? 0)
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos }
}

export function covers(solid: Solid, x: number, z: number, grow = 0) {
  const at = local(solid, x, z)
  return solid.d === undefined ? Math.hypot(at.x, at.z) < solid.w + grow : Math.abs(at.x) < solid.w / 2 + grow && Math.abs(at.z) < solid.d / 2 + grow
}

const topAt = (solid: Solid, x: number, z: number) => solid.drop && solid.d ? solid.top - solid.drop * Math.min(Math.abs(local(solid, x, z).z), solid.d / 2) : solid.top

export function perch(x: number, z: number, feet = Infinity, step = STEP): number | undefined {
  let best: number | undefined
  for (const solid of SOLIDS) {
    if (solid.top === Infinity || !covers(solid, x, z, EDGE)) continue
    const top = topAt(solid, x, z)
    if (top <= feet + step && top > (best ?? -Infinity)) best = top
  }
  return best
}

export const atSea = (x: number, z: number) => z < shoreZ(x) - SEA_FROM_SHORE

export type Feet = { y: number; airborne: boolean; afloat: boolean }
const stepOf = ({ airborne, afloat }: Feet) => (afloat ? STEP_FROM_BOAT : airborne ? STEP_IN_AIR : STEP)

export function footing(x: number, z: number, feet?: Feet): { y: number; afloat: boolean } {
  const on = feet ? perch(x, z, feet.y, stepOf(feet)) : perch(x, z)
  const ground = groundHeight(x, z)
  if (on !== undefined && on > ground) return { y: on, afloat: false }
  return atSea(x, z) ? { y: DECK, afloat: true } : { y: Math.max(ground, WADE), afloat: false }
}

export function pushOut(at: { x: number; z: number }, feet: Feet) {
  for (const solid of SOLIDS) {
    if (!covers(solid, at.x, at.z, BODY) || topAt(solid, at.x, at.z) <= feet.y + stepOf(feet)) continue
    const inside = local(solid, at.x, at.z)
    if (solid.d === undefined) {
      const distance = Math.hypot(inside.x, inside.z) || 0.01
      const gap = (solid.w + BODY) / distance
      inside.x *= gap
      inside.z *= gap
    } else {
      const spareX = solid.w / 2 + BODY - Math.abs(inside.x)
      const spareZ = solid.d / 2 + BODY - Math.abs(inside.z)
      if (spareX < spareZ) inside.x += Math.sign(inside.x || 1) * spareX
      else inside.z += Math.sign(inside.z || 1) * spareZ
    }
    const cos = Math.cos(solid.turn ?? 0)
    const sin = Math.sin(solid.turn ?? 0)
    at.x = solid.x + inside.x * cos + inside.z * sin
    at.z = solid.z - inside.x * sin + inside.z * cos
  }
}

type Point = { x: number; y: number; z: number }
export function blocking(from: Point, to: Point, steps = 24): Solid[] {
  const span = Math.hypot(to.x - from.x, to.z - from.z)
  return SOLIDS.filter((solid) => {
    const height = solid.tall ?? (solid.top < Infinity ? solid.top : -Infinity)
    if (Math.hypot(solid.x - from.x, solid.z - from.z) > span + solid.w + (solid.d ?? 0)) return false
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      if (from.y + (to.y - from.y) * t < height && covers(solid, from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, 0.3)) return true
    }
    return false
  })
}
