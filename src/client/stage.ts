import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { rim } from './character.ts'
import { frame, onFrame } from './frame.ts'
import { air, createSky, lightState, setSun } from './sky.ts'

export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1200)
  const sun = new THREE.DirectionalLight()
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.03
  sun.shadow.bias = -0.0006
  sun.shadow.radius = 4
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 14, bottom: -14, near: 1, far: 70 })
  const sky = new THREE.HemisphereLight()
  const front = new THREE.DirectionalLight('#fff1e6', 0.6)
  front.position.set(-3, 6, 10)
  scene.add(sun, sun.target, sky, front, createSky())
  scene.fog = new THREE.Fog('#ffffff', 40, 320)

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, target)
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.75, 0.92)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const steps = [Math.min(devicePixelRatio, 2), Math.min(devicePixelRatio, 1.5), 1, 0.75]
  let level = 0
  const resize = () => {
    const ratio = steps[level]
    renderer.setPixelRatio(ratio)
    renderer.setSize(frame.width, frame.height, false)
    composer.setPixelRatio(ratio)
    composer.setSize(frame.width, frame.height)
    camera.aspect = frame.width / frame.height
    camera.fov = frame.width < frame.height ? 54 : 42
    camera.updateProjectionMatrix()
  }
  onFrame(resize)
  resize()

  let frames = 0
  let spent = 0
  const adapt = (dt: number) => {
    if (dt > 0.25) return
    frames++
    spent += dt
    if (frames < 90) return
    if (spent / frames > 0.026 && level < steps.length - 1) {
      level++
      bloom.enabled = level < 3
      resize()
    }
    frames = 0
    spent = 0
  }

  const gaze = new THREE.Vector3()
  const render = (time: number, altitude: number, west: number, focus: THREE.Vector3, portrait = 0) => {
    air.uTime.value = time
    setSun(altitude, west)
    const dir = air.uSun.value
    const lift = Math.max(dir.y, 0.2)
    sun.position.set(focus.x + dir.x * 30 + 5, focus.y + lift * 34, focus.z + dir.z * 26)
    sun.target.position.copy(focus)
    sun.color.copy(lightState.color)
    const inland = THREE.MathUtils.smoothstep(camera.getWorldDirection(gaze).z, -0.3, 0.6) * (1 - portrait)
    sun.intensity = lightState.power * (1 - inland * 0.28)
    bloom.strength = 0.34 - inland * 0.2
    sky.color.copy(air.uMid.value).lerp(new THREE.Color('#ffffff'), 0.42 + portrait * 0.3)
    sky.groundColor.copy(air.uLow.value).lerp(new THREE.Color('#ffe6d6'), 0.45)
    sky.intensity = lightState.fill * (1 + portrait * 0.15) * (1 - inland * 0.08)
    front.intensity = 0.35 + lightState.fill * 0.32 * (1 - inland * 0.35) + portrait * 0.9
    rim.value.copy(lightState.color)
    scene.fog!.color.copy(air.uLow.value).lerp(air.uMid.value, 0.4)
    composer.render()
  }
  const shift = (x: number, y: number) => camera.setViewOffset(frame.width, frame.height, x, y, frame.width, frame.height)
  return { renderer, scene, camera, render, shift, adapt }
}
