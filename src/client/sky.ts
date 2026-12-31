import * as THREE from 'three'
import { SUN_RADIUS } from '../shared.ts'

const STOPS = [
  { alt: -14, zenith: '#0a1138', mid: '#16245e', low: '#2b3a7c', sun: '#ff5a3c', light: '#8fa6ff', power: 0.5, fill: 1.05, star: 1 },
  { alt: -8, zenith: '#141f5c', mid: '#3b3d8c', low: '#a4568f', sun: '#ff5a3c', light: '#a99cff', power: 0.5, fill: 1.15, star: 0.8 },
  { alt: -4, zenith: '#27398a', mid: '#8a5ba8', low: '#ff8069', sun: '#ff5631', light: '#ffa28c', power: 0.8, fill: 1.35, star: 0.3 },
  { alt: -1, zenith: '#3f5cb0', mid: '#d67fa6', low: '#ff9a4f', sun: '#ff5a2e', light: '#ff9c66', power: 1.9, fill: 1.5, star: 0.05 },
  { alt: 3, zenith: '#5686cf', mid: '#f7a992', low: '#ffc061', sun: '#ff8436', light: '#ffb578', power: 2.8, fill: 1.75, star: 0 },
  { alt: 8, zenith: '#569bdd', mid: '#bfd6ea', low: '#ffe1a6', sun: '#ffd27d', light: '#ffdda8', power: 3.1, fill: 2, star: 0 },
  { alt: 15, zenith: '#4a9fe6', mid: '#9fd3f3', low: '#e6f4f3', sun: '#fff0c4', light: '#fff0d2', power: 3.2, fill: 2.2, star: 0 },
]

export const air = {
  uTime: { value: 0 },
  uSun: { value: new THREE.Vector3(0, 0, -1) },
  uZenith: { value: new THREE.Color() },
  uMid: { value: new THREE.Color() },
  uLow: { value: new THREE.Color() },
  uSunColor: { value: new THREE.Color() },
  uStar: { value: 0 },
}

export const lightState = { color: new THREE.Color(), power: 1, fill: 1, night: 0 }

const SUN_AZIMUTH = 0.075

export function setSun(alt: number, west: number) {
  const last = STOPS.length - 1
  let i = STOPS.findIndex((stop) => stop.alt > alt)
  if (i < 0) i = last
  const b = STOPS[Math.max(1, i)]
  const a = STOPS[Math.max(1, i) - 1]
  const t = THREE.MathUtils.clamp((alt - a.alt) / (b.alt - a.alt), 0, 1)
  const mix = (target: THREE.Color, from: string, to: string) => target.set(from).lerp(new THREE.Color(to), t)
  mix(air.uZenith.value, a.zenith, b.zenith)
  mix(air.uMid.value, a.mid, b.mid)
  mix(air.uLow.value, a.low, b.low)
  mix(air.uSunColor.value, a.sun, b.sun)
  mix(lightState.color, a.light, b.light)
  air.uStar.value = a.star + (b.star - a.star) * t
  lightState.power = a.power + (b.power - a.power) * t
  lightState.fill = a.fill + (b.fill - a.fill) * t
  lightState.night = THREE.MathUtils.clamp((-alt - 1) / 8, 0, 1)
  const h = THREE.MathUtils.degToRad(alt)
  const azimuth = SUN_AZIMUTH + west * Math.PI
  air.uSun.value.set(Math.sin(azimuth) * Math.cos(h), Math.sin(h), -Math.cos(azimuth) * Math.cos(h)).normalize()
}

export const AIR_GLSL = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSun, uZenith, uMid, uLow, uSunColor;
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + 1.0), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return v;
  }
  vec3 skyBase(vec3 d) {
    float h = max(d.y, 0.0);
    float side = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * 0.5 + 0.5;
    vec3 low = mix(mix(uMid, uLow, 0.35), uLow, pow(side, 3.0));
    vec3 c = mix(low, uMid, smoothstep(0.0, 0.24, h));
    c = mix(c, uZenith, smoothstep(0.12, 0.62, h));
    float near = max(dot(d, uSun), 0.0);
    float up = smoothstep(-0.2, 0.02, uSun.y);
    c += uSunColor * (pow(near, 10.0) * 0.16 + pow(near, 90.0) * 0.32) * up;
    return c;
  }
`

export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: air,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform float uStar;
      ${AIR_GLSL}
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = skyBase(d);
        vec2 cell = vec2(atan(d.x, -d.z) * 46.0, asin(d.y) * 60.0);
        vec2 id = floor(cell);
        float seed = hash21(id);
        vec2 at = fract(cell) - 0.5 - (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.7;
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + seed * 3.0) + seed * 40.0);
        c += vec3(1.0, 0.95, 0.88) * step(0.8, seed) * smoothstep(0.02 + 0.08 * fract(seed * 91.0), 0.0, length(at)) * twinkle * uStar * smoothstep(0.02, 0.2, d.y) * 1.6;

        float angle = acos(clamp(dot(d, uSun), -1.0, 1.0));
        float radius = ${THREE.MathUtils.degToRad(SUN_RADIUS).toFixed(5)};
        float disc = smoothstep(radius, radius * 0.94, angle) * smoothstep(-0.05, -0.035, d.y);
        vec3 sunFace = mix(uSunColor * 1.5, vec3(1.0, 0.86, 0.5) * 1.55, smoothstep(-radius, radius, d.y - uSun.y) * 0.6);
        c = mix(c, sunFace, disc);

        float az = atan(d.x, -d.z);
        float bands = fbm(vec2(az * 2.6 + uTime * 0.004, d.y * 17.0));
        float bandMask = smoothstep(0.5, 0.68, bands) * smoothstep(0.035, 0.09, d.y) * smoothstep(0.42, 0.14, d.y);
        vec2 plane = d.xz / (d.y + 0.22);
        float puffs = fbm(plane * 1.15 + vec2(uTime * 0.006, 0.0));
        float puffMask = smoothstep(0.52, 0.72, puffs) * smoothstep(0.12, 0.34, d.y);
        float glow = pow(max(dot(d, normalize(vec3(uSun.x, 0.06, uSun.z))), 0.0), 5.0);
        vec3 shadeColor = mix(uZenith, uMid, 0.62);
        vec3 litColor = mix(uMid * 1.12, uLow * 1.14, 0.3 + 0.7 * glow);
        c = mix(c, mix(shadeColor, litColor, smoothstep(0.75, 0.5, bands) * 0.6 + glow * 0.4), bandMask * 0.72 * (1.0 - disc * 0.7));
        c = mix(c, mix(shadeColor, litColor, smoothstep(0.82, 0.52, puffs)), puffMask * 0.62);

        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return mesh
}
