import * as THREE from 'three'
import type { Look } from '../shared.ts'
import { createCharacter } from './character.ts'

type Shot = { look: Look; frame: 'head' | 'body' }

const SIZE = 168
const FRAMES = { head: { y: 1.12, z: 3.5 }, body: { y: 0.84, z: 4.9 } }
const cache = new Map<string, string>()
const queue: { key: string; shot: Shot; image: HTMLImageElement }[] = []
let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null

function open() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(SIZE, SIZE, false)
  renderer.toneMapping = THREE.NeutralToneMapping
  const scene = new THREE.Scene()
  const key = new THREE.DirectionalLight('#fff4e8', 1.7)
  key.position.set(3, 5, 6)
  scene.add(key, new THREE.HemisphereLight('#ffffff', '#ffe6dc', 2.3))
  return { renderer, scene, camera: new THREE.PerspectiveCamera(25, 1, 0.1, 20) }
}

function shoot({ look, frame }: Shot) {
  studio ??= open()
  const { renderer, scene, camera } = studio
  const character = createCharacter(look)
  character.root.rotation.y = 0.22
  character.update({ time: 2, dt: 10, speed: 0, emote: null, since: 0, petted: false, swung: Infinity, airborne: false, landed: Infinity, tooted: Infinity, charge: 0, hurt: Infinity, holding: false })
  scene.add(character.root)
  const { y, z } = FRAMES[frame]
  camera.position.set(0, y + 0.15, z)
  camera.lookAt(0, y, 0)
  renderer.render(scene, camera)
  character.dispose()
  return renderer.domElement.toDataURL('image/webp', 0.9)
}

function work() {
  const started = performance.now()
  while (queue.length && performance.now() - started < 10) {
    const { key, shot, image } = queue.shift()!
    if (!image.isConnected) continue
    const url = cache.get(key) ?? shoot(shot)
    if (cache.size > 400) cache.clear()
    cache.set(key, url)
    image.src = url
  }
  if (queue.length) requestAnimationFrame(work)
}

export function portrait(shot: Shot): HTMLImageElement {
  const image = new Image(SIZE, SIZE)
  image.alt = ''
  image.draggable = false
  const key = JSON.stringify(shot)
  const url = cache.get(key)
  if (url) image.src = url
  else {
    if (!queue.length) requestAnimationFrame(work)
    queue.push({ key, shot, image })
  }
  return image
}
