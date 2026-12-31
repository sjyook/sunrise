import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Vec = [number, number, number]
type Place = { p?: Vec; r?: Vec; s?: Vec | number }

export function part(geometry: THREE.BufferGeometry, color: string, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Place = {}) {
  const scale: Vec = typeof s === 'number' ? [s, s, s] : s
  geometry.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
      new THREE.Vector3(...scale),
    ),
  )
  geometry.deleteAttribute('uv')
  const count = geometry.getAttribute('position').count
  const { r: red, g, b } = new THREE.Color(color)
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) colors.set([red, g, b], i * 3)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  if (!geometry.index) geometry.setIndex([...Array(count).keys()])
  return geometry
}

export const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts)

export const ball = (color: string, p: Vec, s: Vec | number, r?: Vec) =>
  part(new THREE.SphereGeometry(1, 20, 14), color, { p, s, r })

export const box = (color: string, p: Vec, s: Vec, r?: Vec) => part(new THREE.BoxGeometry(1, 1, 1), color, { p, s, r })

export const cylinder = (color: string, p: Vec, top: number, bottom: number, height: number, r?: Vec) =>
  part(new THREE.CylinderGeometry(top, bottom, height, 24), color, { p, r })

export const ring = (color: string, p: Vec, radius: number, tube: number, r: Vec = [Math.PI / 2, 0, 0], s: Vec | number = 1) =>
  part(new THREE.TorusGeometry(radius, tube, 10, 28), color, { p, r, s })

export const lathe = (color: string, profile: [radius: number, y: number][], smooth = 14) => {
  const curve = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)))
  return part(new THREE.LatheGeometry(curve.getPoints(smooth), 28), color)
}

export function taper(color: string, points: Vec[], from: number, to: number, segments = 18) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const geometry = new THREE.TubeGeometry(curve, segments, 1, 10)
  const position = geometry.getAttribute('position')
  const center = new THREE.Vector3()
  const vertex = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    const t = Math.floor(i / 11) / segments
    curve.getPointAt(t, center)
    vertex.fromBufferAttribute(position, i).sub(center).multiplyScalar(from + (to - from) * t).add(center)
    position.setXYZ(i, vertex.x, vertex.y, vertex.z)
  }
  const end = points[points.length - 1]
  const start = points[0]
  return merge([part(geometry, color), ball(color, end, to), ball(color, start, from)])
}
