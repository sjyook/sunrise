import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { block, blockBox } from './footing.ts'
import { ball, box, cylinder, lathe, merge, part, ring, taper } from './geometry.ts'
import { clearable, groundHeight, halo, hash, pathX, rock, solid, solidMaterial, type Vec } from './scenery.ts'
import { lightState } from './sky.ts'

type Parts = THREE.BufferGeometry[]

export const TRACK_Z = 20
const TRACK_Y = 1.12
const STATION_X = 8
const TUNNEL_X = 48
const TRAIN_EVERY = 75

const lampMaterial = clearable(new THREE.MeshBasicMaterial({ vertexColors: true }))

const soft = (color: string, p: Vec, s: Vec, radius: number, segments = 3) => part(new RoundedBoxGeometry(...s, segments, radius), color, { p })

function gable(color: string, p: Vec, [width, height, depth]: Vec) {
  const geometry = new THREE.BoxGeometry(1, 1, 1).toNonIndexed()
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 0) position.setZ(i, position.getZ(i) * 0.04)
  geometry.computeVertexNormals()
  return part(geometry, color, { p: [p[0], p[1] + height / 2, p[2]], s: [width, height, depth] })
}

const snowyRoof = (color: string, p: Vec, [width, height, depth]: Vec) => [
  gable(color, p, [width, height, depth]),
  gable('#f7f9ff', [p[0], p[1] + height * 0.42 + 0.07, p[2]], [width * 1.01, height * 0.58, depth * 0.58]),
]

function place(parts: Parts, x: number, y: number, z: number, turn: number) {
  return merge(parts).rotateY(turn).translate(x, y, z)
}

const WALLS = ['#fff3e2', '#ffe0d2', '#dff0ee', '#f9e6b8', '#e9e2f5', '#ffffff']
const ROOFS = ['#e8674f', '#3f7fc4', '#2f9c95', '#f0913f', '#5a6fb0', '#c9566f']
const pick = (list: string[], n: number) => list[Math.floor(hash(n) * list.length)]

function house(x: number, z: number, seed: number): { walls: THREE.BufferGeometry; lamps: THREE.BufferGeometry } {
  const width = 3.1 + hash(seed) * 1.3
  const depth = 2.7
  const flat = hash(seed + 5) > 0.74
  const height = flat ? 3.1 : 2 + hash(seed + 2) * 0.5
  const front = -depth / 2
  const roof = pick(ROOFS, seed + 4)
  const walls: Parts = [
    box('#a99fae', [0, -1.2, 0], [width + 0.5, 2.5, depth + 0.5]),
    soft(pick(WALLS, seed + 3), [0, height / 2, 0], [width, height, depth], 0.16, 2),
    box('#8a5f4c', [width * 0.3, 0.72, front - 0.03], [0.68, 1.36, 0.08]),
  ]
  const panes: [number, number][] = [[-width * 0.22, 1.15]]
  if (flat) {
    panes.push([-width * 0.22, 2.35], [width * 0.24, 2.35])
    walls.push(
      soft(roof, [0, height + 0.02, 0], [width + 0.3, 0.34, depth + 0.3], 0.14, 2),
      soft('#f7f9ff', [0, height + 0.2, 0], [width + 0.05, 0.16, depth + 0.05], 0.07, 2),
      cylinder(hash(seed + 6) > 0.5 ? '#ffc93d' : '#4f97dd', [width * 0.24, height + 0.62, 0.3], 0.46, 0.5, 0.82),
      ball('#f7f9ff', [width * 0.24, height + 1.02, 0.3], [0.48, 0.16, 0.48]),
    )
  } else {
    walls.push(
      ...snowyRoof(roof, [0, height - 0.04, 0], [width + 0.7, 1.25, depth + 0.9]),
      box('#c98f74', [-width * 0.3, height + 0.95, 0.5], [0.36, 0.95, 0.36]),
      box('#f7f9ff', [-width * 0.3, height + 1.46, 0.5], [0.42, 0.1, 0.42]),
    )
  }
  const lamps: Parts = []
  for (const [px, py] of panes) {
    walls.push(box('#fffaf2', [px, py, front - 0.02], [0.98, 0.84, 0.07]))
    lamps.push(box(hash(seed + px) > 0.2 ? '#ffd27a' : '#8fa3c8', [px, py, front - 0.05], [0.8, 0.66, 0.07]))
    walls.push(box('#fffaf2', [px, py, front - 0.09], [0.06, 0.66, 0.04]))
  }
  const y = groundHeight(x, z - depth / 2) + 0.12
  const turn = (hash(seed + 8) - 0.5) * 0.5
  if (flat) blockBox(x, z, width + 0.3, depth + 0.3, turn, y + height + 0.28)
  else blockBox(x, z, width + 0.5, depth + 0.5, turn, y + height + 1.26, undefined, 2.5 / (depth + 0.9))
  const [sideways, inward, girth, tip] = flat ? [width * 0.24, 0.3, 0.5, 1.15] : [-width * 0.3, 0.5, 0.26, 1.5]
  block(x + sideways * Math.cos(turn) + inward * Math.sin(turn), z - sideways * Math.sin(turn) + inward * Math.cos(turn), girth, y + height + tip)
  return { walls: place(walls, x, y, z, turn), lamps: place(lamps, x, y, z, turn) }
}

function redPine(x: number, z: number, height: number, seed: number) {
  const lean = (hash(seed) - 0.5) * height * 0.22
  const top = height * 0.86
  block(x, z, height * 0.04)
  const blob = (color: string, p: Vec, s: Vec) => part(new THREE.SphereGeometry(1, 10, 7), color, { p, s })
  const w = height * (0.24 + hash(seed + 1) * 0.06)
  const parts: Parts = [part(new THREE.CylinderGeometry(height * 0.02, height * 0.036, height, 7), '#a5634a', { p: [lean / 2, height * 0.45, 0], r: [0, 0, -lean / height] })]
  const pads: Vec[] = [[lean, top, 0], [lean + w * 0.75, top * 0.87, w * 0.2], [lean - w * 0.7, top * 0.8, -w * 0.15]]
  pads.forEach(([px, py, pz], i) => {
    const r = w * (1 - i * 0.14)
    parts.push(blob(i % 2 ? '#2f6f5a' : '#3a8064', [px, py, pz], [r, r * 0.44, r * 0.88]), blob('#f7f9ff', [px, py + r * 0.2, pz], [r * 0.76, r * 0.3, r * 0.66]))
  })
  return merge(parts).translate(x, groundHeight(x, z) - 0.1, z)
}

function forest() {
  const trees: Parts = []
  const plant = (x: number, z: number, height: number, seed: number) => trees.push(redPine(x, z, height, seed))
  for (let i = 0; i < 8; i++) {
    plant(-18.5 - i * 3.1 + hash(i) * 1.4, 18.1, 5 + hash(i + 20) * 1.8, i)
    plant(22 + i * 3 + hash(i + 40) * 1.4, 18.1, 5 + hash(i + 60) * 1.8, i + 9)
  }
  for (let i = 0; i < 46; i++) plant(-62 + i * 2.75 + hash(i + 80) * 1.6, 54.5 + hash(i + 130) * 7, 5 + hash(i + 180) * 3, i + 30)
  for (let i = 0; i < 96; i++) {
    const side = i % 2 ? 1 : -1
    const depth = hash(i + 230)
    plant(side * (47 + hash(i + 300) * 60), 22.5 + depth * 36, 5 + hash(i + 370) * 3, i + 90)
  }
  return solid([merge(trees)])
}

function homes() {
  const walls: Parts = []
  const lamps: Parts = []
  const gardens: Parts = []
  ;[29.5, 34.6, 39.8, 45, 50.2].forEach((z, row) => {
    for (let x = -41 + row * 1.7; x < 42; ) {
      const seed = row * 40 + x
      const spot = x + hash(seed) * 1.4
      const nearPath = Math.abs(spot - pathX(z)) < 3.4
      const behindHourglass = row === 0 && spot > -19 && spot < -9
      if (!nearPath && !behindHourglass) {
        if (hash(seed + 11) < 0.86) {
          const { walls: w, lamps: l } = house(spot, z + (hash(seed + 7) - 0.5) * 1.2, seed)
          walls.push(w)
          lamps.push(l)
        } else gardens.push(redPine(spot, z, 4.4 + hash(seed) * 1.4, seed))
      }
      x += 5.3 + hash(seed + 9) * 1.5
    }
  })
  return { solids: solid([...walls, ...gardens]), lamps }
}

export function sign(text: string, at: Vec, width: number, height: number, turn = Math.PI) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.round((512 * height) / width)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const draw = () => {
    const c = canvas.getContext('2d')!
    c.fillStyle = '#28305e'
    c.fillRect(0, 0, canvas.width, canvas.height)
    c.fillStyle = '#ffffff'
    c.font = `${canvas.height * 0.68}px Jua, sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, canvas.width / 2, canvas.height * 0.54)
    texture.needsUpdate = true
  }
  draw()
  void document.fonts.load('40px Jua', text).then(draw)
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), clearable(new THREE.MeshBasicMaterial({ map: texture })))
  mesh.position.set(...at)
  mesh.rotation.y = turn
  return mesh
}

function station(lamps: Parts) {
  const group = new THREE.Group()
  const x = STATION_X
  const y = 0.9
  const front = 22.75
  blockBox(x, 22, 17, 1.9, 0, y + 0.43)
  blockBox(x, front + 1.5, 7.4, 3, 0, y + 4.9, undefined, 1.7 / 2.1)
  blockBox(x, front + 0.3, 2.3, 1.4, 0, y + 5.1)
  for (const side of [-1, 1]) blockBox(x + side * 5.6, 22.3, 1.7, 0.5, 0, y + 0.85)
  const parts: Parts = [
    box('#b9b3c4', [x, y + 0.18, 22], [17, 0.5, 1.9]), box('#ffd05a', [x, y + 0.44, 21.2], [17, 0.03, 0.18]),
    box('#fff3e2', [x, y + 1.75, front + 1.5], [7.4, 2.9, 3]), box('#c4835a', [x, y + 0.7, front - 0.02], [7.44, 0.7, 0.06]),
    ...snowyRoof('#3f7fc4', [x, y + 3.15, front + 1.5], [8.4, 1.7, 4.2]),
    box('#fff3e2', [x, y + 3.7, front + 0.3], [2.3, 1.5, 1.4]), gable('#3f7fc4', [x, y + 4.42, front + 0.3], [2.9, 0.85, 1.9]), gable('#f7f9ff', [x, y + 4.86, front + 0.3], [2.92, 0.5, 1.1]),
    part(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 28), '#28305e', { p: [x, y + 3.95, front - 0.42], r: [Math.PI / 2, 0, 0] }),
    part(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 28), '#ffffff', { p: [x, y + 3.95, front - 0.43], r: [Math.PI / 2, 0, 0] }),
    box('#28305e', [x, y + 4.05, front - 0.5], [0.05, 0.24, 0.02]), box('#28305e', [x - 0.09, y + 3.92, front - 0.5], [0.2, 0.05, 0.02], [0, 0, -0.5]),
    box('#8a5f4c', [x, y + 1.35, front - 0.03], [1.5, 1.9, 0.08]),
  ]
  for (const side of [-1, 1]) {
    lamps.push(box('#ffd27a', [x + side * 0.36, y + 1.4, front - 0.08], [0.6, 1.5, 0.05]))
    lamps.push(box('#ffd27a', [x + side * 2.4, y + 1.75, front - 0.03], [1.5, 1.05, 0.08]))
    parts.push(box('#ffffff', [x + side * 2.4, y + 1.75, front - 0.06], [0.07, 1.05, 0.08]), box('#ffffff', [x + side * 2.4, y + 1.18, front - 0.08], [1.7, 0.1, 0.2]))
    parts.push(box('#c4835a', [x + side * 5.6, y + 0.8, 22.3], [1.7, 0.1, 0.5]), box('#c4835a', [x + side * 5.6, y + 1.1, 22.55], [1.7, 0.4, 0.07]), box('#5b4256', [x + side * 5.6, y + 0.6, 22.3], [1.4, 0.4, 0.3]))
    streetLamp([x + side * 7.7, y + 0.4, 22.3], parts, lamps, group)
  }
  group.add(solid(parts), sign('해맞이역', [x, y + 2.75, front - 0.09], 2.7, 0.62))
  return group
}

function streetLamp([x, y, z]: Vec, parts: Parts, lamps: Parts, group: THREE.Group) {
  block(x, z, 0.08)
  parts.push(cylinder('#4b4668', [x, y + 1.25, z], 0.045, 0.07, 2.5), cylinder('#4b4668', [x, y + 2.86, z], 0.03, 0.26, 0.16), ball('#f7f9ff', [x, y + 2.95, z], [0.23, 0.08, 0.23]))
  lamps.push(ball('#ffe2a0', [x, y + 2.64, z], 0.18))
  group.add(halo([x, y + 2.64, z], 2.6, '#ffc470'))
}

function hourglass() {
  const group = new THREE.Group()
  const x = -13.5
  const z = 25.4
  group.position.set(x, groundHeight(x, z - 1.5), z)
  const y = 3.35
  blockBox(x, z + 0.2, 6.4, 3, 0, group.position.y + 0.51)
  blockBox(x, z, 5.4, 0.9, 0, Infinity, group.position.y + 6.2)
  const arm = (side: number) => box('#ffc93d', [side * 1.28, y, 0], [0.2, 3.7, 0.36])
  group.add(
    solid([
      box('#a99fae', [0, -0.5, 0.2], [6.4, 1.9, 3]), box('#f7f9ff', [0, 0.47, 0.2], [6.4, 0.08, 3]),
      ring('#e8674f', [0, y, 0], 2.62, 0.26, [0, 0, 0], [1, 1, 1.5]), ring('#ffc93d', [0, y, -0.32], 2.62, 0.09, [0, 0, 0]), ball('#f7f9ff', [0, y + 2.84, 0], [0.95, 0.13, 0.32]),
      box('#ffc93d', [0, y + 1.9, 0], [2.9, 0.24, 0.9]), box('#ffc93d', [0, y - 1.9, 0], [2.9, 0.24, 0.9]), arm(-1), arm(1),
      box('#7a6b90', [-1.9, 0.75, 0], [0.9, 0.9, 1.1]), box('#7a6b90', [1.9, 0.75, 0], [0.9, 0.9, 1.1]),
    ]),
  )
  const sand = merge([
    lathe('#ffb84a', [[0.001, -1.72], [0.82, -1.7], [0.7, -1.2], [0.3, -0.85], [0.001, -0.72]]),
    lathe('#ffb84a', [[0.001, 0.02], [0.06, 0.1], [0.42, 0.5], [0.66, 0.85], [0.001, 0.9]]),
    cylinder('#ffb84a', [0, -0.4, 0], 0.025, 0.025, 0.9),
  ]).translate(0, y, 0)
  group.add(new THREE.Mesh(sand, solidMaterial))
  const glass = new THREE.Mesh(
    lathe('#dff4ff', [[0.86, -1.78], [0.98, -1.3], [0.62, -0.6], [0.1, 0], [0.62, 0.6], [0.98, 1.3], [0.86, 1.78]], 40).translate(0, y, 0),
    new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.34, roughness: 0.1, depthWrite: false }),
  )
  group.add(glass)
  return group
}

function railway() {
  blockBox(0, TRACK_Z, TUNNEL_X * 2, 2.6, 0, 1.02)
  const parts: Parts = [box('#8f8799', [0, 0.92, TRACK_Z], [TUNNEL_X * 2, 0.16, 2.6])]
  for (let x = -TUNNEL_X; x < TUNNEL_X; x += 0.95) parts.push(box('#8a5f4c', [x, 1.01, TRACK_Z], [0.34, 0.09, 1.9]))
  for (const z of [-0.62, 0.62]) parts.push(box('#d5d8e4', [0, TRACK_Y - 0.03, TRACK_Z + z], [TUNNEL_X * 2, 0.1, 0.09]))
  parts.push(box('#cbb59f', [pathX(TRACK_Z), 1.06, TRACK_Z], [2.4, 0.1, 2.7]))
  for (const [x, z] of [[pathX(TRACK_Z) - 2, TRACK_Z - 2.1], [pathX(TRACK_Z) + 2, TRACK_Z + 2.1]]) {
    parts.push(cylinder('#ffffff', [x, 1.9, z], 0.06, 0.07, 2.2), ball('#e8443f', [x, 2.6, z - 0.1], 0.13), ball('#e8443f', [x, 2.25, z - 0.1], 0.13))
    for (const lean of [-0.7, 0.7]) parts.push(box('#ffc93d', [x, 3.05, z], [1.15, 0.17, 0.06], [0, 0, lean]))
  }
  for (const side of [-1, 1]) {
    const x = side * TUNNEL_X
    parts.push(box('#8b8399', [x, 2.7, TRACK_Z], [2, 5.4, 5.6]), box('#a99fae', [x - side * 0.1, 5.4, TRACK_Z], [2.4, 0.4, 6]), box('#f7f9ff', [x - side * 0.1, 5.66, TRACK_Z], [2.4, 0.16, 6]))
    parts.push(box('#1f1a33', [x - side * 1.01, 2.15, TRACK_Z], [0.06, 2.3, 2.7]))
    parts.push(part(new THREE.CylinderGeometry(1.35, 1.35, 0.06, 28), '#1f1a33', { p: [x - side * 1.01, 3.3, TRACK_Z], r: [0, 0, Math.PI / 2] }))
  }
  return solid(parts)
}

function train() {
  const group = new THREE.Group()
  const body: Parts = []
  const windows: Parts = []
  for (const [i, color] of ['#ff8a5c', '#ffc93d', '#4fb3d9'].entries()) {
    const x = (i - 1) * 5.9
    body.push(
      soft('#fffaf2', [x, 1.35, 0], [5.6, 2.1, 1.9], 0.42), soft(color, [x, 0.82, 0], [5.66, 1, 1.96], 0.4),
      soft('#e9edf8', [x, 2.38, 0], [4.7, 0.2, 1.3], 0.09), box('#4b4668', [x, 0.26, 0], [4.6, 0.3, 1.4]),
      ...[-1.7, -1, 1, 1.7].flatMap((w) => [-0.62, 0.62].map((z) => part(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 16), '#3a3554', { p: [x + w, 0.27, z], r: [Math.PI / 2, 0, 0] }))),
    )
    for (const side of [-1, 1]) for (const w of [-1.8, -0.9, 0, 0.9, 1.8]) windows.push(soft('#ffe2a0', [x + w, 1.68, side * 0.94], [0.68, 0.62, 0.08], 0.03))
  }
  body.push(box('#4b4668', [-2.95, 0.7, 0], [0.5, 0.5, 0.7]), box('#4b4668', [2.95, 0.7, 0], [0.5, 0.5, 0.7]))
  for (const side of [-1, 1]) {
    windows.push(soft('#bfe6f7', [side * 8.69, 1.72, 0], [0.08, 0.68, 1.3], 0.03), ball('#fff6cf', [side * 8.72, 0.9, -0.55], [0.06, 0.13, 0.13]), ball('#fff6cf', [side * 8.72, 0.9, 0.55], [0.06, 0.13, 0.13]))
  }
  group.add(solid(body), new THREE.Mesh(merge(windows), lampMaterial))
  group.position.set(0, TRACK_Y, TRACK_Z)
  const wall = blockBox(0, TRACK_Z, 17.6, 2, 0, TRACK_Y + 2.46)
  const update = () => {
    const now = Date.now() / 1000
    const t = now % TRAIN_EVERY
    const heading = Math.floor(now / TRAIN_EVERY) % 2 ? 1 : -1
    const away = t < 13 ? -((1 - t / 13) ** 2) : t < 25 ? 0 : ((t - 25) / 13) ** 2
    group.visible = away < 1
    group.position.x = STATION_X + heading * away * 74
    wall.x = group.visible ? group.position.x : Infinity
    const moving = away !== 0
    group.position.y = TRACK_Y + (moving ? Math.abs(Math.sin(now * 9)) * 0.025 : 0)
  }
  return { group, update }
}

function shoreline() {
  blockBox(2.15, 13.75, 1.1, 0.7)
  const parts: Parts = []
  for (let i = 0; i < 30; i++) {
    const x = -36 + i * 2.5
    if (Math.abs(x - pathX(14)) < 1.7) continue
    const y = groundHeight(x, 14.2)
    parts.push(cylinder('#a8785c', [x, y + 0.36, 14.2], 0.055, 0.07, 0.85), ball('#f7f9ff', [x, y + 0.8, 14.2], [0.085, 0.05, 0.085]))
    if (Math.abs(x + 2.5 - pathX(14)) < 1.7 || i === 29) continue
    blockBox(x + 1.25, 14.2, 2.7, 0.14, 0, y + 0.62)
    parts.push(taper('#d9bd94', [[x, y + 0.62, 14.2], [x + 1.25, y + 0.44, 14.2], [x + 2.5, groundHeight(x + 2.5, 14.2) + 0.62, 14.2]], 0.024, 0.024, 8))
  }
  for (const [x, z, levels] of [[1.6, 13.4, 5], [2.7, 13.7, 4], [-10.5, 13.5, 6], [16.2, 13.4, 5]]) {
    block(x, z, 0.32)
    let y = groundHeight(x, z)
    for (let i = 0; i < levels; i++) {
      const r = 0.34 * (1 - i / (levels + 1.5))
      parts.push(rock(i % 2 ? '#a79fb0' : '#8d8699', [x + (hash(i + x) - 0.5) * 0.05, y + r * 0.5, z], [r, r * 0.55, r * 0.9], i + x))
      y += r * 0.92
    }
  }
  const snowman = (x: number, z: number, scarf: string) => {
    const y = groundHeight(x, z)
    block(x, z, 0.42)
    parts.push(
      ball('#fbfcff', [x, y + 0.4, z], 0.46), ball('#fbfcff', [x, y + 1.02, z], 0.33), ring(scarf, [x, y + 0.77, z], 0.25, 0.075), box(scarf, [x + 0.18, y + 0.58, z - 0.38], [0.13, 0.36, 0.06]),
      ball('#ff8a3c', [x, y + 1.02, z - 0.4], [0.045, 0.045, 0.15]), ball('#28305e', [x - 0.12, y + 1.12, z - 0.29], 0.04), ball('#28305e', [x + 0.12, y + 1.12, z - 0.29], 0.04),
      cylinder('#28305e', [x, y + 1.33, z], 0.27, 0.27, 0.04), cylinder('#28305e', [x, y + 1.46, z], 0.17, 0.18, 0.26),
      taper('#8a5f4c', [[x - 0.4, y + 0.55, z], [x - 0.62, y + 0.72, z], [x - 0.78, y + 0.94, z]], 0.028, 0.018, 6), taper('#8a5f4c', [[x + 0.4, y + 0.55, z], [x + 0.62, y + 0.72, z], [x + 0.78, y + 0.94, z]], 0.028, 0.018, 6),
    )
  }
  snowman(6.8, 13.3, '#e8443f')
  snowman(-14.8, 13.2, '#2f9c95')
  return solid(parts)
}

export function createVillage() {
  const group = new THREE.Group()
  const { solids, lamps } = homes()
  const poles: Parts = []
  for (let z = 24.6; z < 54; z += 5.8) {
    const x = pathX(z) + (Math.round(z) % 2 ? 1.5 : -1.5)
    streetLamp([x, groundHeight(x, z) - 0.05, z], poles, lamps, group)
  }
  const express = train()
  group.add(solids, forest(), station(lamps), hourglass(), railway(), shoreline(), express.group, solid(poles), new THREE.Mesh(merge(lamps), lampMaterial))
  const update = () => {
    express.update()
    lampMaterial.color.setScalar(0.72 + lightState.night * 0.4)
  }
  return { group, update, train: express.group }
}
