export const ANIMALS = [
  { id: 'rat', name: '쥐', fur: 1 },
  { id: 'ox', name: '소', fur: 7 },
  { id: 'tiger', name: '호랑이', fur: 4 },
  { id: 'rabbit', name: '토끼', fur: 0 },
  { id: 'dragon', name: '용', fur: 9 },
  { id: 'snake', name: '뱀', fur: 8 },
  { id: 'horse', name: '말', fur: 6 },
  { id: 'sheep', name: '양', fur: 0 },
  { id: 'monkey', name: '원숭이', fur: 7 },
  { id: 'rooster', name: '닭', fur: 0 },
  { id: 'dog', name: '개', fur: 5 },
  { id: 'pig', name: '돼지', fur: 3 },
] as const

export const CAT = ANIMALS.length

export const FURS = [
  { name: '흰떡', hex: '#fff7ee' },
  { name: '은회색', hex: '#b4b8c9' },
  { name: '흑임자', hex: '#5a5364' },
  { name: '복숭아', hex: '#ffb9b5' },
  { name: '감귤', hex: '#ffa345' },
  { name: '콩고물', hex: '#eec27e' },
  { name: '밤색', hex: '#b9754a' },
  { name: '팥색', hex: '#94614f' },
  { name: '새싹', hex: '#a9d46b' },
  { name: '옥색', hex: '#55c3a6' },
  { name: '하늘', hex: '#8cc7f0' },
  { name: '등꽃', hex: '#bfa6ea' },
] as const

export const FACES = ['차분', '활짝', '반짝', '윙크', '졸림', '깜짝', '수줍', '뭉클', '메롱', '의욕'] as const

export const OUTFITS = ['맨몸', '색동저고리', '치마저고리', '두루마기', '털배자', '롱패딩', '니트', '후드티', '멜빵바지'] as const

export const CLOTHES = [
  { name: '다홍', hex: '#ee4f4b' },
  { name: '유자', hex: '#ffc53d' },
  { name: '쪽빛', hex: '#3a66c4' },
  { name: '비취', hex: '#2fa58c' },
  { name: '진달래', hex: '#f07fae' },
  { name: '가지', hex: '#7b5bb5' },
  { name: '구름', hex: '#f4f4f8' },
  { name: '먹색', hex: '#3b3f56' },
] as const

export const HATS = ['없음', '갓', '족두리', '방울모자', '귀마개', '화관', '해님띠', '고깔'] as const

export const PROPS = ['없음', '목도리', '복주머니', '동글안경', '나비넥타이', '어묵꼬치', '잠자리채'] as const
export const NET = PROPS.indexOf('잠자리채')

export const EMOTES = [
  { id: 'pet', name: '쓰다듬기', seconds: 2.6 },
  { id: 'clap', name: '박수', seconds: 2.6 },
  { id: 'jump', name: '방방', seconds: 2.6 },
  { id: 'wave', name: '인사', seconds: 2.4 },
  { id: 'bow', name: '세배', seconds: 7.2 },
  { id: 'dance', name: '춤', seconds: 5 },
  { id: 'sit', name: '앉기', seconds: 3600 },
  { id: 'bonk', name: '에쿵', seconds: 2.4 },
  { id: 'wish', name: '소원 빌기', seconds: 4.5 },
  { id: 'gift', name: '세뱃돈', seconds: 1.8 },
  { id: 'swing', name: '휘두르기', seconds: 0.44 },
] as const

export type EmoteId = (typeof EMOTES)[number]['id']

export type Look = {
  animal: number
  fur: number
  face: number
  outfit: number
  color: number
  hat: number
  prop: number
}

export type Player = { id: number; name: string; look: Look; x: number; z: number; r: number; sit: boolean }
export type Wish = { id: number; name: string; animal: number; text: string }

export type Talk = { id: number; name: string; text: string }

export type RoomInfo = { code: string; sunrise: SunClock; full: boolean }

export type ClientMessage =
  | { t: 'join'; name: string; look: Look; x: number; z: number; r: number }
  | { t: 'move'; x: number; z: number; r: number }
  | { t: 'emote'; e: EmoteId; to?: number }
  | { t: 'hop'; again?: boolean; power?: number }
  | { t: 'gift'; to: number }
  | { t: 'wish'; text: string }
  | { t: 'say'; text: string }
  | { t: 'typing'; on: boolean }
  | { t: 'report'; wish: number }
  | { t: 'call' }

export type ServerMessage =
  | { t: 'hi'; id: number; now: number; sunrise: SunClock; players: Player[]; wishes: Wish[]; total: number; talks: Talk[] }
  | { t: 'join'; player: Player }
  | { t: 'leave'; id: number }
  | { t: 'move'; p: [id: number, x: number, z: number, r: number][] }
  | { t: 'emote'; id: number; e: EmoteId; to?: number }
  | { t: 'hop'; id: number; again: boolean; power: number }
  | { t: 'gift'; id: number; to: number; won: number }
  | { t: 'wish'; by: number; wish: Wish; total: number }
  | ({ t: 'say' } & Talk)
  | { t: 'typing'; id: number; on: boolean }
  | { t: 'notice'; text: string }
  | { t: 'call'; by?: number; called: number; need: number }
  | { t: 'sun'; sunrise: number }

export const ROOM_CAPACITY = 40
export const NAME_LENGTH = 10
export const WISH_LENGTH = 60
export const SAY_LENGTH = 40
export const SAY_INTERVAL = 600
export const TALKS_KEPT = 50
export const WISHES_PER_PAGE = 50
export const GIFTS = [1000, 5000, 10000, 50000] as const
export const BOUNDS = { minX: -42, maxX: 42, minZ: -64, maxZ: 52 }

const LOOK_SIZES: Look = {
  animal: ANIMALS.length,
  fur: FURS.length,
  face: FACES.length,
  outfit: OUTFITS.length,
  color: CLOTHES.length,
  hat: HATS.length,
  prop: PROPS.length,
}

export function cleanLook(input: unknown): Look {
  const source = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const look = {} as Look
  for (const key of Object.keys(LOOK_SIZES) as (keyof Look)[]) {
    const value = source[key]
    look[key] = Number.isInteger(value) && (value as number) >= 0 && (value as number) < LOOK_SIZES[key] ? (value as number) : 0
  }
  return look
}

export function randomLook(): Look {
  const pick = (n: number) => Math.floor(Math.random() * n)
  const animal = pick(ANIMALS.length)
  return {
    animal,
    fur: ANIMALS[animal].fur,
    face: pick(FACES.length),
    outfit: 1 + pick(OUTFITS.length - 1),
    color: pick(CLOTHES.length),
    hat: pick(HATS.length),
    prop: pick(PROPS.length),
  }
}

export function clamp(value: unknown, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : 0
  return Math.min(max, Math.max(min, n))
}

const BLOCKED =
  /씨발|(?<!다)시발(?!점|역)|씨팔|ㅅㅂ|ㅆㅂ|씹|좆|병신(?!년)|ㅂㅅ|개새끼|개색기|지랄|ㅈㄹ|창녀|느금마|니애미|니미럴|엠창|한남충|김치녀|틀딱|섹스|야동|fuck|bitch|nigg|https?:|www\.|\.com|01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/i

export function isBlocked(text: string): boolean {
  return BLOCKED.test(text) || BLOCKED.test(text.replace(/[^\p{L}\s]/gu, ''))
}

export function cleanText(input: unknown, maxLength: number): string {
  if (typeof input !== 'string') return ''
  const flat = input
    .normalize('NFC')
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim()
  return [...flat].slice(0, maxLength).join('')
}

const ROOM_CODE = /^[a-z2-9]{10}$/
export const isRoomCode = (code: string) => ROOM_CODE.test(code)

export function newRoomCode(): string {
  const letters = 'abcdefghijkmnpqrstuvwxyz23456789'
  return [...crypto.getRandomValues(new Uint8Array(10))].map((n) => letters[n % letters.length]).join('')
}

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const KST = 9 * 60 * MINUTE
const REAL_SUNRISE = (7 * 60 + 38) * MINUTE
const CREDITS_WINDOW = 30
export const MAX_WAIT = DAY
export const SUN_RADIUS = 2.4
export const FIRST_SUNRISE = Date.UTC(2026, 11, 31, 22, 38)

export type SunClock = number | null

type Keys = [minutes: number, altitude: number][]
const CHOSEN_RISE = 1
const REAL_RISE = 2
const CHOSEN_DAY: Keys = [[-10, -14], [-4, -8], [0, -SUN_RADIUS], [CHOSEN_RISE, SUN_RADIUS], [1.6, 4], [10, 15]]
const REAL_DAY: Keys = [[-75, -14], [-25, -8], [0, -SUN_RADIUS], [REAL_RISE, SUN_RADIUS], [2.6, 3.6], [12, 15], [290, 30], [460, 22], [545, 8], [573, 0], [612, -8], [660, -14]]

export const sunriseOf = (clock: SunClock, now: number) => clock ?? Math.floor((now + KST) / DAY) * DAY - KST + REAL_SUNRISE
export const minutesSinceSunrise = (clock: SunClock, now: number) => (now - sunriseOf(clock, now)) / MINUTE

export const sunUpAt = (clock: SunClock, now: number) => sunriseOf(clock, now) + (clock === null ? REAL_RISE : CHOSEN_RISE) * MINUTE

export const CALL_LEAD = 10_000
export const callsNeeded = (players: number) => Math.floor(players / 2) + 1

export function sunAltitude(clock: SunClock, now: number): number {
  const keys = clock === null ? REAL_DAY : CHOSEN_DAY
  const minutes = minutesSinceSunrise(clock, now)
  const next = keys.findIndex(([at]) => at > minutes)
  if (next === 0) return keys[0][1]
  if (next < 0) return keys[keys.length - 1][1]
  const [m0, a0] = keys[next - 1]
  const [m1, a1] = keys[next]
  return a0 + ((a1 - a0) * (minutes - m0)) / (m1 - m0)
}

export function sunWestward(clock: SunClock, now: number): number {
  if (clock !== null) return 0
  const minutes = minutesSinceSunrise(clock, now)
  return clamp((minutes - 60) / 460, 0, 1) * (1 - clamp((minutes - 700) / 200, 0, 1))
}

export const sunIsUp = (clock: SunClock, now: number) => sunAltitude(clock, now) >= SUN_RADIUS && minutesSinceSunrise(clock, now) < CREDITS_WINDOW

export function nextSunrise(clock: SunClock, now: number): number | null {
  const sunrise = sunriseOf(clock, now)
  if (now < sunrise) return sunrise
  return clock === null ? sunrise + DAY : null
}
