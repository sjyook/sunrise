import * as THREE from 'three'
import { block, blockBox } from './footing.ts'
import { ball, box, cylinder, lathe, merge, part, ring, taper } from './geometry.ts'
import { glowMaterial, groundHeight, halo, halos, hash, mixHex, pathX, rock, shoreZ, smooth, solid, solidMaterial, type Vec } from './scenery.ts'
import { AIR_GLSL, air, lightState } from './sky.ts'
import { createVillage, sign } from './village.ts'

export type Landscape = { group: THREE.Group; train: THREE.Object3D; update: (time: number) => void }

function crag(color: string, p: Vec, [width, height, depth]: Vec, seed: number) {
  const geometry = new THREE.CylinderGeometry(0.62, 1, 1, 9, 5).toNonIndexed()
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    const a = Math.round(Math.atan2(z, x) * 1.44)
    const n = 0.84 + hash(a * 3.7 + Math.round(y * 5) * 11.3 + seed) * 0.32
    position.setXYZ(i, x * n, y + (y > 0.4 ? hash(a + seed * 5) * 0.09 : 0), z * n)
  }
  geometry.computeVertexNormals()
  return part(geometry, color, { p, s: [width, height, depth], r: [0, seed, 0] })
}

function pine(at: Vec, height: number, lean: number, snow: boolean, turn = 0) {
  const bend: Vec[] = [[0, 0, 0], [lean * 0.25, height * 0.35, 0], [lean * 0.75, height * 0.68, 0], [lean, height, 0]]
  const parts = [taper('#7a4a3c', bend, height * 0.055, height * 0.025, 16)]
  const pads: [number, number, number, number][] = [
    [lean * 1.0, height * 1.02, 0, 0.3],
    [lean * 1.0 + height * 0.2, height * 0.86, 0.1, 0.24],
    [lean * 0.7 - height * 0.22, height * 0.8, -0.1, 0.25],
    [lean * 0.4 + height * 0.2, height * 0.62, 0.14, 0.19],
  ]
  pads.forEach(([x, y, z, r], i) => {
    const w = r * height
    parts.push(rock(i % 2 ? '#2d6b57' : '#357a5f', [x, y, z * height * 0.4], [w, w * 0.36, w * 0.86], i + height))
    parts.push(rock('#2a5f52', [x - w * 0.4, y - w * 0.12, z * height * 0.4 + w * 0.2], [w * 0.66, w * 0.28, w * 0.6], i + 3))
    if (snow) parts.push(rock('#f7f9ff', [x, y + w * 0.17, z * height * 0.4], [w * 0.8, w * 0.24, w * 0.68], i + 5))
    if (i) parts.push(taper('#7a4a3c', [[lean * (y / height) * 0.9, y - w * 0.5, 0], [(x + lean * 0.8) / 2, y - w * 0.2, z * 0.2], [x, y - w * 0.05, z * height * 0.4]], height * 0.022, height * 0.012, 8))
  })
  return solid(parts, at, turn)
}

function lanternString(from: Vec, to: Vec, count: number, sag: number) {
  const group = new THREE.Group()
  const middle: Vec = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - sag, (from[2] + to[2]) / 2]
  const curve = new THREE.CatmullRomCurve3([from, middle, to].map((p) => new THREE.Vector3(...p)))
  group.add(solid([taper('#4a3a44', [from, middle, to], 0.014, 0.014, 30)]))
  const lit: THREE.BufferGeometry[] = []
  const trims: THREE.BufferGeometry[] = []
  for (let i = 0; i < count; i++) {
    const at = curve.getPointAt((i + 0.5) / count)
    const y = at.y - 0.3
    lit.push(part(new THREE.SphereGeometry(0.17, 18, 8, 0, 6.2832, 0, 1.5708), '#ff5a4a', { p: [at.x, y, at.z], s: [1, 1.15, 1] }))
    lit.push(part(new THREE.SphereGeometry(0.17, 18, 8, 0, 6.2832, 1.5708, 1.5708), '#5a86ff', { p: [at.x, y, at.z], s: [1, 1.15, 1] }))
    trims.push(cylinder('#ffd05a', [at.x, y + 0.19, at.z], 0.07, 0.09, 0.035), cylinder('#ffd05a', [at.x, y - 0.19, at.z], 0.09, 0.07, 0.035))
    trims.push(cylinder('#4a3a44', [at.x, y + 0.25, at.z], 0.008, 0.008, 0.12), cylinder('#ffd05a', [at.x, y - 0.29, at.z], 0.012, 0.022, 0.17))
    group.add(halo([at.x, y, at.z], 1.5, '#ff9a6a'))
  }
  group.add(new THREE.Mesh(merge(lit), glowMaterial), solid(trims))
  return group
}

const post = (at: Vec, height: number) => solid([cylinder('#7d5445', [0, height / 2, 0], 0.06, 0.085, height), ball('#8d6352', [0, height, 0], 0.085)], at)

function campfire(at: Vec) {
  const group = new THREE.Group()
  group.position.set(...at)
  const stones = Array.from({ length: 10 }, (_, i) => rock(i % 2 ? '#8d8a9c' : '#777389', [Math.sin(i * 0.628) * 0.62, 0.08, Math.cos(i * 0.628) * 0.62], [0.17, 0.13, 0.15], i))
  const logs = [0, 1, 2].map((i) => part(new THREE.CylinderGeometry(0.07, 0.08, 0.85, 10), '#7a4a3c', { p: [0, 0.18, 0], r: [1.15, i * 2.09, 0] }))
  group.add(solid([...stones, ...logs]))
  const flames = [
    ['#ff6a2a', 0.27, 0.62],
    ['#ffa531', 0.19, 0.46],
    ['#ffe48a', 0.1, 0.28],
  ].map(([color, w, h]) => {
    const flame = new THREE.Mesh(
      merge([lathe(color as string, [[0.001, h as number], [(w as number) * 0.45, (h as number) * 0.6], [w as number, (h as number) * 0.24], [(w as number) * 0.6, 0.02], [0.001, 0]])]),
      glowMaterial,
    )
    flame.position.y = 0.16
    group.add(flame)
    return flame
  })
  const light = new THREE.PointLight('#ff9a4a', 8, 11, 1.7)
  light.position.y = 0.9
  group.add(light, halo([0, 0.5, 0], 3.4, '#ff8a3a'))
  const update = (time: number) => {
    flames.forEach((flame, i) => {
      flame.scale.set(1 + Math.sin(time * 9 + i) * 0.08, 1 + Math.sin(time * 12 + i * 2) * 0.14, 1 + Math.cos(time * 8 + i) * 0.08)
      flame.rotation.y = time * (1 + i)
    })
    light.intensity = (4 + lightState.night * 4) * (1 + Math.sin(time * 11) * 0.08 + Math.sin(time * 17) * 0.05)
  }
  return { group, update }
}

function foodCart(at: Vec, turn: number) {
  const group = new THREE.Group()
  group.position.set(...at)
  group.rotation.y = turn
  const poles = [[-1.4, -0.8], [1.4, -0.8], [-1.4, 0.8], [1.4, 0.8]].map(([x, z]) => cylinder('#9b6b50', [x, 1.15, z], 0.045, 0.045, 2.3))
  const roof = Array.from({ length: 9 }, (_, i) => box(i % 2 ? '#fff7ee' : '#ff7a3d', [-1.44 + i * 0.36, 2.42, 0], [0.362, 0.07, 2.3]))
  const flaps = Array.from({ length: 9 }, (_, i) => ball(i % 2 ? '#fff7ee' : '#ff7a3d', [-1.44 + i * 0.36, 2.34, 1.15], [0.18, 0.2, 0.03]))
  group.add(
    solid([
      ...poles, ...roof, ...flaps,
      box('#c4835a', [0, 0.5, 0.45], [2.9, 1, 0.7]), box('#e0a878', [0, 1.02, 0.5], [3.1, 0.08, 0.95]),
      box('#e8894f', [0, 1.2, -0.8], [2.8, 2.2, 0.05]),
      cylinder('#c9ccd8', [-0.6, 1.16, 0.45], 0.32, 0.3, 0.22), cylinder('#c9ccd8', [0.45, 1.16, 0.45], 0.32, 0.3, 0.22),
      ...[-0.75, -0.6, -0.45, 0.32, 0.5].flatMap((x, i) => [cylinder('#e8c48a', [x, 1.38, 0.45], 0.012, 0.012, 0.36), ball('#ffdca0', [x, 1.32, 0.45], [0.05, 0.09, 0.05], [0, i, 0])]),
      ...[-0.9, 0, 0.9].flatMap((x) => [cylinder('#ff7a3d', [x, 0.42, 1.35], 0.2, 0.2, 0.08), cylinder('#8b8fa3', [x, 0.2, 1.35], 0.03, 0.15, 0.4)]),
    ]),
  )
  group.add(new THREE.Mesh(merge([-0.9, 0, 0.9].map((x) => ball('#ffe3a0', [x, 2.05, 0.7], 0.085))), glowMaterial))
  for (const x of [-0.9, 0, 0.9]) group.add(halo([x, 2.05, 0.75], 1.7, '#ffb860'))
  const light = new THREE.PointLight('#ffb060', 6, 7, 1.7)
  light.position.set(0, 1.9, 1)
  group.add(light)
  return { group, update: () => (light.intensity = 2 + lightState.night * 9) }
}

function lighthouse(at: Vec, scale: number) {
  const group = new THREE.Group()
  group.position.set(...at)
  group.scale.setScalar(scale)
  group.add(
    solid([
      cylinder('#ef4f45', [0, 2.2, 0], 0.52, 0.78, 4.4), cylinder('#fff7ee', [0, 2.6, 0], 0.612, 0.67, 0.8),
      cylinder('#fff7ee', [0, 4.45, 0], 0.72, 0.72, 0.12), ring('#fff7ee', [0, 4.8, 0], 0.7, 0.025),
      cylinder('#ef4f45', [0, 5.42, 0], 0.05, 0.56, 0.42), ball('#ffd05a', [0, 5.68, 0], 0.09), box('#5b4256', [0, 0.55, 0.74], [0.42, 0.85, 0.12]),
    ]),
  )
  group.add(new THREE.Mesh(merge([cylinder('#fff0b0', [0, 4.88, 0], 0.36, 0.36, 0.72)]), glowMaterial), halo([0, 4.9, 0], 4.6, '#ffdf90'))
  return group
}

function sotdae(at: Vec, height: number, turn: number) {
  return solid(
    [
      taper('#5d4038', [[0, 0, 0], [0.05, height * 0.5, 0], [0, height, 0]], 0.055, 0.035),
      ball('#6d4c40', [0, height + 0.1, 0], [0.34, 0.13, 0.14]), taper('#6d4c40', [[0.22, height + 0.12, 0], [0.36, height + 0.26, 0], [0.42, height + 0.38, 0]], 0.075, 0.055, 10),
      ball('#6d4c40', [0.47, height + 0.41, 0], [0.11, 0.08, 0.075]), ball('#5d4038', [0.59, height + 0.4, 0], [0.08, 0.024, 0.04]), ball('#5d4038', [-0.34, height + 0.15, 0], [0.13, 0.045, 0.08], [0, 0, -0.35]),
    ],
    at, turn,
  )
}

function gulls(count: number, center: Vec, spread: number) {
  const group = new THREE.Group()
  const birds = Array.from({ length: count }, (_, i) => {
    const bird = new THREE.Group()
    const wing = (x: number) => {
      const mesh = new THREE.Mesh(merge([ball('#ffffff', [x * 0.3, 0, 0], [0.32, 0.018, 0.09]), ball('#6b7085', [x * 0.58, 0, -0.01], [0.09, 0.016, 0.05])]), solidMaterial)
      bird.add(mesh)
      return mesh
    }
    const wings = [wing(-1), wing(1)]
    bird.add(new THREE.Mesh(merge([ball('#ffffff', [0, 0, 0], [0.075, 0.07, 0.2]), ball('#ffb52e', [0, 0, 0.21], [0.02, 0.018, 0.05])]), solidMaterial))
    group.add(bird)
    return { bird, wings, seed: i * 1.7 }
  })
  const update = (time: number) => {
    for (const { bird, wings, seed } of birds) {
      const a = time * (0.12 + hash(seed) * 0.08) + seed
      bird.position.set(center[0] + Math.cos(a) * spread, center[1] + Math.sin(a * 2 + seed) * 1.2 + hash(seed) * 3, center[2] + Math.sin(a) * spread * 0.5)
      bird.rotation.y = -a
      const flap = Math.sin(time * 6 + seed) * 0.42 + 0.12
      wings[0].rotation.z = -flap
      wings[1].rotation.z = flap
    }
  }
  return { group, update }
}

const SHORE_GLSL = 'float shoreZ(float x) { return -9.0 + sin(x * 0.13) * 1.1 + sin(x * 0.37 + 1.0) * 0.35; }'
function sea(level: number) {
  const material = new THREE.ShaderMaterial({
    uniforms: air,
    transparent: true,
    vertexShader: 'varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      ${AIR_GLSL}
      ${SHORE_GLSL}
      float swell(vec2 p) {
        return fbm(p * vec2(0.16, 0.5) + vec2(uTime * 0.05, uTime * 0.22)) + 0.35 * noise(p * vec2(0.9, 2.4) + vec2(-uTime * 0.3, uTime * 0.7));
      }
      void main() {
        vec3 toEye = cameraPosition - vWorld;
        float dist = length(toEye);
        vec3 v = toEye / dist;
        vec2 p = vWorld.xz;
        float e = 0.06 + dist * 0.003;
        float h = swell(p);
        float bump = 0.34 / (1.0 + dist * 0.02);
        vec3 n = normalize(vec3((h - swell(p + vec2(e, 0.0))) / e * bump, 1.0, (h - swell(p + vec2(0.0, e))) / e * bump));
        vec3 r = reflect(-v, n);
        r.y = abs(r.y);
        float fresnel = 0.12 + 0.88 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 deep = mix(uZenith * 0.42, vec3(0.05, 0.36, 0.45) * (0.25 + 0.9 * dot(uLow, vec3(0.33))), 0.45);
        vec3 c = mix(deep, skyBase(normalize(r)) * 0.94, clamp(fresnel, 0.0, 1.0));
        vec3 aim = normalize(vec3(uSun.x, max(uSun.y, 0.015), uSun.z));
        float up = smoothstep(-0.05, 0.0, uSun.y);
        float path = exp(-pow(abs(atan(-v.x, v.z) - atan(aim.x, -aim.z)) / (0.05 + 1.1 / (dist * 0.35 + 6.0)), 2.0));
        float sparkle = smoothstep(0.6, 0.9, noise(p * vec2(0.7, 3.2) * (1.0 + 12.0 / (dist + 12.0)) + vec2(uTime * 0.5, uTime * 1.3)) * 0.7 + h * 0.4);
        c += uSunColor * path * up * (0.24 + sparkle * 1.35);
        c = mix(c, skyBase(normalize(vec3(-v.x, 0.004, -v.z))), smoothstep(180.0, 760.0, dist) * 0.8);
        float lap = sin(uTime * 0.55 + sin(p.x * 0.2) * 0.8) * 0.55 + noise(vec2(p.x * 0.6, uTime * 0.15)) * 0.7;
        float d = shoreZ(p.x) + 0.75 + lap - p.y;
        vec3 foamColor = mix(vec3(1.0), uLow, 0.32) * (0.42 + 0.62 * dot(uMid, vec3(0.4)));
        vec3 shallow = mix(uMid, vec3(0.38, 0.8, 0.78), 0.5) * (0.35 + 0.6 * dot(uLow, vec3(0.33)));
        c = mix(shallow, c, smoothstep(0.0, 7.0, d) * 0.75 + 0.25);
        float ripple = noise(p * vec2(1.4, 2.6) + vec2(0.0, uTime * 0.4));
        float foam = smoothstep(0.55, 0.0, abs(d - 0.25) - ripple * 0.35);
        float second = smoothstep(0.22, 0.0, abs(mod(d + uTime * 0.32, 5.0) - 2.5) - ripple * 0.22) * smoothstep(9.0, 1.5, d) * smoothstep(0.38, 0.6, ripple);
        c = mix(c, foamColor, clamp(foam + second * 0.8, 0.0, 1.0));
        float alpha = smoothstep(0.0, 0.3, d) * mix(0.72, 1.0, smoothstep(0.0, 3.0, d));
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1800, 900).rotateX(-Math.PI / 2), material)
  mesh.position.set(0, level, -443)
  return mesh
}

function ridge(distance: number, height: number, seed: number, haze: number, dark: string, base: number, inland = false) {
  const shape: number[] = []
  const width = distance * 3.4
  const steps = inland ? 320 : 160
  for (let i = 0; i <= steps; i++) {
    const x = i / steps
    const gap = 1 - Math.exp(-(((x - 0.52) / 0.13) ** 2)) * 0.82
    if (inland) {
      const peaks = [[7, 0.5], [17, 0.27], [41, 0.14], [97, 0.06]].map(([f, a], k) => (1 - Math.abs(Math.sin(x * f + seed * (k + 1)))) * a)
      shape.push((0.22 + peaks.reduce((sum, n) => sum + n) * 0.8) * height)
      continue
    }
    const n = Math.abs(Math.sin(x * 9 + seed)) * 0.5 + Math.abs(Math.sin(x * 23 + seed * 2.3)) * 0.28 + Math.abs(Math.sin(x * 57 + seed * 5.1)) * 0.1
    shape.push(n * height * gap)
  }
  const geometry = new THREE.PlaneGeometry(width, 1, steps, 1)
  const position = geometry.getAttribute('position')
  for (let i = 0; i <= steps; i++) {
    position.setY(i, shape[i])
    position.setY(i + steps + 1, base - 14)
  }
  if (inland) {
    for (let i = 0; i < position.count; i++) {
      const across = position.getX(i) / width
      const angle = across * 3.1
      const taper = smooth(0.5, 0.4, Math.abs(across))
      position.setXYZ(i, Math.sin(angle) * distance, position.getY(i) * (position.getY(i) > 0 ? taper : 1), Math.cos(angle) * distance)
    }
  }
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air, uDark: { value: new THREE.Color(dark) }, uHaze: { value: haze } },
    side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vWorld; uniform vec3 uDark; uniform float uHaze; ${AIR_GLSL}
      void main() {
        vec3 d = normalize(vWorld - cameraPosition);
        vec3 back = skyBase(normalize(vec3(d.x, 0.02, d.z)));
        float low = smoothstep(${(height * 0.9).toFixed(2)}, 0.0, vWorld.y);
        vec3 body = mix(uDark, uZenith, 0.55) * (0.5 + dot(uMid, vec3(0.45)));
        ${inland ? `float crease = noise(vec2((vWorld.x - vWorld.z) * 0.07 + vWorld.y * 0.09, vWorld.y * 0.03)) * 0.65 + noise(vec2((vWorld.x - vWorld.z) * 0.21, vWorld.y * 0.11)) * 0.35;
        float snow = smoothstep(${(height * 0.22).toFixed(2)}, ${(height * 0.62).toFixed(2)}, vWorld.y + (crease - 0.5) * ${(height * 0.7).toFixed(2)});
        vec3 white = mix(vec3(0.95, 0.96, 1.0), uLow, 0.4) * (0.3 + 0.8 * dot(uMid, vec3(0.33)));
        body = mix(body * (0.8 + crease * 0.4), white * (0.72 + crease * 0.5), snow);` : ''}
        gl_FragColor = vec4(mix(body, back, clamp(uHaze + low * 0.35, 0.0, 1.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(0, base, inland ? 0 : -distance)
  return mesh
}

function terrain(color: (x: number, z: number, y: number) => string, grain: number) {
  const geometry = new THREE.PlaneGeometry(2, 1, 190, 160).rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i)
    const v = position.getZ(i) + 0.5
    const x = u * 64 + Math.sign(u) * Math.abs(u) ** 6 * 240
    const z = -30 + v * 100 + v ** 6 * 100
    const y = groundHeight(x, z)
    position.setXYZ(i, x, y, z)
    c.set(color(x, z, y)).toArray(colors, i * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGround;
        float gHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gHash(i), gHash(i+vec2(1,0)), f.x), mix(gHash(i+vec2(0,1)), gHash(i+1.0), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 1.0 + (gHash(floor(vGround.xz * 46.0)) - 0.5) * ${grain.toFixed(3)} + (gNoise(vGround.xz * 0.9) - 0.5) * ${(grain * 1.5).toFixed(3)} + (gNoise(vGround.xz * vec2(1.6, 7.0)) - 0.5) * ${(grain * 0.8).toFixed(3)};`)
  }
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

function finish(group: THREE.Group, train: THREE.Object3D, updates: ((time: number) => void)[]): Landscape {
  const own = halos.splice(0)
  return {
    group,
    train,
    update: (time) => {
      for (const { sprite, size, seed } of own) {
        sprite.material.opacity = 0.12 + lightState.night * 0.75
        sprite.scale.setScalar(size * (1 + Math.sin(time * 2 + seed) * 0.04))
      }
      for (const update of updates) update(time)
    },
  }
}

function ledge(x: number, z: number, radius: number, top: number, seed: number, cap = '#f4f6ff', base = -0.7) {
  const height = top - base
  const geometry = new THREE.CylinderGeometry(radius * 0.97, radius * 1.05, height, 13, 4).toNonIndexed()
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const angle = Math.round((Math.atan2(position.getZ(i), position.getX(i)) * 13) / 6.2832)
    const level = Math.round((position.getY(i) / height) * 4)
    const n = 0.93 + hash(((angle + 13) % 13) * 3.7 + level * 11.3 + seed) * 0.1
    position.setXYZ(i, position.getX(i) * n, position.getY(i), position.getZ(i) * n)
  }
  geometry.computeVertexNormals()
  block(x, z, radius, top)
  return [
    part(geometry, ['#7c6a88', '#6b5b78', '#8a7894'][seed % 3], { p: [x, top - height / 2 - 0.05, z] }),
    part(new THREE.CylinderGeometry(radius * 0.93, radius * 1.02, 0.12, 22), cap, { p: [x, top - 0.055, z] }),
  ]
}

const crate = (x: number, z: number, y: number, turn: number, color: string) => {
  blockBox(x, z, 0.94, 0.94, turn, y + 0.82)
  const slats = [0.14, 0.41, 0.68].map((h) => box(color, [0, h, 0], [0.94, 0.2, 0.94]))
  return merge([...slats, box('#7a4a3c', [0, 0.4, 0], [0.86, 0.78, 0.86]), box(color, [0, 0.79, 0], [0.94, 0.06, 0.94])]).rotateY(turn).translate(x, y, z)
}

export function createBoat(color: string) {
  const bowl = (paint: string, s: Vec) => part(new THREE.SphereGeometry(1, 22, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), paint, { s })
  const hull = solid([
    bowl(color, [0.74, 0.46, 1.5]), bowl('#d9a877', [-0.67, 0.34, 1.41]),
    ring('#fff7ee', [0, 0, 0], 1, 0.055, [Math.PI / 2, 0, 0], [0.73, 1.48, 1]),
    box('#b97f55', [0, -0.1, -0.35], [1.2, 0.07, 0.36]), box('#b97f55', [0, -0.12, 0.62], [1.05, 0.07, 0.3]),
    cylinder('#7d5445', [0, 0.42, 1.3], 0.025, 0.035, 0.95), taper('#7d5445', [[0, 0.88, 1.3], [0, 0.95, 1.42], [0, 0.9, 1.52]], 0.02, 0.016, 8),
    ...[-1, 1].map((x) => cylinder('#c98d4e', [x * 0.92, 0.05, 0.1], 0.024, 0.024, 1.15, [0.5, 0, x * 1.05])),
    ...[-1, 1].map((x) => ball('#c98d4e', [x * 1.36, -0.16, 0.36], [0.05, 0.16, 0.1], [0.5, 0, x * 1.05])),
  ])
  const boat = new THREE.Group()
  boat.add(hull, new THREE.Mesh(merge([ball('#ffd98a', [0, 0.72, 1.52], [0.12, 0.14, 0.12])]), glowMaterial))
  return boat
}

const PIER = { x: 0.6, from: -6.3, to: -18.5, top: 0.45, width: 2.3 }
function pier() {
  const { x, from, to, top, width } = PIER
  const middle = (from + to) / 2
  const length = from - to
  blockBox(x, middle, width, length, 0, top)
  const planks = Array.from({ length: Math.round(length / 0.42) }, (_, i) => box(i % 3 ? '#c4905f' : '#b5814f', [x, top - 0.05, from - 0.21 - i * 0.42], [width, 0.1, 0.38]))
  const legs = Array.from({ length: 5 }, (_, i) => from - 0.5 - (i * (length - 1)) / 4)
  const posts = legs.flatMap((z) => [-1, 1].map((side) => cylinder('#7d5445', [x + side * (width / 2 - 0.02), 0.1, z], 0.085, 0.1, 2)))
  const caps = legs.flatMap((z) => [-1, 1].map((side) => ball('#f4f6ff', [x + side * (width / 2 - 0.02), 1.12, z], [0.11, 0.06, 0.11])))
  const boards: Vec = [x + width / 2 + 0.75, 1.5, from + 0.35]
  block(boards[0], boards[2], 0.12)
  const group = new THREE.Group()
  const moored = ['#ee4f4b', '#3a66c4', '#2fa58c'].map((color, i) => {
    const boat = createBoat(color)
    boat.position.set(x + (i === 1 ? -2.15 : 2.15), 0, to + 2 + i * 1.75)
    boat.rotation.y = Math.PI + (hash(i) - 0.5) * 0.3
    return boat
  })
  group.add(
    solid([...planks, ...posts, ...caps, cylinder('#7d5445', [boards[0], 0.85, boards[2]], 0.05, 0.06, 1.9), box('#fff7ee', [boards[0], boards[1], boards[2]], [1.72, 0.6, 0.07])]),
    sign('배 타는 곳', [boards[0], boards[1], boards[2] + 0.045], 1.6, 0.48, 0),
    ...moored,
  )
  const update = (time: number) => moored.forEach((boat, i) => {
    boat.position.y = -0.02 + Math.sin(time * 1.5 + i * 2) * 0.035
    boat.rotation.z = Math.sin(time * 1.1 + i) * 0.04
  })
  return { group, update }
}

const ISLET = { x: -15, z: -36 }
function islet() {
  const at = (x: number, z: number): [number, number] => [ISLET.x + x, ISLET.z + z]
  const group = new THREE.Group()
  block(...at(-0.9, -0.7), 0.3)
  block(...at(-3.6, 0), 0.22)
  group.add(
    solid([
      ...ledge(...at(0, 0.6), 6.4, 0.32, 5, '#ecd3a6'),
      ...ledge(...at(4.3, 2.9), 1.05, 1.15, 1), ...ledge(...at(2.9, 0.7), 1.35, 2, 2), ...ledge(...at(1.5, 3), 0.95, 2.85, 3),
      ...ledge(...at(-1.1, 3.1), 1, 3.7, 4), ...ledge(...at(-3, 0.6), 1.7, 2.75, 6), ...ledge(...at(-0.2, -0.3), 2.5, 4.55, 7),
      ...ledge(...at(2.9, 2.65), 0.95, 1.15, 9), ...ledge(...at(0.25, 3.25), 0.9, 1.1, 10), ...ledge(...at(-2.6, 2.5), 0.9, 1.1, 11), ...ledge(...at(-5.1, 0.3), 0.8, 0.78, 12),
      crag('#5f506d', [ISLET.x - 5.4, 0.4, ISLET.z - 1.4], [1.2, 1.7, 1.1], 3),
    ]),
    pine([at(-0.9, -0.7)[0], 4.45, at(-0.9, -0.7)[1]], 3.4, 1.4, true), pine([at(-3.6, 0)[0], 2.65, at(-3.6, 0)[1]], 2.3, -0.8, true),
    halo([at(-0.2, 1.3)[0], 5.2, at(-0.2, 1.3)[1]], 1.6, '#ffc470'),
  )
  block(...at(-5.4, -1.4), 1.1)
  return group
}

export function createBeach(): Landscape {
  const group = new THREE.Group()
  const ground = terrain((x, z) => {
    const wet = smooth(2.6, 0.2, z - shoreZ(x))
    const back = smooth(12.5, 17, z + Math.sin(x * 0.6) * 1.2)
    const tuft = Math.sin(x * 0.31 + z * 0.17) * Math.cos(z * 0.43 - x * 0.12) + hash(Math.round(x) + Math.round(z) * 57) * 0.5
    const snow = mixHex('#f4f6ff', '#b9a486', smooth(0.35, 0.95, tuft) * 0.75 * smooth(75, 45, Math.abs(x)))
    const path = smooth(1.5, 0.7, Math.abs(x - pathX(z))) * smooth(12, 15, z) * smooth(58, 52, z)
    return mixHex(mixHex(mixHex('#f7dcb0', '#b98d74', wet), snow, back), '#cbb59f', path)
  }, 0.12)
  const village = createVillage()
  const fire = campfire([-5.8, 0, -1.6])
  const cart = foodCart([11.4, 0, 1.6], -0.85)
  const birds = gulls(7, [2, 7, -26], 15)
  const dock = pier()
  const cartSide = (x: number, z: number): [number, number] => [11.4 + x * Math.cos(-0.85) + z * Math.sin(-0.85), 1.6 - x * Math.sin(-0.85) + z * Math.cos(-0.85)]
  block(-5.8, -1.6, 0.75)
  blockBox(11.4, 1.6, 3.1, 2.3, -0.85, 2.46)
  for (const x of [-0.9, 0, 0.9]) block(...cartSide(x, 1.35), 0.2, 0.46, 0)
  for (const [x, z] of [[6.4, -6.4], [7.5, -6.9], [8.5, -6.3], [-16, -4.6], [-7.6, -6.6], [15.6, -3.4], [10.6, -6.6]]) block(x, z, 0.1)
  block(-19, 3, 0.3)
  block(-24, -13, 3.3, Infinity, 4)
  block(-21.6, -12, 2, Infinity, 5)
  block(-26.4, -13.6, 2.7, Infinity, 7)
  blockBox(27, -27, 15, 2.4, 0.1, 0.75)
  block(22, -26.4, 1)
  blockBox(16, -72, 4.4, 1.8, 0.3)
  const headland = new THREE.Group()
  headland.add(
    solid([rock('#6d5a72', [0, 0, 0], [3.4, 2.6, 2.6], 7), rock('#7b6780', [2.4, -0.3, 1], [2.2, 1.7, 1.9], 8), rock('#65536b', [-2.4, 0.6, -0.6], [2.8, 3.2, 2.6], 9), rock('#f4f6ff', [-2.4, 3.1, -0.6], [1.9, 0.6, 1.7], 10)], [-24, 0, -13]),
    pine([-25.6, 2.8, -13], 5.4, 1.9, true), pine([-21.8, 1.6, -11.4], 3.6, 1.3, true, 0.5),
  )
  group.add(
    ground, sea(-0.16), ridge(420, 26, 1.4, 0.5, '#5a5f9a', -1), islet(),
    ridge(250, 46, 2.2, 0.16, '#4d6a72', 0, true), ridge(430, 122, 0.7, 0.3, '#5f6f9a', 0, true), village.group,
    dock.group,
    solid([
      crate(...cartSide(3.1, 0.5), 0, -0.7, '#d79a5e'), crate(11.96, 3.92, -0.42, -0.85, '#d79a5e'), crate(...cartSide(2.15, -0.2), 0, -0.95, '#c98d4e'), crate(...cartSide(2.15, -0.2), 0.82, -0.8, '#e0a868'),
      ...ledge(24.5, 2.2, 1.35, 0.85, 1), ...ledge(26.7, 0.6, 1.5, 1.75, 2), ...ledge(25.6, -2, 1.45, 2.65, 3), ...ledge(28.6, -2.6, 1.9, 3.55, 4), ...ledge(28.6, -0.2, 0.8, 0.85, 13),
      ...ledge(-27.5, 4.6, 1.3, 0.8, 5), ...ledge(-29.8, 3.2, 1.6, 1.7, 7), ...ledge(-28.2, 0.8, 1.35, 2.6, 8), ...ledge(-27.95, 2.9, 1.05, 0.8, 14), ...ledge(-29.4, 5, 0.7, 0.45, 15),
    ]),
    headland, pine([-19, 0.1, 3], 4.6, 1, true, 0.4),
    solid([box('#a39aae', [0, 0.1, 0], [15, 1.3, 2.4]), ...Array.from({ length: 16 }, (_, i) => rock(i % 2 ? '#8b8399' : '#7a7389', [-7.4 + i, -0.2, 1.4 + hash(i) * 0.5], [0.72, 0.6, 0.62], i))], [27, 0, -27], 0.1),
    lighthouse([22, 0.7, -26.4], 1.25),
    sotdae([6.4, 0, -6.4], 3.1, 0.25), sotdae([7.5, 0, -6.9], 3.9, -0.1), sotdae([8.5, 0, -6.3], 2.7, 0.4),
    post([-16, 0, -4.6], 3.7), post([-7.6, 0, -6.6], 3.7), post([15.6, 0, -3.4], 3.7), post([10.6, 0, -6.6], 3.7),
    lanternString([-16, 3.6, -4.6], [-7.6, 3.6, -6.6], 6, 0.8), lanternString([10.6, 3.6, -6.6], [15.6, 3.6, -3.4], 4, 0.6),
    solid([-1, 1].map((x) => part(new THREE.CapsuleGeometry(0.17, 1.1, 6, 14), '#9b6b50', { p: [x * 1.5, 0.16, 0.1], r: [Math.PI / 2, 0, 0] })), [-5.8, 0, -1.6]),
    fire.group, cart.group, birds.group,
  )
  const boat = solid([ball('#3f5fa8', [0, 0.15, 0], [2.1, 0.55, 0.7]), box('#fff7ee', [0, 0.55, 0], [3.4, 0.14, 1.1]), box('#fff7ee', [-0.5, 1.05, 0], [1.1, 0.9, 0.8]), box('#ef4f45', [-0.5, 1.55, 0], [1.3, 0.12, 1]), cylinder('#7d5445', [0.8, 1.5, 0], 0.04, 0.05, 2)], [16, -0.1, -72], 0.3)
  group.add(boat)
  return finish(group, village.train, [village.update, fire.update, cart.update, birds.update, dock.update, (t) => { boat.rotation.z = Math.sin(t * 0.8) * 0.04; boat.position.y = -0.1 + Math.sin(t) * 0.06 }])
}

