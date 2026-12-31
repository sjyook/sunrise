import * as THREE from 'three'
import { ANIMALS, CAT, CLOTHES, FURS, NET, type EmoteId, type Look } from '../shared.ts'
import { faceTexture, markingTexture, mouthTexture } from './face.ts'
import { ball, box, cylinder, lathe, merge, part, ring, taper } from './geometry.ts'

const STYLE = {
  head: [1.08, 1.04, 1.04] as const,
  headY: 1.06,
  body: [1.12, 0.94, 1.08] as const,
  legs: 0.86,
  limb: 1.24,
}

export const rim = { value: new THREE.Color('#ffb27a') }

function felted(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = rim
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRim;
        varying vec3 vLocal;
        float feltHash(vec3 p) { return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 45.164))) * 43758.5453); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= 0.87 + 0.12 * feltHash(vLocal * 330.0) + 0.1 * feltHash(vLocal * vec3(110.0, 340.0, 110.0));`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float rimAmount = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.0);
        outgoingLight += uRim * rimAmount * (0.4 + 0.6 * saturate(normal.y + 0.4)) * 0.55;
        #include <opaque_fragment>`,
      )
  }
  material.customProgramCacheKey = () => 'felt'
  return material
}

const material = felted(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))

const decals = new Map<THREE.Texture, THREE.Material>()
function decal(map: THREE.Texture) {
  let found = decals.get(map)
  if (!found) {
    found = felted(new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }))
    decals.set(map, found)
  }
  return found
}

const HEAD: [number, number, number] = [0.46, 0.4, 0.42]
const DARK = '#352a38'
const INK_BEAD = '#4a3040'
const PINK = '#ff9c9c'

const shade = (hex: string, amount: number) => {
  const color = new THREE.Color(hex)
  return `#${(amount > 0 ? color.lerp(new THREE.Color('#ffffff'), amount) : color.lerp(new THREE.Color('#3a1f30'), -amount)).getHexString()}`
}

type Ellipsoid = { p: [number, number, number]; s: [number, number, number] }
const MUZZLES: Record<string, Ellipsoid & { color: (fur: string) => string }> = {
  rat: { p: [0, -0.13, 0.335], s: [0.13, 0.095, 0.115], color: () => '#fbf6f6' },
  ox: { p: [0, -0.15, 0.3], s: [0.25, 0.155, 0.165], color: () => '#ffc4b8' },
  tiger: { p: [0, -0.13, 0.32], s: [0.18, 0.115, 0.12], color: () => '#fff9f0' },
  rabbit: { p: [0, -0.13, 0.335], s: [0.125, 0.085, 0.095], color: () => '#ffffff' },
  dragon: { p: [0, -0.13, 0.32], s: [0.23, 0.13, 0.175], color: (fur) => shade(fur, 0.35) },
  horse: { p: [0, -0.17, 0.3], s: [0.2, 0.165, 0.2], color: (fur) => shade(fur, 0.5) },
  sheep: { p: [0, -0.13, 0.335], s: [0.12, 0.08, 0.09], color: () => '#fff0e2' },
  monkey: { p: [0, -0.14, 0.31], s: [0.22, 0.135, 0.12], color: () => '#ffe8d4' },
  dog: { p: [0, -0.13, 0.32], s: [0.18, 0.125, 0.145], color: () => '#fffaf2' },
  cat: { p: [0, -0.13, 0.33], s: [0.14, 0.09, 0.1], color: () => '#fffaf2' },
}

const idOf = (animal: number) => (animal === CAT ? 'cat' : ANIMALS[animal].id)
const sides = [-1, 1] as const

function headParts(id: string, fur: string): THREE.BufferGeometry[] {
  const deep = shade(fur, -0.28)
  const base = id === 'sheep' ? '#ffe3cb' : fur
  const parts = [part(new THREE.SphereGeometry(1, 40, 28), base, { s: HEAD })]
  const muzzle = MUZZLES[id]
  if (muzzle) parts.push(part(new THREE.SphereGeometry(1, 28, 20), muzzle.color(fur), muzzle))
  const nose = (color: string, w: number, h = w * 0.72) => {
    const { p, s } = muzzle
    parts.push(ball(color, [0, p[1] + s[1] * 0.62, p[2] + s[2] * 0.82], [w, h, w * 0.7]))
  }
  const nostrils = (color: string, gap: number) => {
    const { p, s } = muzzle
    for (const x of sides) parts.push(ball(color, [x * gap, p[1] + s[1] * 0.45, p[2] + s[2] * 0.86], [0.022, 0.028, 0.02]))
  }
  const teeth = () => parts.push(box('#ffffff', [0, -0.212, 0.392], [0.058, 0.045, 0.02]))

  if (id === 'rat') {
    for (const x of sides) {
      parts.push(ball(fur, [x * 0.35, 0.31, -0.03], [0.205, 0.205, 0.055], [0, x * 0.25, 0]))
      parts.push(ball(PINK, [x * 0.355, 0.305, 0.006], [0.145, 0.145, 0.04], [0, x * 0.25, 0]))
      for (const y of [0, 1]) parts.push(taper(shade(fur, -0.4), [[x * 0.1, -0.12 - y * 0.03, 0.4], [x * 0.26, -0.11 - y * 0.05, 0.4], [x * 0.38, -0.09 - y * 0.09, 0.34]], 0.006, 0.004, 8))
    }
    nose('#ff8b95', 0.042)
    teeth()
  } else if (id === 'ox') {
    for (const x of sides) {
      parts.push(ball(fur, [x * 0.5, 0.1, -0.02], [0.17, 0.085, 0.06], [0, 0, -x * 0.25]))
      parts.push(ball(PINK, [x * 0.51, 0.095, 0.022], [0.11, 0.05, 0.035], [0, 0, -x * 0.25]))
      parts.push(taper('#fff0cf', [[x * 0.22, 0.32, 0], [x * 0.37, 0.4, 0.01], [x * 0.37, 0.56, 0.05]], 0.068, 0.022))
    }
    nostrils('#a8525c', 0.095)
    for (const x of [-0.05, 0.03, 0.1]) parts.push(ball(deep, [x, 0.39, 0.09], [0.07, 0.09, 0.08], [0.6, 0, x * 4]))
  } else if (id === 'tiger') {
    for (const x of sides) {
      parts.push(ball(fur, [x * 0.31, 0.33, -0.04], [0.135, 0.135, 0.07]))
      parts.push(ball('#fff4e4', [x * 0.31, 0.325, 0.006], [0.082, 0.082, 0.045]))
    }
    nose('#e8707a', 0.052)
  } else if (id === 'rabbit') {
    for (const x of sides) {
      parts.push(ball(fur, [x * 0.17, 0.62, -0.04], [0.1, 0.33, 0.06], [-0.1, 0, -x * 0.14]))
      parts.push(ball(PINK, [x * 0.172, 0.62, 0.004], [0.058, 0.25, 0.04], [-0.1, 0, -x * 0.14]))
    }
    nose('#ff8b95', 0.036)
    teeth()
  } else if (id === 'dragon') {
    const gold = '#ffd05a'
    for (const x of sides) {
      parts.push(taper(gold, [[x * 0.2, 0.32, -0.02], [x * 0.3, 0.5, -0.04], [x * 0.28, 0.68, -0.1]], 0.05, 0.026))
      parts.push(taper(gold, [[x * 0.28, 0.48, -0.04], [x * 0.38, 0.55, -0.02], [x * 0.42, 0.62, 0]], 0.036, 0.02))
      parts.push(ball(shade(fur, -0.12), [x * 0.48, 0.08, -0.08], [0.15, 0.09, 0.035], [0, -x * 0.4, x * 0.5]))
      parts.push(ball(shade(fur, -0.12), [x * 0.47, -0.05, -0.08], [0.11, 0.06, 0.03], [0, -x * 0.4, x * 0.1]))
      parts.push(taper('#ff9a4d', [[x * 0.17, -0.1, 0.42], [x * 0.33, -0.06, 0.47], [x * 0.44, -0.18, 0.42], [x * 0.54, -0.12, 0.34]], 0.018, 0.009))
    }
    for (let i = 0; i < 6; i++) {
      const a = 0.35 + i * 0.34
      parts.push(ball('#ff9a4d', [0, Math.cos(a - 0.5) * 0.41, 0.16 - Math.sin(a) * 0.5 + 0.02], [0.05, 0.1, 0.09], [-a * 0.8, 0, 0]))
    }
    nostrils(shade(fur, -0.5), 0.085)
  } else if (id === 'snake') {
    parts.push(taper('#f2546b', [[0, -0.225, 0.33], [0, -0.25, 0.43], [0, -0.27, 0.48]], 0.017, 0.015, 8))
    for (const x of sides) parts.push(taper('#f2546b', [[0, -0.27, 0.48], [x * 0.02, -0.275, 0.52], [x * 0.045, -0.265, 0.55]], 0.013, 0.007, 6))
    for (const x of sides) parts.push(ball(shade(fur, -0.4), [x * 0.035, -0.075, 0.41], [0.011, 0.014, 0.01]))
  } else if (id === 'horse') {
    const mane = shade(fur, -0.52)
    for (const x of sides) {
      parts.push(ball(fur, [x * 0.21, 0.44, -0.03], [0.075, 0.165, 0.055], [0, 0, -x * 0.16]))
      parts.push(ball('#ffd9c6', [x * 0.212, 0.435, 0.008], [0.042, 0.115, 0.036], [0, 0, -x * 0.16]))
    }
    for (let i = 0; i < 8; i++) {
      const a = -0.35 + i * 0.36
      parts.push(ball(mane, [Math.sin(i * 2) * 0.02, Math.cos(a) * 0.4, -Math.sin(a) * 0.42], [0.1, 0.115, 0.115]))
    }
    parts.push(ball(mane, [0.05, 0.3, 0.3], [0.075, 0.13, 0.05], [-0.7, 0, 0.5]))
    nostrils(shade(fur, -0.5), 0.075)
  } else if (id === 'sheep') {
    for (let i = 0; i < 30; i++) {
      const y = 1 - (i / 30) * 1.45
      const a = i * 2.39996
      const radius = Math.sqrt(1 - y * y)
      const x = Math.cos(a) * radius
      const z = Math.sin(a) * radius
      if (z > 0.3 && y < 0.72) continue
      parts.push(ball(fur, [x * 0.45, y * 0.39 + 0.03, z * 0.41 - 0.02], 0.145))
    }
    for (const x of sides) {
      parts.push(taper('#c99a63', [[x * 0.36, 0.2, 0.06], [x * 0.56, 0.24, -0.02], [x * 0.64, 0.06, 0.02], [x * 0.54, -0.07, 0.12], [x * 0.47, 0.03, 0.18]], 0.08, 0.026, 26))
      parts.push(ball('#ffe3cb', [x * 0.47, -0.12, 0.05], [0.13, 0.06, 0.045], [0, 0, -x * 0.45]))
    }
    nose('#e8857f', 0.032)
  } else if (id === 'monkey') {
    for (const x of sides) {
      parts.push(ball(fur, [x * 0.48, 0.02, -0.02], [0.14, 0.15, 0.055]))
      parts.push(ball('#ffdcc0', [x * 0.485, 0.015, 0.018], [0.092, 0.1, 0.035]))
    }
    nostrils('#a8685a', 0.028)
    for (const x of sides) parts.push(taper(fur, [[0, 0.37, 0.02], [x * 0.05, 0.47, 0.03], [x * 0.12, 0.48, 0.06]], 0.05, 0.02, 10))
  } else if (id === 'rooster') {
    for (const [z, h, y] of [[0.16, 0.1, 0.42], [0.03, 0.135, 0.46], [-0.11, 0.11, 0.43]]) parts.push(ball('#ef4a4a', [0, y, z], [0.055, h, 0.085]))
    parts.push(part(new THREE.ConeGeometry(1, 1, 18), '#ffb52e', { p: [0, -0.06, 0.48], r: [Math.PI / 2 + 0.12, 0, 0], s: [0.105, 0.2, 0.06] }))
    parts.push(part(new THREE.ConeGeometry(1, 1, 18), '#f29a1c', { p: [0, -0.115, 0.45], r: [Math.PI / 2 + 0.3, 0, 0], s: [0.08, 0.13, 0.045] }))
    for (const x of sides) parts.push(ball('#ef4a4a', [x * 0.042, -0.21, 0.37], [0.042, 0.085, 0.036]))
  } else if (id === 'dog') {
    for (const x of sides) parts.push(ball(deep, [x * 0.43, 0.1, 0.02], [0.095, 0.24, 0.12], [0.1, 0, x * 0.32]))
    nose(DARK, 0.062)
  } else if (id === 'pig') {
    for (const x of sides) {
      parts.push(ball(fur, [x * 0.3, 0.35, 0.05], [0.13, 0.16, 0.045], [0.55, x * 0.2, -x * 0.5]))
      parts.push(ball('#ff8f94', [x * 0.3, 0.342, 0.085], [0.08, 0.1, 0.03], [0.55, x * 0.2, -x * 0.5]))
    }
    parts.push(ball('#ff9298', [0, -0.045, 0.41], [0.125, 0.092, 0.075]))
    for (const x of sides) parts.push(ball('#c4525f', [x * 0.043, -0.043, 0.482], [0.02, 0.03, 0.012]))
  } else if (id === 'cat') {
    for (const x of sides) {
      parts.push(part(new THREE.ConeGeometry(0.14, 0.25, 20), fur, { p: [x * 0.28, 0.42, 0], r: [0, 0, -x * 0.32], s: [1, 1, 0.55] }))
      parts.push(part(new THREE.ConeGeometry(0.085, 0.16, 20), PINK, { p: [x * 0.278, 0.41, 0.045], r: [0, 0, -x * 0.32], s: [1, 1, 0.5] }))
    }
    nose('#ff8b95', 0.036)
  }
  for (let i = 0; i < 5; i++) {
    const a = 0.4 + i * 0.13
    parts.push(box(shade(base, -0.4), [0, Math.cos(a) * 0.402, Math.sin(a) * 0.422], [0.034, 0.007, 0.007], [a, 0, 0]))
  }
  return parts
}

function hatParts(hat: number, color: string): THREE.BufferGeometry[] {
  if (hat === 1) {
    const black = '#2c2833'
    return [
      lathe(black, [[0.62, 0.3], [0.56, 0.318], [0.24, 0.335]], 6),
      lathe(black, [[0.56, 0.3], [0.24, 0.32]], 4),
      cylinder(black, [0, 0.47, 0], 0.18, 0.235, 0.3),
      ring('#ff7a45', [0, 0.345, 0], 0.24, 0.016),
    ]
  }
  if (hat === 2) {
    return [
      part(new THREE.CylinderGeometry(0.16, 0.125, 0.15, 6), '#2f2b3d', { p: [0, 0.46, 0.04], r: [0.1, 0, 0] }),
      ring('#ffd05a', [0, 0.4, 0.035], 0.128, 0.014),
      ball('#ef4a4a', [0, 0.56, 0.03], 0.045),
      ...['#ffc53d', '#3a8fd0', '#ef4a4a', '#ffc53d', '#3a8fd0', '#ef4a4a'].map((c, i) => {
        const a = (i / 6) * Math.PI * 2
        return ball(c, [Math.sin(a) * 0.135, 0.47, 0.04 + Math.cos(a) * 0.135], 0.028)
      }),
    ]
  }
  if (hat === 3) {
    const dome = new THREE.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, 1.12)
    return [
      part(dome, color, { p: [0, 0.03, -0.02], s: [0.485, 0.43, 0.45], r: [-0.12, 0, 0] }),
      ring('#fff7ee', [0, 0.205, -0.045], 0.43, 0.052, [Math.PI / 2 - 0.12, 0, 0], [1, 0.94, 1]),
      ball('#fff7ee', [0, 0.5, -0.07], 0.105),
    ]
  }
  if (hat === 4) {
    return [
      part(new THREE.TorusGeometry(0.47, 0.024, 10, 28, Math.PI), '#fff7ee', { p: [0, 0, -0.02], s: [1, 0.93, 1] }),
      ...sides.flatMap((x) => [ball(color, [x * 0.475, -0.03, -0.01], [0.085, 0.145, 0.145])]),
    ]
  }
  if (hat === 5) {
    const petals = ['#ff8fb0', '#fff7ee', '#ffc53d', '#ff7a5c', '#bfa6ea']
    return [
      ring('#5f9c4c', [0, 0.27, -0.02], 0.345, 0.026, [Math.PI / 2 - 0.1, 0, 0]),
      ...Array.from({ length: 11 }, (_, i) => {
        const a = (i / 11) * Math.PI * 2
        const x = Math.sin(a) * 0.36
        const z = Math.cos(a) * 0.36 - 0.02
        const y = 0.28 + Math.cos(a) * 0.035
        const dots = Array.from({ length: 5 }, (_, k) => {
          const b = (k / 5) * Math.PI * 2
          return ball(petals[i % 5], [x + Math.cos(b) * 0.042 * Math.cos(a), y + Math.sin(b) * 0.042, z - Math.cos(b) * 0.042 * Math.sin(a)], 0.034)
        })
        return [...dots, ball(i % 5 === 2 ? '#ff7a5c' : '#ffd05a', [x * 1.07, y, z * 1.07], 0.026)]
      }).flat(),
    ]
  }
  if (hat === 6) {
    return [
      part(new THREE.TorusGeometry(0.465, 0.02, 10, 28, Math.PI), '#ff7a3d', { p: [0, 0, 0.02], s: [1, 0.88, 1] }),
      ball('#ffc53d', [0, 0.62, 0.03], [0.17, 0.17, 0.075]),
      ...Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2
        return part(new THREE.ConeGeometry(0.042, 0.105, 8), '#ff7a3d', { p: [Math.sin(a) * 0.225, 0.62 + Math.cos(a) * 0.225, 0.03], r: [0, 0, -a] })
      }),
      ...sides.flatMap((x) => [ball(INK_BEAD, [x * 0.055, 0.635, 0.1], 0.016), ball('#ff8f7a', [x * 0.1, 0.6, 0.088], [0.024, 0.016, 0.012])]),
    ]
  }
  if (hat === 7) {
    return [
      part(new THREE.ConeGeometry(0.2, 0.48, 24), color, { p: [0, 0.6, 0.02], r: [0.06, 0, -0.08] }),
      ring('#fff7ee', [0, 0.375, 0.005], 0.19, 0.032),
      ...[0, 1, 2, 3, 4, 5].map((i) => {
        const a = i * 2.2
        const h = i * 0.05
        const r = 0.17 - h * 0.42
        return ball(['#ffc53d', '#fff7ee', '#8cc7f0'][i % 3], [Math.sin(a) * r + h * 0.08, 0.46 + h, Math.cos(a) * r + 0.02], 0.026)
      }),
      ball('#fff7ee', [0.02, 0.85, 0.035], 0.062),
    ]
  }
  return []
}

const PROFILE: [number, number][] = [[0.02, 0.2], [0.17, 0.225], [0.262, 0.32], [0.268, 0.43], [0.236, 0.57], [0.18, 0.7], [0.1, 0.79]]
const inflate = (from: number, to: number, grow: number) =>
  Array.from({ length: 7 }, (_, i) => {
    const y = from + ((to - from) * i) / 6
    const next = PROFILE.findIndex(([, py]) => py >= y)
    const [r1, y1] = PROFILE[Math.max(1, next)]
    const [r0, y0] = PROFILE[Math.max(1, next) - 1]
    return [r0 + ((r1 - r0) * (y - y0)) / (y1 - y0) + grow, y] as [number, number]
  })

const SAEKDONG = ['#ee4f4b', '#ffc53d', '#3a8fd0', '#fff7ee', '#2fa58c']

type Dress = { torso: THREE.BufferGeometry[]; sleeve: THREE.BufferGeometry[]; leg: string; shoe: string }

function collar(color = '#ffffff') {
  return sides.map((x) => box(color, [x * 0.052, 0.665, 0.198], [0.032, 0.2, 0.02], [-0.42, 0, -x * 0.5]))
}

function ribbon(color: string) {
  return [
    box(color, [0.045, 0.43, 0.283], [0.045, 0.25, 0.012], [-0.05, 0.1, 0.08]),
    box(color, [-0.03, 0.46, 0.283], [0.042, 0.19, 0.012], [-0.05, -0.1, -0.12]),
    ball(color, [0.075, 0.572, 0.262], [0.075, 0.032, 0.022], [0, 0.3, 0.25]),
  ]
}

function dress(outfit: number, color: string, fur: string): Dress {
  const bare: Dress = { torso: [ball(shade(fur, 0.55), [0, 0.44, 0.07], [0.19, 0.22, 0.215])], sleeve: [], leg: fur, shoe: fur }
  const plain = (c: string, r0 = 0.082, r1 = 0.092) => [taper(c, [[0, 0, 0], [0, -0.1, 0], [0, -0.19, 0]], r0, r1, 8)]
  if (outfit === 1) {
    return {
      torso: [lathe(color, inflate(0.43, 0.77, 0.022)), ring(shade(color, -0.15), [0, 0.435, 0], 0.284, 0.014), lathe('#f3eefb', inflate(0.215, 0.45, 0.02)), ...collar(), ...ribbon(shade(color, 0.72))],
      sleeve: [
        ...plain(color, 0.08, 0.088),
        ...SAEKDONG.map((c, i) => cylinder(c, [0, -0.075 - i * 0.031, 0], 0.092 + i * 0.004, 0.096 + i * 0.004, 0.032)),
      ],
      leg: '#f3eefb',
      shoe: '#fff7ee',
    }
  }
  if (outfit === 2) {
    return {
      torso: [
        lathe(color, [[0.4, 0.07], [0.395, 0.1], [0.375, 0.24], [0.33, 0.4], [0.272, 0.55], [0.24, 0.6]]),
        ring(shade(color, 0.6), [0, 0.105, 0], 0.4, 0.016),
        lathe('#fff3cf', inflate(0.55, 0.77, 0.026)),
        ...collar(),
        ...ribbon(shade(color, -0.12)),
      ],
      sleeve: [...plain('#fff3cf'), cylinder(color, [0, -0.2, 0], 0.095, 0.1, 0.04)],
      leg: '#fff7ee',
      shoe: shade(color, 0.3),
    }
  }
  if (outfit === 5) {
    return {
      torso: [
        lathe(shade(color, -0.12), inflate(0.215, 0.72, 0.03)),
        ...[0.2, 0.3, 0.405, 0.51, 0.61].map((y, i) => ball(color, [0, y + 0.03, 0], [[0.305, 0.325, 0.32, 0.292, 0.25][i], 0.078, [0.3, 0.32, 0.312, 0.284, 0.245][i]])),
        ring(shade(color, -0.18), [0, 0.7, 0], 0.17, 0.062),
        box('#fff7ee', [0, 0.42, 0.312], [0.018, 0.42, 0.02], [0.03, 0, 0]),
      ],
      sleeve: [-0.02, -0.085, -0.15].map((y) => ball(color, [0, y, 0], [0.105, 0.052, 0.105])).concat(plain(color, 0.09, 0.085)),
      leg: '#3b3f56',
      shoe: '#fff7ee',
    }
  }
  if (outfit === 3) {
    return {
      torso: [
        lathe(color, [[0.345, 0.12], [0.342, 0.15], [0.325, 0.28], [0.3, 0.43], [0.262, 0.57], [0.205, 0.7], [0.13, 0.775]]),
        ring(shade(color, -0.18), [0, 0.13, 0], 0.343, 0.014),
        box(shade(color, -0.18), [0.06, 0.3, 0.325], [0.014, 0.33, 0.014], [0.09, 0.15, 0]),
        ...collar(),
        ...ribbon('#fff7ee'),
      ],
      sleeve: [...plain(color, 0.085, 0.108), cylinder('#fff7ee', [0, -0.2, 0], 0.108, 0.112, 0.03)],
      leg: '#f3eefb',
      shoe: '#fff7ee',
    }
  }
  if (outfit === 4) {
    const trim = '#fffaf2'
    return {
      torso: [
        lathe('#fff3cf', inflate(0.4, 0.77, 0.014)),
        lathe('#f3eefb', inflate(0.215, 0.45, 0.018)),
        lathe(color, inflate(0.38, 0.73, 0.04)),
        ...Array.from({ length: 18 }, (_, i) => ball(trim, [Math.sin((i / 18) * 6.2832) * 0.3, 0.375, Math.cos((i / 18) * 6.2832) * 0.3], 0.044)),
        ...Array.from({ length: 5 }, (_, i) => ball(trim, [0, 0.43 + i * 0.058, 0.318 - i * i * 0.0065], 0.04)),
        ring(trim, [0, 0.735, 0], 0.168, 0.05),
        ball('#ffc53d', [0.075, 0.56, 0.272], 0.024),
        ball('#ffc53d', [0.08, 0.47, 0.292], 0.024),
      ],
      sleeve: [...plain('#fff3cf', 0.082, 0.096), cylinder(color, [0, -0.2, 0], 0.099, 0.103, 0.035)],
      leg: '#f3eefb',
      shoe: shade(color, 0.3),
    }
  }
  if (outfit === 6) {
    const radiusAt = (y: number) => inflate(y, y + 0.001, 0.036)[0][0]
    const dots = [0.42, 0.56].flatMap((y, row) =>
      Array.from({ length: 14 }, (_, i) => {
        const a = ((i + row * 0.5) / 14) * Math.PI * 2
        const r = radiusAt(y)
        return box('#fff7ee', [Math.sin(a) * r, y, Math.cos(a) * r], [0.042, 0.042, 0.012], [0, a, Math.PI / 4])
      }),
    )
    return {
      torso: [
        lathe(color, inflate(0.29, 0.74, 0.034)), lathe('#4f6596', inflate(0.215, 0.33, 0.016)),
        ring('#fff7ee', [0, 0.49, 0], radiusAt(0.49) + 0.002, 0.012), ring('#fff7ee', [0, 0.35, 0], radiusAt(0.35) + 0.002, 0.012),
        ring(shade(color, -0.12), [0, 0.295, 0], 0.282, 0.028), ring(shade(color, -0.12), [0, 0.735, 0], 0.158, 0.05), ...dots,
      ],
      sleeve: [...plain(color, 0.09, 0.094), ring('#fff7ee', [0, -0.1, 0], 0.094, 0.01), ring(shade(color, -0.12), [0, -0.2, 0], 0.082, 0.024)],
      leg: '#4f6596',
      shoe: '#b9754a',
    }
  }
  if (outfit === 7) {
    return {
      torso: [
        lathe(color, inflate(0.29, 0.75, 0.04)), lathe('#3b3f56', inflate(0.215, 0.33, 0.016)),
        ring(shade(color, -0.15), [0, 0.295, 0], 0.288, 0.026),
        ball(shade(color, -0.08), [0, 0.7, -0.165], [0.2, 0.125, 0.115], [0.35, 0, 0]),
        ring(shade(color, -0.08), [0, 0.725, 0.005], 0.17, 0.056, [Math.PI / 2 + 0.12, 0, 0]),
        ball(shade(color, -0.13), [0, 0.4, 0.268], [0.145, 0.075, 0.05]),
        ...sides.flatMap((x) => [cylinder('#fff7ee', [x * 0.06, 0.61, 0.258], 0.009, 0.009, 0.15, [-0.3, 0, x * 0.1]), ball('#fff7ee', [x * 0.068, 0.535, 0.284], 0.018)]),
      ],
      sleeve: [...plain(color, 0.092, 0.096), ring(shade(color, -0.15), [0, -0.2, 0], 0.084, 0.024)],
      leg: '#3b3f56',
      shoe: '#fff7ee',
    }
  }
  if (outfit === 8) {
    const cream = '#fff7ee'
    return {
      torso: [
        lathe(cream, inflate(0.4, 0.76, 0.018)),
        ...[0.5, 0.58, 0.66].map((y) => ring('#ff8f7a', [0, y, 0], inflate(y, y + 0.001, 0.016)[0][0], 0.011)),
        lathe(color, inflate(0.215, 0.47, 0.036)),
        ball(color, [0, 0.53, 0.205], [0.15, 0.115, 0.075]),
        ball(shade(color, -0.15), [0, 0.51, 0.274], [0.07, 0.05, 0.014]),
        ...sides.flatMap((x) => [
          taper(color, [[x * 0.11, 0.6, 0.235], [x * 0.135, 0.735, 0.09], [x * 0.11, 0.63, -0.2], [x * 0.09, 0.46, -0.3]], 0.026, 0.026, 14),
          ball('#ffc53d', [x * 0.108, 0.59, 0.262], 0.024),
        ]),
      ],
      sleeve: [...plain(cream), ring('#ff8f7a', [0, -0.09, 0], 0.088, 0.011), ring('#ff8f7a', [0, -0.16, 0], 0.091, 0.011)],
      leg: color,
      shoe: '#b9754a',
    }
  }
  return bare
}

const BELLY: Record<string, string> = { dragon: '#fdf0c4', snake: '#fbf3c8' }

function tailParts(id: string, fur: string): THREE.BufferGeometry[] {
  const deep = shade(fur, -0.35)
  switch (id) {
    case 'rat':
      return [taper(PINK, [[0, 0, 0], [0, -0.1, -0.16], [0.1, -0.04, -0.34], [0.05, 0.1, -0.46], [-0.06, 0.2, -0.44]], 0.032, 0.012, 26)]
    case 'ox':
      return [taper(fur, [[0, 0, 0], [0.03, -0.02, -0.12], [0.08, -0.16, -0.17]], 0.032, 0.022), ball(deep, [0.09, -0.21, -0.17], [0.05, 0.08, 0.05])]
    case 'tiger':
    case 'cat': {
      const points: [number, number, number][] = [[0, 0, 0], [0.02, -0.03, -0.16], [0.08, 0.06, -0.3], [0.1, 0.24, -0.33], [0.05, 0.36, -0.3]]
      const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
      const stripes = [0.35, 0.55, 0.75, 0.93].map((t) => {
        const at = curve.getPointAt(t)
        return ball(id === 'cat' ? '#7a5648' : '#3d2c35', [at.x, at.y, at.z], t > 0.9 ? 0.058 : [0.054, 0.03, 0.054])
      })
      return [taper(fur, points, 0.05, 0.044, 24), ...stripes]
    }
    case 'rabbit':
      return [ball('#ffffff', [0, 0.01, -0.05], 0.095)]
    case 'dragon':
      return [
        taper(fur, [[0, 0.02, 0.06], [0, -0.13, -0.16], [0.1, -0.19, -0.38], [0.22, -0.08, -0.5], [0.24, 0.06, -0.48]], 0.14, 0.03, 26),
        ...[0, 1, 2].map((i) => ball('#ff9a4d', [0.24 + (i - 1) * 0.05, 0.12 + (i === 1 ? 0.05 : 0), -0.47], [0.036, 0.09, 0.036], [0, 0, -(i - 1) * 0.5])),
      ]
    case 'snake':
      return [taper(fur, [[0, 0.02, 0.06], [0, -0.17, -0.14], [0.16, -0.24, -0.36], [0.42, -0.25, -0.3], [0.52, -0.22, -0.06], [0.42, -0.12, 0.06]], 0.13, 0.024, 34)]
    case 'horse':
      return [-1, 0, 1].map((x) => taper(shade(fur, -0.52), [[0, 0.02, 0], [x * 0.03, 0.05, -0.12], [x * 0.06, -0.1, -0.2], [x * 0.05, -0.24, -0.18]], 0.045, 0.018))
    case 'sheep':
      return [ball(fur, [0, 0.01, -0.06], 0.085)]
    case 'monkey':
      return [taper(fur, [[0, 0, 0], [0, -0.09, -0.16], [0.08, 0, -0.32], [0.12, 0.17, -0.34], [0.07, 0.24, -0.26], [0.03, 0.17, -0.24]], 0.036, 0.026, 30)]
    case 'rooster':
      return ['#2fa58c', '#ef4a4a', '#ffb52e', '#3a66c4', '#2fa58c'].map((c, i) => taper(c, [[0, 0, 0], [(i - 2) * 0.05, 0.16, -0.13], [(i - 2) * 0.105, 0.24 - Math.abs(i - 2) * 0.03, -0.27], [(i - 2) * 0.13, 0.13 - Math.abs(i - 2) * 0.03, -0.36]], 0.045, 0.024, 14))
    case 'dog':
      return [taper(fur, [[0, 0, 0], [0, 0.07, -0.1], [0.04, 0.19, -0.1], [0.06, 0.2, 0]], 0.055, 0.035, 18)]
    case 'pig':
      return [taper('#ff8f94', [[0, 0, 0], [0.05, 0.02, -0.05], [0, 0.07, -0.08], [-0.05, 0.02, -0.11], [0, -0.03, -0.14], [0.04, 0.02, -0.17]], 0.02, 0.012, 30)]
    default:
      return []
  }
}

const patchOf = (p: number, t0: number, t1: number) => new THREE.SphereGeometry(1, 28, 20, Math.PI / 2 - p, p * 2, t0, t1 - t0)

export type Pose = { time: number; dt: number; speed: number; emote: EmoteId | null; since: number; petted: boolean; swung: number; airborne: boolean; landed: number; tooted: number; charge: number; hurt: number; holding: boolean }
export type Character = ReturnType<typeof createCharacter>

export function createPouch() {
  const pouch = new THREE.Mesh(
    merge([
      lathe('#ee4f4b', [[0.001, -0.17], [0.15, -0.16], [0.215, -0.04], [0.17, 0.08], [0.062, 0.14], [0.08, 0.18], [0.15, 0.27]], 24),
      lathe('#c93a3e', [[0.15, 0.27], [0.08, 0.2], [0.001, 0.17]]),
      ring('#ffd05a', [0, 0.14, 0], 0.07, 0.02),
      ...sides.flatMap((z) => [ball('#ffd05a', [0, -0.03, z * 0.195], [0.085, 0.085, 0.03]), ball('#ee4f4b', [0, -0.03, z * 0.222], [0.03, 0.03, 0.012])]),
      ...sides.flatMap((x) => [taper('#ffd05a', [[x * 0.06, 0.14, 0.05], [x * 0.17, 0.12, 0.13], [x * 0.2, 0.02, 0.17]], 0.012, 0.012, 8), ball('#ffd05a', [x * 0.2, 0, 0.17], [0.028, 0.045, 0.028])]),
    ]),
    material,
  )
  pouch.castShadow = true
  return pouch
}

function propParts(prop: number, color: string): THREE.BufferGeometry[] {
  const wool = shade(color, 0.18)
  if (prop === 1) {
    return [
      ring(wool, [0, 0.725, 0.01], 0.185, 0.07, [Math.PI / 2, 0, 0], [1.1, 1.05, 1]),
      box(wool, [0.12, 0.56, 0.285], [0.105, 0.27, 0.035], [-0.12, 0.25, 0.08]),
      box('#fff7ee', [0.13, 0.45, 0.307], [0.107, 0.035, 0.036], [-0.12, 0.25, 0.08]),
    ]
  }
  if (prop === 2) {
    return [
      ball('#ee4f4b', [-0.235, 0.33, 0.2], [0.09, 0.085, 0.055], [0, -0.7, 0]),
      ring('#ffd05a', [-0.235, 0.405, 0.2], 0.035, 0.013),
      ball('#ffd05a', [-0.268, 0.33, 0.246], [0.034, 0.034, 0.014], [0, -0.7, 0]),
      taper('#ffd05a', [[-0.235, 0.25, 0.2], [-0.24, 0.2, 0.22], [-0.24, 0.16, 0.21]], 0.012, 0.02, 8),
    ]
  }
  if (prop === 4) {
    return [
      ...sides.map((x) => ball(shade(color, -0.1), [x * 0.075, 0.668, 0.225], [0.075, 0.052, 0.03], [0, x * 0.3, x * 0.2])),
      ball(shade(color, 0.3), [0, 0.668, 0.24], [0.028, 0.034, 0.026]),
    ]
  }
  return []
}

const SKEWER = () => [
  cylinder('#e8c48a', [0, -0.3, 0.2], 0.01, 0.01, 0.56, [Math.PI / 2, 0, 0]),
  ...[0.24, 0.34, 0.44].map((z, i) => ball(i % 2 ? '#fff0d0' : '#e9b56c', [0, -0.3, z], [0.075, 0.05, 0.05], [0, 0, i])),
]

const NET_PARTS = () => [
  cylinder('#c98d4e', [0, -0.27, 0.33], 0.019, 0.022, 0.86, [Math.PI / 2, 0, 0]),
  cylinder('#ff7f5c', [0, -0.27, -0.03], 0.028, 0.028, 0.16, [Math.PI / 2, 0, 0]),
  ring('#ffc93c', [0, -0.27, 0.95], 0.2, 0.02),
  lathe('#f2f8ff', [[0.195, 0], [0.18, 0.12], [0.11, 0.26], [0.01, 0.31]], 10).translate(0, -0.27, 0.95),
  ring('#bcd6f2', [0, -0.15, 0.95], 0.182, 0.008),
  ring('#bcd6f2', [0, -0.06, 0.95], 0.145, 0.008),
]

const GLASSES = () => [
  ...sides.map((x) => ring('#4a3040', [x * 0.17, 0.02, 0.408], 0.1, 0.013, [0, x * 0.36, 0])),
  cylinder('#4a3040', [0, 0.03, 0.435], 0.012, 0.012, 0.1, [0, 0, Math.PI / 2]),
]

const REST = 0.5
const EMOTE_FACE: Partial<Record<EmoteId, number>> = { pet: 1, clap: 1, jump: 1, dance: 1, bow: 6, wish: 6, gift: 1 }
export const BONK_AT = 0.5
const SWING = { raise: 0.16, end: 0.44 }
const LANDING = 0.14

const STANDING = { lean: 0, y: 0, leg: 0, arm: 0, clasp: -REST, nod: 0 }
const HANDS_UP = { lean: 0.02, y: 0, leg: 0, arm: -1.95, clasp: 0.62, nod: 0.16 }
const KNEELING = { lean: 0.08, y: -0.17, leg: 1.45, arm: -1.75, clasp: 0.62, nod: 0.12 }
const BOWED = { lean: 1.12, y: -0.13, leg: 1.35, arm: -2.35, clasp: 0.18, nod: 0.12 }
const NODDING = { lean: 0.3, y: 0, leg: 0, arm: -1.2, clasp: 0.62, nod: 0.2 }
const BOW: [number, typeof STANDING][] = [
  [0, STANDING], [0.7, HANDS_UP], [1.2, HANDS_UP], [2.1, KNEELING], [2.4, KNEELING], [3.4, BOWED],
  [4.7, BOWED], [5.5, KNEELING], [6.2, HANDS_UP], [6.6, NODDING], [6.9, NODDING], [7.2, STANDING],
]

function bowPose(since: number) {
  const next = Math.max(1, BOW.findIndex(([at]) => at > since))
  const [from, a] = BOW[next - 1]
  const [to, b] = BOW[next]
  const mix = (key: keyof typeof STANDING) => a[key] + (b[key] - a[key]) * THREE.MathUtils.smoothstep(since, from, to)
  return { lean: mix('lean'), y: mix('y'), l0x: mix('leg'), l1x: mix('leg'), a0x: mix('arm'), a1x: mix('arm'), a0z: mix('clasp'), a1z: -mix('clasp'), nod: mix('nod'), tilt: 0 }
}

export function createCharacter(look: Look) {
  const { head: headScale, body: girth, legs: legScale, limb, headY } = STYLE
  const id = idOf(look.animal)
  const fur = FURS[look.fur].hex
  const color = CLOTHES[look.color].hex
  const dark = new THREE.Color(fur).getHSL({ h: 0, s: 0, l: 0 }).l < 0.4 && id !== 'monkey' && id !== 'sheep'
  const outfit = dress(look.outfit, color, fur)
  const geometries: THREE.BufferGeometry[] = []

  const mesh = (geometry: THREE.BufferGeometry, surface: THREE.Material) => {
    geometries.push(geometry)
    const result = new THREE.Mesh(geometry, surface)
    result.receiveShadow = true
    return result
  }
  const solid = (parts: THREE.BufferGeometry[]) => {
    const result = mesh(merge(parts), material)
    result.castShadow = true
    return result
  }

  const legHeight = 0.3 * legScale
  const root = new THREE.Group()
  const body = new THREE.Group()
  const hips = new THREE.Group()
  const upper = new THREE.Group()
  root.add(body)
  body.add(hips)
  hips.add(upper)
  hips.position.y = legHeight
  upper.position.y = -legHeight

  const torso = solid([
    lathe(fur, PROFILE, 18),
    ...(look.outfit === 0 && BELLY[id] ? [ball(BELLY[id], [0, 0.44, 0.075], [0.19, 0.24, 0.215])] : outfit.torso),
    ...propParts(look.prop, color),
  ])
  torso.scale.set(...girth)
  torso.position.y = legHeight - 0.06 - 0.24 * girth[1]
  upper.add(torso)

  const head = new THREE.Group()
  const neck = headY + (legHeight - 0.3) * 0.4 - 0.36
  head.position.y = neck
  upper.add(head)
  const skull = new THREE.Group()
  skull.position.y = 0.36
  skull.scale.set(...headScale)
  head.add(skull)
  const wearing = id === 'sheep' && look.hat === 3 ? hatParts(3, color).map((g) => g.scale(1.12, 1.12, 1.12)) : hatParts(look.hat, color)
  skull.add(solid([...headParts(id, fur), ...wearing, ...(look.prop === 3 ? GLASSES() : [])]))

  const layer = (geometry: THREE.BufferGeometry, map: THREE.Texture, grow: number, order: number, on: Ellipsoid = { p: [0, 0, 0], s: HEAD }) => {
    const result = mesh(geometry, decal(map))
    result.position.set(...on.p)
    result.scale.set(on.s[0] * grow, on.s[1] * grow, on.s[2] * grow)
    result.renderOrder = order
    skull.add(result)
    return result
  }
  const marking = markingTexture(look.animal)
  if (marking) layer(new THREE.SphereGeometry(1, 40, 28), marking, 1.004, 1)
  const muzzle = MUZZLES[id]
  const hasFaceMouth = !muzzle && id !== 'rooster'
  const lipsOnDark = id === 'horse' && dark
  const eyes = layer(patchOf(1.15, 0.75, 2.25), faceTexture(look.face, dark, hasFaceMouth, false), 1.01, 2)
  const lips = muzzle ? layer(patchOf(1.0, 1.05, 2.45), mouthTexture(look.face, lipsOnDark), 1.015, 2, muzzle) : null

  const arms = sides.map((x) => {
    const arm = solid([
      taper(fur, [[0, 0, 0], [0, -0.12, 0], [0, -0.23, 0]], 0.066 * limb, 0.064 * limb, 8),
      ball(fur, [0, -0.25, 0], 0.078 * limb),
      ...outfit.sleeve,
      ...(look.prop === 5 && x === 1 ? SKEWER() : []),
    ])
    arm.position.set(x * 0.2 * girth[0], torso.position.y + 0.675 * girth[1], 0.01)
    upper.add(arm)
    return arm
  })

  const net = look.prop === NET ? solid(NET_PARTS()) : null
  if (net) arms[1].add(net)

  const legs = sides.map((x) => {
    const leg = solid([
      taper(outfit.leg, [[0, 0, 0], [0, -0.1 * legScale, 0], [0, -0.2 * legScale, 0]], 0.098 * limb, 0.086 * limb, 8),
      ball(id === 'rooster' && look.outfit === 0 ? '#ffb52e' : outfit.shoe, [0, -legHeight + 0.062, 0.035], [0.098 * limb, 0.064, 0.135]),
    ])
    leg.position.set(x * 0.118 * girth[0], legHeight, 0)
    body.add(leg)
    return leg
  })

  const tail = solid(tailParts(id, fur))
  tail.position.set(0, torso.position.y + 0.36 * girth[1], -0.22 * girth[2])
  upper.add(tail)

  const seed = Math.random() * 10
  let stride = 0
  let shown = ''
  const now = { a0x: 0, a0z: -REST, a1x: 0, a1z: REST, l0x: 0, l1x: 0, spread: 0, lean: 0, y: 0, nod: 0, tilt: 0, squash: 0, spin: 0, sway: 0, reach: 0, twist: 0 }

  const update = ({ time, dt, speed, emote, since, petted, swung, airborne, landed, tooted, charge, hurt, holding }: Pose) => {
    const t = time + seed
    const breath = Math.sin(t * 2.2)
    const next = { a0x: 0, a0z: -REST - breath * 0.03, a1x: look.prop === 5 ? -0.75 : 0, a1z: REST + breath * 0.03, l0x: 0, l1x: 0, spread: 0, lean: 0, y: 0, nod: 0, tilt: Math.sin(t * 0.9) * 0.035, squash: breath * 0.012, spin: 0, sway: 0, reach: 0, twist: 0 }
    const beat = Math.abs(Math.sin(since * 9))

    if (speed > 0.15) {
      const run = Math.min(1, Math.max(0, speed - 3.6) / 2)
      stride += dt * (5 + speed * 2.2)
      const swing = Math.sin(stride)
      Object.assign(next, { l0x: swing * (0.75 + run * 0.35), l1x: -swing * (0.75 + run * 0.35), a0x: -swing * (0.6 + run * 0.6), a1x: next.a1x + swing * (0.6 + run * 0.6), y: Math.abs(Math.cos(stride)) * (0.05 + run * 0.09), lean: 0.07 + run * 0.2, sway: swing * 0.05 })
    } else if (emote === 'pet') {
      Object.assign(next, { a1x: -2.05 + Math.sin(since * 8) * 0.28, a1z: 0.1 + Math.sin(since * 8) * 0.16, lean: 0.14, tilt: 0.12 })
    } else if (emote === 'clap') {
      Object.assign(next, { a0x: -1.4, a1x: -1.4, a0z: 0.62 - beat * 0.55, a1z: -0.62 + beat * 0.55, y: beat * 0.03, tilt: Math.sin(since * 4.5) * 0.07 })
    } else if (emote === 'jump') {
      const hop = Math.abs(Math.sin(since * 6))
      Object.assign(next, { y: hop * 0.55, a0z: -1.3 - hop * 1.1, a1z: 1.3 + hop * 1.1, spread: hop * 0.35, squash: hop < 0.25 ? -0.1 : 0.05 })
    } else if (emote === 'wave') {
      Object.assign(next, { a1x: 0, a1z: 2.35 + Math.sin(since * 10) * 0.35, tilt: 0.12 })
    } else if (emote === 'bow') {
      Object.assign(next, bowPose(since))
    } else if (emote === 'bonk') {
      const after = since - BONK_AT
      const shake = after < 0 ? 0 : Math.exp(-after * 3.5)
      Object.assign(next, after < -0.12
        ? { a0x: -0.3, a0z: -1.8, reach: 1.1, tilt: 0.1 }
        : { a0x: -0.3, a0z: -2.62, reach: 1.1, tilt: -0.12 - shake * 0.24 * Math.cos(after * 13), nod: 0.1, squash: -shake * 0.12, y: 0 })
    } else if (emote === 'dance') {
      const s = Math.sin(since * 6.5)
      Object.assign(next, { sway: s * 0.16, y: Math.abs(s) * 0.09, a0z: -1.7 - s * 0.8, a1z: 1.7 - s * 0.8, a0x: -0.4, a1x: -0.4, tilt: -s * 0.14, spin: since > 2.5 && since < 3.5 ? (since - 2.5) * Math.PI * 2 : 0 })
    } else if (emote === 'sit') {
      Object.assign(next, { y: -0.17, l0x: -1.45, l1x: -1.45, spread: 0.12, a0x: -0.45, a1x: -0.45 })
    } else if (emote === 'wish') {
      Object.assign(next, { a0x: -1.55, a1x: -1.55, a0z: 0.62, a1z: -0.62, nod: 0.2, lean: 0.06, tilt: 0 })
    } else if (emote === 'gift') {
      Object.assign(next, { a0x: -1.5, a1x: -1.5, a0z: 0.42, a1z: -0.42, lean: 0.26, nod: 0.16, tilt: 0 })
    }
    if (airborne) Object.assign(next, { a0x: -0.3, a1x: -0.3, a0z: -2.1, a1z: 2.1, l0x: -0.75, l1x: 0.35, spread: 0.16, squash: 0.08 })
    else if (landed < LANDING) next.squash = -0.16
    if (airborne && tooted < 0.45) Object.assign(next, { lean: 0.55, l0x: 0.7, l1x: 0.55, squash: 0.16 })
    if (charge > 0 && !airborne) {
      const shiver = charge === 1 ? Math.sin(time * 42) * 0.03 : 0
      Object.assign(next, { a0x: 0.9 * charge, a1x: 0.9 * charge, lean: 0.3 * charge, squash: -0.3 * charge, tilt: shiver, y: 0 })
    }
    const swinging = swung < SWING.end
    if (net) {
      net.visible = swinging || speed > 0.15 || airborne || !emote || emote === 'sit' || emote === 'bonk'
      if (net.visible) Object.assign(next, { a1x: -0.75 + (speed > 0.15 ? Math.sin(stride) * 0.12 : breath * 0.03), a1z: 0.75, twist: 0.75 })
    }
    if (holding) {
      Object.assign(next, { a0x: 0, a1x: 0, a0z: -2.5, a1z: 2.5, reach: 0.9, twist: 0, nod: -0.1 })
      if (net) net.visible = false
    }
    if (swinging) {
      if (net) net.visible = true
      Object.assign(next, swung < SWING.raise ? { a1x: -2.7, a1z: 0.85, twist: 0.35 } : { a1x: 0.2, a1z: 0.5, twist: 0.45 })
      next.lean += swung < SWING.raise ? -0.1 : 0.3
    }
    const dizzy = hurt < 1.4
    if (dizzy) {
      const shake = Math.exp(-hurt * 3.2)
      next.tilt += shake * 0.34 * Math.cos(hurt * 13)
      next.nod += shake * 0.24
      next.squash -= shake * 0.16
    }
    if (petted) Object.assign(next, { squash: -0.05 + Math.sin(time * 8) * 0.025, tilt: Math.sin(time * 5) * 0.1, nod: 0.1 })

    const follow = 1 - Math.exp(-dt * 15)
    const snap = 1 - Math.exp(-dt * 34)
    for (const key of Object.keys(now) as (keyof typeof now)[]) now[key] += (next[key] - now[key]) * (key === 'y' || (swinging && key === 'a1x') ? snap : follow)
    now.spin = next.spin

    arms[0].rotation.set(now.a0x, 0, now.a0z)
    arms[0].scale.y = 1 + now.reach
    arms[1].rotation.set(now.a1x, now.twist, now.a1z)
    arms[1].scale.y = holding ? 1 + now.reach : 1
    legs[0].rotation.set(now.l0x, 0, -now.spread)
    legs[1].rotation.set(now.l1x, 0, now.spread)
    hips.rotation.set(now.lean, 0, now.sway)
    head.rotation.set(now.nod, 0, now.tilt)
    body.position.y = now.y
    body.rotation.y = now.spin
    body.scale.set(1 - now.squash * 0.5, 1 + now.squash, 1 - now.squash * 0.5)
    tail.rotation.y = Math.sin(t * (petted || emote ? 9 : 3)) * (petted ? 0.42 : 0.18)

    const face = petted || holding ? 1 : dizzy || emote === 'bonk' && since > BONK_AT && speed < 0.15 ? 8 : ((emote && speed < 0.15 ? EMOTE_FACE[emote] : undefined) ?? look.face)
    const blink = t % 4.2 < 0.13
    const key = `${face}|${blink}`
    if (key !== shown) {
      shown = key
      eyes.material = decal(faceTexture(face, dark, hasFaceMouth, blink))
      if (lips) lips.material = decal(mouthTexture(face, lipsOnDark))
    }
    return body.position.y
  }

  const dispose = () => {
    root.removeFromParent()
    for (const geometry of geometries) geometry.dispose()
  }
  return { root, update, dispose }
}
