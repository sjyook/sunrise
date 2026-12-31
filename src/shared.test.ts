import assert from 'node:assert/strict'
import test from 'node:test'
import {
  FIRST_SUNRISE,
  SUN_RADIUS,
  callsNeeded,
  cleanLook,
  cleanText,
  isBlocked,
  isRoomCode,
  newRoomCode,
  nextSunrise,
  sunAltitude,
  sunIsUp,
  sunUpAt,
} from './shared.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} != ${b}`)

test('실제 한국 시간 방은 매일 7시 38분에 해가 수평선에 닿는다', () => {
  near(sunAltitude(null, FIRST_SUNRISE), -SUN_RADIUS)
  near(sunAltitude(null, FIRST_SUNRISE + 72 * HOUR), -SUN_RADIUS)
  assert.equal(nextSunrise(null, FIRST_SUNRISE - 5 * HOUR), FIRST_SUNRISE)
  assert.equal(nextSunrise(null, FIRST_SUNRISE - 20 * HOUR), FIRST_SUNRISE)
  assert.equal(nextSunrise(null, FIRST_SUNRISE + MINUTE), FIRST_SUNRISE + 24 * HOUR)
  assert.ok(sunAltitude(null, FIRST_SUNRISE - 5 * HOUR) < -10)
  assert.ok(sunAltitude(null, FIRST_SUNRISE + 5 * HOUR) > 20)
  assert.ok(sunAltitude(null, FIRST_SUNRISE + 13 * HOUR) < -10)
})

test('원하는 시각 방은 정한 순간에 해가 뜨고 그 뒤로 지지 않는다', () => {
  const sunrise = Date.UTC(2026, 11, 31, 3, 0)
  near(sunAltitude(sunrise, sunrise), -SUN_RADIUS)
  assert.equal(nextSunrise(sunrise, sunrise - MINUTE), sunrise)
  assert.equal(nextSunrise(sunrise, sunrise + MINUTE), null)
  assert.ok(sunAltitude(sunrise, sunrise + 20 * HOUR) > 10)
})

test('하늘은 두 방식 모두 끊기지 않고 이어진다', () => {
  for (const clock of [null, FIRST_SUNRISE]) {
    for (let t = FIRST_SUNRISE - 12 * HOUR; t < FIRST_SUNRISE + 36 * HOUR; t += 5000) {
      assert.ok(Math.abs(sunAltitude(clock, t + 5000) - sunAltitude(clock, t)) < 0.7)
    }
  }
})

test('소원 크레딧은 해가 수평선을 완전히 벗어난 아침에만 시작한다', () => {
  for (const clock of [null, FIRST_SUNRISE]) {
    const up = sunUpAt(clock, FIRST_SUNRISE)
    assert.equal(up, FIRST_SUNRISE + (clock === null ? 2 : 1) * MINUTE)
    assert.equal(sunIsUp(clock, up - 1000), false)
    assert.equal(sunIsUp(clock, up), true)
    assert.equal(sunIsUp(clock, FIRST_SUNRISE + 40 * MINUTE), false)
    assert.equal(sunIsUp(clock, FIRST_SUNRISE + 9.4 * HOUR), false)
  }
})

test('해는 방에 있는 사람 절반 넘게 불러야 뜬다', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 40].map(callsNeeded), [1, 2, 2, 3, 3, 21])
})

test('방 코드는 만들 때마다 다르고 형식이 틀리면 거른다', () => {
  const codes = new Set(Array.from({ length: 500 }, newRoomCode))
  assert.equal(codes.size, 500)
  for (const code of codes) assert.ok(isRoomCode(code), code)
  for (const bad of ['', '1', 'all', 'ABCDEFGHJK', 'abcdefghijk', '../../rooms']) assert.equal(isRoomCode(bad), false, bad)
})

test('일반적인 새해 소원은 통과하고 욕설, 링크, 연락처는 막는다', () => {
  for (const ok of ['올해는 다시 발전하는 한 해!', '또다시발표해도 합격', '강아지가 건강하게 해주세요', '2027년 1월 1일 결혼합니다']) {
    assert.equal(isBlocked(ok), false, ok)
  }
  for (const bad of ['시발', '시1발', '병.신', 'https://spam.kr', '010-1234-5678 연락주세요']) {
    assert.equal(isBlocked(bad), true, bad)
  }
})

test('외형과 글은 허용 범위로 정리한다', () => {
  assert.deepEqual(cleanLook({ animal: 99, fur: 2, face: '1', hat: -1, outfit: 1.5 }), {
    animal: 0, fur: 2, face: 0, outfit: 0, color: 0, hat: 0, prop: 0,
  })
  assert.equal(cleanText('  새해\n\u200b 복  ', 10), '새해 복')
  assert.equal(cleanText('😀😀😀', 2), '😀😀')
})
