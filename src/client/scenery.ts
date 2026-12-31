import * as THREE from 'three'
import { blocking, type Solid } from './footing.ts'
import { merge, part } from './geometry.ts'
export { groundHeight, shoreZ } from './footing.ts'

export type Vec = [number, number, number]

const CLEARED = 6
const EAVES = 0.65
const cleared = {
  uSpot: { value: Array.from({ length: CLEARED }, () => new THREE.Vector4()) },
  uFade: { value: Array.from({ length: CLEARED }, () => new THREE.Vector3()) },
}
export function clearable<M extends THREE.Material>(material: M): M {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, cleared)
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vSpot;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * vec4(transformed, 1.0)).xz;')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying vec2 vSpot; uniform vec4 uSpot[${CLEARED}]; uniform vec3 uFade[${CLEARED}];
      void main() {
        for (int i = 0; i < ${CLEARED}; i++) {
          if (uFade[i].z <= 0.0) continue;
          vec2 d = vSpot - uSpot[i].xy;
          vec2 q = abs(vec2(d.x * uFade[i].x - d.y * uFade[i].y, d.x * uFade[i].y + d.y * uFade[i].x));
          if (q.x < uSpot[i].z && q.y < uSpot[i].w && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uFade[i].z) discard;
        }`)
  }
  return material
}

const fading = new Map<Solid, number>()
export function clearView(from: THREE.Vector3, to: THREE.Vector3, dt: number) {
  const hiding = new Set(blocking(from, to))
  for (const solid of hiding) if (!fading.has(solid)) fading.set(solid, 0)
  for (const [solid, amount] of fading) {
    const next = Math.min(1, amount + (hiding.has(solid) ? dt : -dt) * 5)
    if (next > 0) fading.set(solid, next)
    else fading.delete(solid)
  }
  const shown = [...fading].sort((a, b) => b[1] - a[1])
  for (let i = 0; i < CLEARED; i++) {
    const [solid, amount] = shown[i] ?? []
    if (!solid) {
      cleared.uFade.value[i].z = 0
      continue
    }
    const { x, z, w, d, turn = 0 } = solid
    cleared.uSpot.value[i].set(x, z, (d === undefined ? w : w / 2) + EAVES, (d === undefined ? w : d / 2) + EAVES)
    cleared.uFade.value[i].set(Math.cos(turn), Math.sin(turn), amount!)
  }
}

export const solidMaterial = clearable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }))
export const glowMaterial = clearable(new THREE.MeshBasicMaterial({ vertexColors: true }))

export function solid(parts: THREE.BufferGeometry[], at: Vec = [0, 0, 0], turn = 0) {
  const mesh = new THREE.Mesh(merge(parts), solidMaterial)
  mesh.position.set(...at)
  mesh.rotation.y = turn
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

export const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

function lumpy(geometry: THREE.BufferGeometry, amount: number, seed: number) {
  const position = geometry.getAttribute('position')
  const v = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i)
    const n = Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 2) + Math.sin(v.z * 4.3 + seed * 3) * 0.6
    v.multiplyScalar(1 + n * amount)
    position.setXYZ(i, v.x, v.y, v.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

export const rock = (color: string, p: Vec, s: Vec, seed: number) => part(lumpy(new THREE.SphereGeometry(1, 18, 12), 0.11, seed), color, { p, s, r: [0, seed, 0] })

export const halos: { sprite: THREE.Sprite; size: number; seed: number }[] = []
let haloTexture: THREE.Texture | null = null
export function halo(at: Vec, size: number, color: string) {
  if (!haloTexture) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const c = canvas.getContext('2d')!
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, 'rgba(255,255,255,.75)')
    g.addColorStop(0.3, 'rgba(255,255,255,.22)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
    haloTexture = new THREE.CanvasTexture(canvas)
  }
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
  sprite.position.set(...at)
  sprite.scale.setScalar(size)
  halos.push({ sprite, size, seed: hash(at[0] * 7 + at[2]) * 10 })
  return sprite
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const mixHex = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`

export const pathX = (z: number) => -4 + Math.sin((z - 24) * 0.16) * 3.6 * smooth(22, 30, z)
