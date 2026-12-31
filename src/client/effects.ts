import * as THREE from 'three'
import type { Wish } from '../shared.ts'
import { lathe, merge, ring } from './geometry.ts'
import { hash } from './scenery.ts'
import { lightState } from './sky.ts'

const TOOT = '뿡!'
const TOOT_FONT = 'Jua, sans-serif'
const DRAWINGS = {
  heart: (c: CanvasRenderingContext2D) => {
    c.fillStyle = '#ff5f7e'
    c.beginPath()
    c.moveTo(32, 54)
    c.bezierCurveTo(-6, 28, 12, 2, 32, 20)
    c.bezierCurveTo(52, 2, 70, 28, 32, 54)
    c.fill()
    c.fillStyle = 'rgba(255,255,255,.7)'
    c.beginPath()
    c.ellipse(21, 21, 5, 3.4, -0.7, 0, 7)
    c.fill()
  },
  star: (c: CanvasRenderingContext2D) => {
    c.fillStyle = '#ffd34d'
    c.beginPath()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 12 : 27
      c.lineTo(32 + Math.sin((i * Math.PI) / 5) * r, 32 - Math.cos((i * Math.PI) / 5) * r)
    }
    c.closePath()
    c.lineJoin = 'round'
    c.lineWidth = 6
    c.strokeStyle = '#ffd34d'
    c.stroke()
    c.fill()
  },
  coin: (c: CanvasRenderingContext2D) => {
    c.fillStyle = '#e0982a'
    c.beginPath()
    c.arc(32, 32, 28, 0, 7)
    c.fill()
    c.fillStyle = '#ffd34d'
    c.beginPath()
    c.arc(32, 32, 22, 0, 7)
    c.fill()
    c.fillStyle = '#e0982a'
    c.fillRect(21, 21, 22, 22)
    c.clearRect(25, 25, 14, 14)
  },
  foam: (c: CanvasRenderingContext2D) => {
    c.fillStyle = 'rgba(255,255,255,.55)'
    c.beginPath()
    c.arc(32, 32, 24, 0, 7)
    c.fill()
  },
  puff: (c: CanvasRenderingContext2D) => {
    for (const [x, y, r] of [[21, 37, 18], [43, 38, 18], [32, 26, 19], [32, 42, 17]]) {
      const cloud = c.createRadialGradient(x, y - 3, 0, x, y, r)
      cloud.addColorStop(0, 'rgba(255,255,255,.8)')
      cloud.addColorStop(0.6, 'rgba(246,248,255,.6)')
      cloud.addColorStop(1, 'rgba(232,237,252,0)')
      c.fillStyle = cloud
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.fill()
    }
  },
  toot: (c: CanvasRenderingContext2D) => {
    c.font = `30px ${TOOT_FONT}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    c.lineWidth = 8
    c.strokeStyle = '#ffffff'
    c.strokeText(TOOT, 32, 33)
    c.fillStyle = '#5b6592'
    c.fillText(TOOT, 32, 33)
  },
}
export type Spark = keyof typeof DRAWINGS
const FLOAT: Partial<Record<Spark, number>> = { foam: 0.25, puff: 0.2, toot: 0.6 }
const GROWTH: Partial<Record<Spark, number>> = { puff: 3.2, toot: 3.4 }

export function createSparks(scene: THREE.Scene) {
  const materials = Object.fromEntries(
    Object.entries(DRAWINGS).map(([kind, draw]) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 128
      const c = canvas.getContext('2d')!
      c.scale(2, 2)
      draw(c)
      const map = new THREE.CanvasTexture(canvas)
      map.colorSpace = THREE.SRGBColorSpace
      if (kind === 'toot') {
        void document.fonts.load(`30px ${TOOT_FONT}`, TOOT).then(() => {
          c.clearRect(0, 0, 64, 64)
          draw(c)
          map.needsUpdate = true
        })
      }
      return [kind, new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })]
    }),
  ) as Record<Spark, THREE.SpriteMaterial>
  const live: { sprite: THREE.Sprite; velocity: THREE.Vector3; age: number; life: number; size: number }[] = []

  const burst = (kind: Spark, at: THREE.Vector3, count: number, spread = 0.5, push?: THREE.Vector3) => {
    for (let i = 0; i < count && live.length < 220; i++) {
      const sprite = new THREE.Sprite(materials[kind])
      sprite.position.set(at.x + (Math.random() - 0.5) * spread, at.y + Math.random() * 0.3, at.z + (Math.random() - 0.5) * spread)
      sprite.scale.setScalar(0)
      scene.add(sprite)
      const velocity = new THREE.Vector3((Math.random() - 0.5) * 1.1, (0.8 + Math.random() * 0.8) * (FLOAT[kind] ?? 1), (Math.random() - 0.5) * 1.1)
      if (push) velocity.multiplyScalar(1.6).addScaledVector(push, 0.3 + Math.random() * 1.2)
      live.push({ sprite, velocity, age: -Math.random() * (push ? 0.1 : 0.25), life: 1.1 + Math.random() * 0.6, size: (0.16 + Math.random() * 0.14) * (GROWTH[kind] ?? 1) })
    }
  }
  const update = (dt: number) => {
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i]
      p.age += dt
      if (p.age < 0) continue
      const k = p.age / p.life
      if (k >= 1) {
        p.sprite.removeFromParent()
        live.splice(i, 1)
        continue
      }
      p.velocity.multiplyScalar(1 - dt * 1.4)
      p.sprite.position.addScaledVector(p.velocity, dt)
      p.sprite.scale.setScalar(p.size * Math.min(1, k * 6) * (1 - k ** 4))
    }
  }
  return { burst, update }
}

const CAPACITY = 80
const RISE = 30
const LAUNCH_SECONDS = 16

export function createLanterns(scene: THREE.Scene) {
  const paper = new THREE.MeshBasicMaterial({ vertexColors: true })
  const body = merge([
    lathe('#ffb35c', [[0.001, 0.64], [0.2, 0.62], [0.33, 0.48], [0.35, 0.3], [0.29, 0.1], [0.24, 0]]),
    lathe('#ffe9a8', [[0.001, 0.03], [0.12, 0.05], [0.235, 0.06]]),
    ring('#b9583a', [0, 0, 0], 0.24, 0.018),
  ])
  const position = body.getAttribute('position')
  const color = body.getAttribute('color')
  for (let i = 0; i < position.count; i++) {
    const glow = 1.35 - position.getY(i) * 0.95
    color.setXYZ(i, color.getX(i) * glow, color.getY(i) * glow, color.getZ(i) * glow)
  }
  const mesh = new THREE.InstancedMesh(body, paper, CAPACITY)
  mesh.frustumCulled = false
  scene.add(mesh)

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!
  const gradient = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,190,110,.6)')
  gradient.addColorStop(1, 'rgba(255,150,70,0)')
  c.fillStyle = gradient
  c.fillRect(0, 0, 64, 64)
  const glowGeometry = new THREE.BufferGeometry()
  const glowPosition = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3)
  glowGeometry.setAttribute('position', glowPosition)
  const glowMaterial = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(canvas), size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  const glow = new THREE.Points(glowGeometry, glowMaterial)
  glow.frustumCulled = false
  scene.add(glow)

  type Lantern = { wish: Wish; at: THREE.Vector3; launch?: { from: THREE.Vector3; since: number } }
  let lanterns: Lantern[] = []
  const dummy = new THREE.Object3D()

  const add = (wish: Wish, launch?: Lantern['launch']) => {
    lanterns.unshift({ wish, at: new THREE.Vector3(), launch })
    lanterns.length = Math.min(lanterns.length, CAPACITY)
  }
  const update = (seconds: number) => {
    lanterns.forEach((lantern, i) => {
      const { id } = lantern.wish
      const rise = (hash(id + 0.7) * RISE + seconds * 0.16) % RISE
      const ends = Math.min(1, rise / 2, (RISE - rise) / 3)
      const { at, launch } = lantern
      at.set((hash(id + 0.1) - 0.5) * 50 + Math.sin(seconds * 0.12 + id) * 1.4, 2.2 + rise * 0.72, -13 - hash(id + 0.4) * 34 + Math.cos(seconds * 0.1 + id) * 1.2)
      let size = ends * 1.35
      if (launch) {
        const k = Math.min(1, (seconds - launch.since) / LAUNCH_SECONDS)
        const ease = k * k * (3 - 2 * k)
        const drift = launch.from.clone().add(dummy.position.set(0, k * 7, -k * 3))
        at.lerpVectors(drift, at, ease)
        size = THREE.MathUtils.lerp(0.75 * Math.min(1, k * 14), Math.max(size, 0.4), ease)
        if (k === 1) lantern.launch = undefined
      }
      dummy.position.copy(at)
      dummy.rotation.set(Math.sin(seconds * 0.8 + id) * 0.07, id, Math.cos(seconds * 0.7 + id) * 0.07)
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      glowPosition.setXYZ(i, at.x, at.y + 0.25 * size, at.z)
    })
    mesh.count = lanterns.length
    mesh.instanceMatrix.needsUpdate = true
    glowGeometry.setDrawRange(0, lanterns.length)
    glowPosition.needsUpdate = true
    glowMaterial.opacity = 0.22 + lightState.night * 0.78
    paper.color.setScalar(0.9 + lightState.night * 0.35)
  }

  return {
    add,
    update,
    reset: (wishes: Wish[]) => {
      lanterns = wishes.slice(0, CAPACITY).map((wish) => ({ wish, at: new THREE.Vector3() }))
    },
    remove: (id: number) => {
      lanterns = lanterns.filter(({ wish }) => wish.id !== id)
    },
    list: () => lanterns as readonly { wish: Wish; at: THREE.Vector3 }[],
  }
}

export function createWaves() {
  let context: AudioContext | null = null
  let rumble: AudioBuffer | null = null
  const play = async (on: boolean) => {
    if (!context) {
      if (!on) return
      context = new AudioContext()
      const seconds = 8
      const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate)
      const data = buffer.getChannelData(0)
      let last = 0
      for (let i = 0; i < data.length; i++) {
        last = last * 0.97 + (Math.random() * 2 - 1) * 0.03
        data[i] = last * 6 * Math.min(1, i / 9000, (data.length - i) / 9000)
      }
      for (const [rate, frequency, volume] of [[0.09, 650, 0.3], [0.14, 1500, 0.1]]) {
        const source = new AudioBufferSourceNode(context, { buffer, loop: true, playbackRate: 0.8 + rate })
        const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency })
        const gain = new GainNode(context, { gain: volume })
        const swell = new OscillatorNode(context, { frequency: rate })
        const depth = new GainNode(context, { gain: volume * 0.7 })
        swell.connect(depth).connect(gain.gain)
        source.connect(filter).connect(gain).connect(context.destination)
        source.start()
        swell.start()
      }
    }
    await (on ? context.resume() : context.suspend())
  }
  const boom = () => {
    if (context?.state !== 'running') return
    if (!rumble) {
      rumble = context.createBuffer(1, context.sampleRate * 1.6, context.sampleRate)
      const data = rumble.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp((-i / context.sampleRate) * 4.5)
    }
    const thump = new AudioBufferSourceNode(context, { buffer: rumble, playbackRate: 0.7 + Math.random() * 0.5 })
    const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 260 + Math.random() * 240 })
    thump.connect(filter).connect(new GainNode(context, { gain: 0.55 })).connect(context.destination)
    thump.start()
  }
  const toot = () => {
    if (context?.state !== 'running') return
    const start = context.currentTime
    const end = start + 0.2 + Math.random() * 0.2
    const reed = new OscillatorNode(context, { type: 'sawtooth' })
    reed.frequency.setValueAtTime(120 + Math.random() * 60, start)
    reed.frequency.linearRampToValueAtTime(70, end)
    const volume = new GainNode(context, { gain: 0.3 })
    volume.gain.setValueAtTime(0.3, end - 0.06)
    volume.gain.linearRampToValueAtTime(0, end)
    const flutter = new OscillatorNode(context, { type: 'square', frequency: 26 + Math.random() * 14 })
    const flap = new GainNode(context, { gain: 0.6 })
    flutter.connect(new GainNode(context, { gain: 0.4 })).connect(flap.gain)
    reed.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 700 })).connect(flap).connect(volume).connect(context.destination)
    for (const node of [reed, flutter]) {
      node.start(start)
      node.stop(end)
    }
  }
  return { play, boom, toot }
}

const SHELLS = 16
const EMBERS = 96
const TRAIL = 7
const FUSE = 0.9
const GLOW = 2
const SHELL_COLORS = ['#ff4d6d', '#ffd23f', '#3fd0ff', '#8d6bff', '#5de08a', '#ff8a3d', '#ff7ad1']

export function createFireworks(scene: THREE.Scene, boom: () => void) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}
  const shells = Array.from({ length: SHELLS }, () => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(EMBERS * TRAIL * 3), 3))
    const directions = Array.from({ length: EMBERS }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / EMBERS
      const around = i * 2.39996
      const flat = Math.sqrt(1 - y * y)
      return new THREE.Vector3(Math.cos(around) * flat, y, Math.sin(around) * flat).multiplyScalar(i % 3 ? 1 : 0.55)
    })
    geometry.setAttribute('direction', new THREE.BufferAttribute(new Float32Array(directions.flatMap((d) => Array.from({ length: TRAIL }, () => d.toArray()).flat())), 3))
    geometry.setAttribute('lag', new THREE.BufferAttribute(new Float32Array(EMBERS * TRAIL).map((_, i) => (i % TRAIL) / TRAIL), 1))
    const material = new THREE.ShaderMaterial({
      uniforms: { uAge: { value: 0 }, uReach: { value: 8 }, uColor: { value: new THREE.Color() }, uTip: { value: new THREE.Color() }, uSize: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec3 direction; attribute float lag; uniform float uAge, uReach, uSize; varying float vCore, vLag;
        void main() {
          float rising = step(uAge, 0.0);
          float t = max(uAge - lag * (0.1 + uAge * 0.12), 0.0);
          vLag = lag;
          vec3 p = direction * uReach * (1.0 - exp(-t * 2.6)) - vec3(0.0, t * t * 0.7, 0.0);
          p.y += rising * (uAge - lag * 0.16) * 20.0;
          vCore = step(length(direction), 0.7);
          vec4 seen = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * seen;
          gl_PointSize = uSize * mix(1.0 - lag * 0.75, 0.6 - lag * 0.4, rising) / -seen.z;
        }`,
      fragmentShader: `uniform float uAge; uniform vec3 uColor, uTip; varying float vCore, vLag;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float fade = uAge < 0.0 ? 0.7 : 1.0 - smoothstep(0.8, ${GLOW.toFixed(1)}, uAge);
          vec3 c = mix(mix(uColor, uTip, vCore), vec3(1.0, 0.97, 0.86), (1.0 - vLag) * (1.0 - r) * 0.7);
          gl_FragColor = vec4(c * 1.9, smoothstep(1.0, 0.5, r) * fade * (1.0 - vLag * 0.7));
          #include <colorspace_fragment>
        }`,
    })
    const points = new THREE.Points(geometry, material)
    points.frustumCulled = false
    points.visible = false
    scene.add(points)
    return { points, uniforms: material.uniforms, age: Infinity }
  })
  let wait = 0
  return (dt: number, on: boolean, focus: THREE.Vector3) => {
    wait -= dt
    const idle = on && wait <= 0 ? shells.find(({ age }) => age > GLOW) : undefined
    if (idle) {
      wait = Math.random() < 0.35 ? 0.06 : 0.2 + Math.random() * 0.4
      const [color, tip] = [...SHELL_COLORS].sort(() => Math.random() - 0.5)
      idle.age = -FUSE
      idle.uniforms.uColor.value.set(color)
      idle.uniforms.uTip.value.set(tip)
      idle.uniforms.uReach.value = 9 + Math.random() * 7
      idle.uniforms.uSize.value = innerHeight * Math.min(devicePixelRatio, 2) * 1.35
      idle.points.position.set(focus.x + (Math.random() - 0.5) * 58, 12 + Math.random() * 13, focus.z - 46 - Math.random() * 16)
      idle.points.visible = true
    }
    for (const shell of shells) {
      if (!shell.points.visible) continue
      const before = shell.age
      shell.age += dt
      if (before < 0 && shell.age >= 0) boom()
      shell.uniforms.uAge.value = shell.age
      shell.points.visible = shell.age < GLOW
    }
  }
}
