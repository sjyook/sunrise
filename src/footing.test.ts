import assert from 'node:assert/strict'
import test from 'node:test'
import { DECK, GRAVITY, JUMP, SOLIDS, STEP, atSea, block, blockBox, blocking, chargeOf, footing, groundHeight, leap, pushOut, shoreZ } from './client/footing.ts'

const standing = (y: number) => ({ y, airborne: false, afloat: false })
const world = (build: () => void) => {
  SOLIDS.length = 0
  build()
}

test('점프 높이보다 낮은 바위에는 뛰어서만 올라간다', () => {
  world(() => block(0, 0, 1, 1))
  const peak = JUMP ** 2 / (2 * GRAVITY)
  assert.ok(peak > 1 && peak < 1.6)
  const blocked = { x: 0.5, z: 0 }
  pushOut(blocked, standing(0))
  assert.ok(Math.abs(blocked.x - 1.4) < 0.001)
  const over = { x: 0.5, z: 0 }
  pushOut(over, { y: peak, airborne: true, afloat: false })
  assert.equal(over.x, 0.5)
  assert.equal(footing(0.5, 0, { y: peak, airborne: true, afloat: false }).y, 1)
  assert.equal(footing(0.5, 0).y, 1)
})

test('낮은 턱은 걸어서 올라가고 벽은 돌아간 방향으로 밀어낸다', () => {
  world(() => blockBox(5, 0, 4, 2, Math.PI / 2, STEP))
  assert.equal(footing(5, 1.8, standing(0)).y, STEP)
  world(() => blockBox(5, 0, 4, 2, Math.PI / 2))
  const at = { x: 5.9, z: 1 }
  pushOut(at, standing(0))
  assert.ok(Math.abs(at.x - 6.4) < 0.001 && Math.abs(at.z - 1) < 0.001)
  assert.ok(footing(5, 1.8).y < 0.1)
})

test('바다에서는 배를 타고 선착장과 섬에 오르면 내린다', () => {
  world(() => block(0, -30, 4, 0.7))
  assert.ok(atSea(0, shoreZ(0) - 1))
  assert.deepEqual(footing(10, -30), { y: DECK, afloat: true })
  assert.deepEqual(footing(0, -30, { y: DECK, airborne: false, afloat: true }), { y: 0.7, afloat: false })
  assert.equal(footing(0, 40).y, groundHeight(0, 40))
})

test('카메라와 캐릭터 사이를 가리는 건물만 찾는다', () => {
  world(() => {
    blockBox(0, 5, 4, 2, 0, Infinity, 4)
    blockBox(9, 5, 4, 2, 0, Infinity, 4)
    block(0, 3, 0.1)
  })
  assert.deepEqual(blocking({ x: 0, y: 2, z: 0 }, { x: 0, y: 2, z: 8 }), [SOLIDS[0]])
  assert.deepEqual(blocking({ x: 0, y: 6, z: 0 }, { x: 0, y: 6, z: 8 }), [])
})

test('바닷가에서 선착장으로 걸어 올라간다', () => {
  world(() => blockBox(0.6, -12.4, 2.3, 12.2, 0, 0.45))
  for (const x of [-0.5, 0, 0.6, 1.2, 1.7]) {
    const at = { x, z: -6 }
    const feet = { y: groundHeight(x, -5.8), airborne: false, afloat: false }
    pushOut(at, feet)
    assert.deepEqual(at, { x, z: -6 })
    assert.equal(footing(x, -6.4, feet).y, 0.45)
  }
})

test('짧게 누르면 보통 점프, 길게 누르면 높은 점프가 된다', () => {
  assert.equal(leap(chargeOf(0.1)), JUMP)
  assert.ok(leap(chargeOf(0.5)) > JUMP)
  assert.equal(chargeOf(5), 1)
  assert.equal(chargeOf(-Infinity), 0)
  assert.ok(leap(1) ** 2 / (2 * GRAVITY) > 3.5)
})

test('경사진 지붕은 용마루가 가장 높고 처마로 갈수록 낮다', () => {
  world(() => blockBox(0, 0, 4, 3, 0, 3.5, undefined, 0.7))
  assert.equal(footing(0, 0, standing(3.5)).y, 3.5)
  assert.ok(Math.abs(footing(0, 1, standing(3)).y - 2.8) < 0.001)
  const outside = { x: 0, z: 1.8 }
  pushOut(outside, standing(0))
  assert.ok(Math.abs(outside.z - 1.9) < 0.001)
})
