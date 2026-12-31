import * as THREE from 'three'
import {
  BOUNDS, CALL_LEAD, CAT, EMOTES, FIRST_SUNRISE, SAY_INTERVAL, SUN_RADIUS, TALKS_KEPT, clamp, isBlocked, sunAltitude, sunIsUp, sunWestward, sunriseOf,
  type EmoteId, type Look, type Player, type RoomInfo, type ServerMessage, type SunClock, type Talk, type Wish,
} from '../shared.ts'
import { BONK_AT, createCharacter, createPouch, type Character } from './character.ts'
import { createCredits } from './credits.ts'
import { createFireworks, createLanterns, createSparks, createWaves } from './effects.ts'
import { GRAVITY, atSea, chargeOf, footing, leap, perch, pushOut, type Feet } from './footing.ts'
import { frame, onFrame } from './frame.ts'
import { createJoystick } from './joystick.ts'
import { createBeach, createBoat } from './landscape.ts'
import { connect, createRoom, findRoom, findWishes } from './net.ts'
import { clearView, groundHeight } from './scenery.ts'
import { createStage } from './stage.ts'
import { createUi } from './ui.ts'

type Avatar = {
  id: number
  character: Character
  at: THREE.Vector3
  goal: THREE.Vector3
  turn: number
  goalTurn: number
  speed: number
  emote: EmoteId | null
  since: number
  pettedUntil: number
  quietAt: number
  bonkAt: number
  swungAt: number
  feet: Feet
  rise: number
  landedAt: number
  tootedAt: number
  typingUntil: number
  boat: THREE.Group | null
  hitAt: number
  hurt: boolean
  holdsUntil: number
  said: string
  label: HTMLSpanElement
}

const WALK_SPEED = 3.3
const RUN_SPEED = 6.2
const SAIL_SPEED = 3.2
const FAST_SAIL_SPEED = 5.6
const FAR_FROM_FIRE = 11
const TELEPORT_DISTANCE = 8
const JUMP_HEADROOM = 1.3
const LAPSE_SECONDS = 8
const LAPSE_FROM = 600_000
const TRAIN_ROOF = 3.3
const TOOT_HEARD = 14
const TYPING_REPEAT = 2
const TYPING_SHOWN = 3.5
const BOAT_COLORS = ['#ee4f4b', '#3a66c4', '#2fa58c', '#ffc53d', '#f07fae', '#7b5bb5']
const BOAT_DISTANCE = 1.75
const PET_DISTANCE = 0.98
const PET_SEARCH = 9
const CAT_ID = -1
const BUBBLE_MARGIN = 10
const SETTLE_SECONDS = 20
const CREDITS_TURN_SECONDS = 4
const SWING_SECONDS = 0.4
const SWING_LANDS = 0.26
const SWING_REACH = 1.9
const GIFT_LEAVES = 0.6
const GIFT_LANDS = 1.15
const GIFT_HELD = 2.4
const LOBBY_ALTITUDE = 0.6

const canvas = document.getElementById('view') as HTMLCanvasElement
const names = document.getElementById('names')!
const stage = createStage(canvas)
const { scene, camera } = stage
const beach = createBeach()
scene.add(beach.group)
const sparks = createSparks(scene)
const lanterns = createLanterns(scene)
const waves = createWaves()
const fireworks = createFireworks(scene, () => waves.boom())
const credits = createCredits()

const avatars = new Map<number, Avatar>()
const debugAltitude = import.meta.env.DEV ? new URLSearchParams(location.search).get('alt') : null
const debugPlace = import.meta.env.DEV ? (new URLSearchParams(location.search).get('at')?.split(',').map(Number) as [number, number] | undefined) : null
let time = 0
let clockOffset = 0
let myId = 0
let joined = false
let enteredAt = 0
let creditsAt = -Infinity
let creditsShown = false
let myWishes: Wish[] = []
let talks: Talk[] = []
let saidAt = -Infinity
const myIds = new Set<number>()
const muted = new Set<number>()
let typedAt = -Infinity
let online = false
let room = ''
let clock: SunClock = null
let lapse = { from: 0, at: -Infinity }
let calls = { called: 0, need: 1, mine: false }
let totalWishes = 0
let lastAltitude: number | null = null
let sky: { altitude: number; west: number } | null = null
let walkTo: THREE.Vector3 | null = null
let visiting: { id: number; emote: 'pet' | 'gift' } | null = null
const gifts = new Set<{ from: Avatar; to: Avatar; won: number; at: number; landed: boolean; pouch: ReturnType<typeof createPouch> }>()
let purse = Number(localStorage.getItem('sunrise-purse')) || 0
const keys = new Set<string>()
const joystick = createJoystick(document.getElementById('stick')!)
const view = { yaw: 0, pitch: 0.13, distance: 8.2, focus: new THREE.Vector3(0, 1, 5), close: 1, shiftX: 0, shiftY: 0 }
let boarded = false

const serverNow = () => Date.now() + clockOffset
const mode = () => document.body.dataset.mode

const ui = createUi({
  create: async (after) => {
    openRoom(await createRoom(after))
    history.replaceState(null, '', inviteUrl())
  },
  invite: () => invite(),
  look: (look) => {
    dress(me, look)
  },
  enter: () => {
    joined = true
    enteredAt = time
    me.goalTurn = Math.PI
    view.yaw = 0
    announce()
  },
  edit: () => {
    joystick.release()
    walkTo = null
    visiting = null
    stopEmote(me)
    me.goalTurn = 0
  },
  emote: (emote) => perform(emote),
  hop: (down) => (down ? readyHop() : releaseHop()),
  takeNet: () => void announce(),
  wish: (text) => {
    if (!send({ t: 'wish', text })) return ui.toast('연결이 끊겼어요. 다시 연결되면 띄워 주세요.')
    perform('wish')
  },
  say: (text) => {
    const problem = isBlocked(text) ? '욕설, 링크, 연락처는 말할 수 없어요.'
      : (time - saidAt) * 1000 < SAY_INTERVAL ? '조금만 천천히 말해 주세요.'
      : send({ t: 'say', text }) ? '' : '연결이 끊겼어요. 다시 연결되면 말해 주세요.'
    if (problem) ui.toast(problem)
    else saidAt = time
    return !problem
  },
  typing: (on) => {
    if (on ? time - typedAt < TYPING_REPEAT : typedAt === -Infinity) return
    typedAt = on ? time : -Infinity
    me.typingUntil = on ? time + TYPING_SHOWN : 0
    send({ t: 'typing', on })
  },
  readTalk: (id) => {
    const talk = talks.findLast((entry) => entry.id === id)
    if (talk && !myIds.has(id)) readTalk(id, talk.name, talk.text)
  },
  report: (id) => {
    if (!send({ t: 'report', wish: id })) return ui.toast('연결이 끊겼어요. 다시 연결되면 신고해 주세요.')
    lanterns.remove(id)
    myWishes = myWishes.filter((wish) => wish.id !== id)
  },
  sound: (on) => void waves.play(on),
  back: () => goBack(),
  call: () => {
    if (!send({ t: 'call' })) ui.toast('연결이 끊겼어요. 다시 연결되면 불러 주세요.')
  },
  wishes: async (before) => (await findWishes(room, before)).map((wish) => ({ ...wish, mine: myWishes.some(({ id }) => id === wish.id) })),
  mode: () => measure(),
})

function createAvatar(id: number, name: string, look: Look, x: number, z: number, turn: number): Avatar {
  const character = createCharacter(look)
  scene.add(character.root)
  const label = document.createElement('span')
  label.textContent = name
  names.append(label)
  const avatar: Avatar = {
    id, character, label, turn, goalTurn: turn, speed: 0, emote: null, since: 0, pettedUntil: 0, quietAt: 0, bonkAt: Infinity, swungAt: -Infinity, feet: { ...footing(x, z), airborne: false }, rise: 0, landedAt: -Infinity, tootedAt: -Infinity, typingUntil: 0, boat: null, hitAt: Infinity, hurt: false, holdsUntil: 0, said: '',
    at: new THREE.Vector3(x, footing(x, z).y, z),
    goal: new THREE.Vector3(x, 0, z),
  }
  character.root.position.copy(avatar.at)
  character.root.rotation.y = turn
  return avatar
}

function dress(avatar: Avatar, look: Look) {
  avatar.character.dispose()
  avatar.character = createCharacter(look)
  avatar.character.root.position.copy(avatar.at)
  avatar.character.root.rotation.y = avatar.turn
  scene.add(avatar.character.root)
}

const byTheFire = (): [number, number] => [(Math.random() - 0.5) * 7, 1.5 + Math.random() * 3.5]
const me = createAvatar(0, ui.name(), ui.look(), ...(debugPlace ?? byTheFire()), 0)
me.label.className = 'me'
const cat = createAvatar(CAT_ID, '지각한 고양이', { animal: CAT, fur: 5, face: 4, outfit: 0, color: 0, hat: 0, prop: 1 }, -3.9, -1.2, 1)
avatars.set(CAT_ID, cat)

const announce = () => joined && send({ t: 'join', name: ui.name(), look: ui.look(), x: me.at.x, z: me.at.z, r: me.goalTurn })

const everyone = () => [me, ...avatars.values()]
const find = (id: number) => (id === myId ? me : avatars.get(id))

function showPeople() {
  ui.people(avatars.size - 1 + (joined ? 1 : 0), totalWishes, online)
}

function upsert(player: Player) {
  if (player.id === myId) {
    me.label.textContent = player.name
    return
  }
  removeAvatar(player.id)
  const avatar = createAvatar(player.id, player.name, player.look, player.x, player.z, player.r)
  if (player.sit) startEmote(avatar, 'sit')
  avatars.set(player.id, avatar)
  avatar.label.toggleAttribute('data-muted', muted.has(player.id))
}

function mute(id: number, on: boolean) {
  if (on) muted.add(id)
  else muted.delete(id)
  showTalks(false)
  const avatar = avatars.get(id)
  if (!avatar) return
  avatar.label.toggleAttribute('data-muted', on)
  if (on) delete avatar.label.dataset.say
}

const showTalks = (fresh: boolean) => ui.talks(talks.filter(({ id }) => !muted.has(id)).map((talk) => ({ ...talk, mine: myIds.has(talk.id) })), fresh)

const readTalk = (id: number, name: string, text: string) => ui.readTalk(name, text, muted.has(id), (on) => mute(id, on))

names.onclick = ({ target }) => {
  const speaker = [...avatars.values()].find(({ label }) => label === target)
  if (!speaker) return
  const { id, said, label } = speaker
  readTalk(id, label.textContent, said)
}

function removeAvatar(id: number) {
  const avatar = avatars.get(id)
  if (!avatar) return
  avatar.character.dispose()
  avatar.label.remove()
  if (avatar.boat) dropBoat(avatar.boat)
  avatars.delete(id)
}

function speak(avatar: Avatar, text: string) {
  avatar.said = text
  avatar.label.dataset.spoke = ''
  avatar.label.dataset.say = text
  avatar.quietAt = time + 3.5 + text.length * 0.1
}

function hearCall(by: number | undefined, called: number, need: number) {
  calls = { called, need, mine: (calls.mine || by === myId) && called < need }
  second = NaN
  const caller = by === undefined ? undefined : find(by)
  if (!caller) return
  startEmote(caller, 'jump')
  if (!muted.has(caller.id)) speak(caller, '해야, 나오너라!')
  if (called < need && caller !== me) ui.toast(`${caller.label.textContent} 님이 같이 해를 부르재요.`)
}

function hurrySun(sunrise: number) {
  lapse = { from: Math.min(clock ?? sunrise, serverNow() + LAPSE_FROM), at: time }
  clock = sunrise
  ui.banner('해가 곧 떠올라요')
  startEmote(cat, 'jump')
  for (const avatar of everyone()) sparks.burst('star', point.copy(avatar.at).add(up(1.6)), 5, 1.2)
}

function shownClock(): SunClock {
  if (clock === null) return null
  return clock + (lapse.from - clock) * Math.max(0, 1 - (time - lapse.at) / LAPSE_SECONDS)
}

function receive(message: ServerMessage) {
  if (message.t === 'hi') {
    for (const id of [...avatars.keys()]) if (id !== CAT_ID) removeAvatar(id)
    myId = message.id
    totalWishes = message.total
    clockOffset = message.now - Date.now()
    clock = message.sunrise
    calls.mine = false
    message.players.forEach(upsert)
    lanterns.reset(message.wishes)
    announce()
    myIds.add(myId)
    talks = message.talks
    showTalks(talks.length > 0)
  } else if (message.t === 'join') upsert(message.player)
  else if (message.t === 'leave') removeAvatar(message.id)
  else if (message.t === 'move') {
    for (const [id, x, z, turn] of message.p) {
      const avatar = id === myId ? undefined : avatars.get(id)
      if (!avatar) continue
      avatar.goal.set(x, 0, z)
      avatar.goalTurn = turn
      stopEmote(avatar)
    }
  } else if (message.t === 'emote') {
    const avatar = avatars.get(message.id)
    if (avatar) startEmote(avatar, message.e, message.to)
  } else if (message.t === 'hop') {
    const avatar = avatars.get(message.id)
    if (avatar) startHop(avatar, message.again, message.power)
  } else if (message.t === 'gift') {
    const from = find(message.id)
    const to = find(message.to)
    if (from && to && !muted.has(from.id)) startGift(from, to, message.won)
  } else if (message.t === 'wish') {
    totalWishes = message.total
    const author = find(message.by)
    const from = author ? author.at.clone().add(up(1.7)) : new THREE.Vector3(0, 1.7, 0)
    lanterns.add(message.wish, { from, since: serverNow() / 1000 })
    if (author === me) {
      myWishes.push(message.wish)
      ui.wishSent()
      ui.toast('소원 풍등을 띄웠어요. 하늘을 올려다보세요.')
    }
  } else if (message.t === 'say') {
    talks = [...talks, { id: message.id, name: message.name, text: message.text }].slice(-TALKS_KEPT)
    showTalks(!muted.has(message.id))
    const speaker = find(message.id)
    if (!speaker || muted.has(message.id)) return
    speak(speaker, message.text)
  } else if (message.t === 'typing') {
    const writer = avatars.get(message.id)
    if (writer) writer.typingUntil = message.on ? time + TYPING_SHOWN : 0
  } else if (message.t === 'notice') ui.toast(message.text)
  else if (message.t === 'call') hearCall(message.by, message.called, message.need)
  else if (message.t === 'sun') hurrySun(message.sunrise)
  showPeople()
}

const { join, send } = connect(receive, (value) => {
  online = value
  showPeople()
})

function startEmote(avatar: Avatar, emote: EmoteId, to?: number) {
  if (emote === 'swing') {
    stopEmote(avatar)
    avatar.swungAt = time
    const target = to === undefined || muted.has(avatar.id) ? undefined : find(to)
    if (target) target.hitAt = time + SWING_LANDS
    return
  }
  avatar.emote = emote
  avatar.since = time
  avatar.bonkAt = emote === 'bonk' ? time + BONK_AT : Infinity
  if (emote !== 'pet' || to === undefined) return
  const target = find(to)
  if (target) target.pettedUntil = time + 2.6
}

function stopEmote(avatar: Avatar) {
  avatar.emote = null
  avatar.bonkAt = Infinity
}

function startHop(avatar: Avatar, again: boolean, power: number) {
  stopEmote(avatar)
  avatar.feet.airborne = true
  avatar.rise = leap(power)
  if (again) toot(avatar)
  else if (power > 0.3) sparks.burst('star', point.copy(avatar.at).add(up(0.2)), Math.round(power * 8), 1.2)
}

function toot(avatar: Avatar) {
  const behind = new THREE.Vector3(-Math.sin(avatar.turn), 0, -Math.cos(avatar.turn))
  point.copy(avatar.at).addScaledVector(behind, 0.5).add(up(0.45))
  sparks.burst('puff', point, 12, 0.6, behind.clone().multiplyScalar(1.5).setY(-0.8))
  sparks.burst('toot', point.addScaledVector(behind, 0.3).add(up(0.25)), 1, 0.1, behind.multiplyScalar(0.4))
  avatar.tootedAt = time
  if (avatar.at.distanceTo(me.at) < TOOT_HEARD) waves.toot()
}

let chargingSince = Infinity
const charged = () => chargeOf(time - chargingSince)
function readyHop() {
  if (me.feet.airborne) hop(0)
  else chargingSince = time
}

function releaseHop() {
  if (chargingSince === Infinity) return
  const power = me.feet.airborne ? 0 : Math.round(charged() * 100) / 100
  chargingSince = Infinity
  hop(power)
}

let hops = 0
function hop(power: number) {
  const again = me.feet.airborne
  if (again && hops > 1) return
  hops = again ? 2 : 1
  startHop(me, again, power)
  send({ t: 'hop', again, power })
}

function startGift(from: Avatar, to: Avatar, won: number) {
  if (from !== me) startEmote(from, 'gift')
  const pouch = createPouch()
  scene.add(pouch)
  gifts.add({ from, to, won, at: time, landed: false, pouch })
}

const palm = new THREE.Vector3()
function carryGifts() {
  for (const gift of gifts) {
    const { from, to, won, pouch } = gift
    const age = time - gift.at
    const flight = clamp((age - GIFT_LEAVES) / (GIFT_LANDS - GIFT_LEAVES), 0, 1)
    palm.set(from.at.x + Math.sin(from.turn) * 0.52, from.character.root.position.y + 0.78, from.at.z + Math.cos(from.turn) * 0.52)
    pouch.position.set(to.at.x, to.character.root.position.y + 2.08 + (flight === 1 ? Math.sin(time * 7) * 0.03 : 0), to.at.z).lerp(palm, 1 - flight)
    pouch.position.y += Math.sin(flight * Math.PI) * 0.5
    pouch.rotation.y = view.yaw + Math.sin(time * 3) * 0.7
    pouch.scale.setScalar(Math.min(1, age * 5, Math.max(0, GIFT_LANDS + GIFT_HELD - age) * 6))
    pouch.visible = (flight < 1 ? from : to).character.root.visible
    if (flight === 1 && !gift.landed) {
      gift.landed = true
      openGift(from, to, won)
    }
    if (age < GIFT_LANDS + GIFT_HELD) continue
    pouch.removeFromParent()
    pouch.geometry.dispose()
    gifts.delete(gift)
  }
}

function openGift(from: Avatar, to: Avatar, won: number) {
  const amount = `${won.toLocaleString('ko')}원`
  to.holdsUntil = time + GIFT_HELD
  sparks.burst('coin', point.copy(to.at).add(up(2)), 12, 1.1)
  if (!to.label.dataset.say && !muted.has(to.id)) {
    to.label.dataset.say = `${amount}!`
    to.quietAt = time + GIFT_HELD
  }
  if (from === me) ui.toast(`${to.label.textContent}에게 세뱃돈 ${amount}을 줬어요.`)
  if (to !== me) return
  purse += won
  localStorage.setItem('sunrise-purse', String(purse))
  ui.toast(`${from.label.textContent}에게 세뱃돈 ${amount}을 받았어요. 모두 ${purse.toLocaleString('ko')}원 모았어요.`)
}

function inFront() {
  const ahead = (at: THREE.Vector3) => (at.x - me.at.x) * Math.sin(me.turn) + (at.z - me.at.z) * Math.cos(me.turn)
  return [...avatars.values()]
    .map((avatar) => ({ avatar, distance: avatar.at.distanceTo(me.at) }))
    .filter(({ avatar, distance }) => distance < SWING_REACH && ahead(avatar.at) > distance * 0.55)
    .sort((a, b) => a.distance - b.distance)[0]?.avatar
}

function ouch(avatar: Avatar) {
  sparks.burst('star', point.copy(avatar.at).add(up(1.75)), 5, 1.1)
  if (avatar.label.dataset.say || muted.has(avatar.id)) return
  avatar.label.dataset.say = '에쿵!'
  avatar.quietAt = time + 1.7
}

function perform(emote: EmoteId) {
  if (emote === 'swing') {
    if (time - me.swungAt < SWING_SECONDS) return
    visiting = null
    const to = inFront()?.id
    startEmote(me, 'swing', to)
    send({ t: 'emote', e: 'swing', to })
    return
  }
  if (emote === 'pet' || emote === 'gift') {
    if (me.emote === 'gift') return
    const near = [...avatars.values()].filter(({ at }) => at.distanceTo(me.at) < PET_SEARCH).sort((a, b) => a.at.distanceTo(me.at) - b.at.distanceTo(me.at))
    const friend = emote === 'pet' ? near[0] : inFront() ?? near.find(({ id }) => id !== CAT_ID) ?? near[0]
    if (!friend) return ui.toast(emote === 'pet' ? '가까이에 있는 친구를 눌러서 쓰다듬어 보세요.' : '가까이에 세뱃돈을 받을 친구가 없어요. 친구 곁으로 가서 다시 눌러 주세요.')
    visiting = { id: friend.id, emote }
    walkTo = null
    return
  }
  walkTo = null
  visiting = null
  if (emote === 'sit' && me.emote === 'sit') return stopEmote(me)
  startEmote(me, emote)
  report(true)
  send({ t: 'emote', e: emote })
}

let reported = { x: NaN, z: NaN, r: NaN, at: 0 }
function report(force = false) {
  if (!joined || (!force && time - reported.at < 0.11)) return
  const { x, z } = me.at
  const r = Math.atan2(Math.sin(me.goalTurn), Math.cos(me.goalTurn))
  if (Math.abs(x - reported.x) + Math.abs(z - reported.z) < 0.004 && Math.abs(r - reported.r) < 0.01) return
  const round = (n: number) => Math.round(n * 100) / 100
  if (send({ t: 'move', x: round(x), z: round(z), r: round(r) })) reported = { x, z, r, at: time }
}

function goBack() {
  stopEmote(me)
  walkTo = null
  visiting = null
  const [x, z] = byTheFire()
  me.at.set(x, groundHeight(x, z), z)
  Object.assign(me.feet, { y: me.at.y, airborne: false, afloat: false })
  view.focus.copy(me.at)
  report(true)
}

function dropBoat(boat: THREE.Group) {
  boat.removeFromParent()
  boat.traverse((child) => child instanceof THREE.Mesh && child.geometry.dispose())
}

function stand(avatar: Avatar, dt: number) {
  const { at, feet } = avatar
  if (avatar === me) {
    dodgeTrain()
    pushOut(at, feet)
  }
  const floor = footing(at.x, at.z, avatar === me ? feet : undefined)
  feet.afloat = floor.afloat
  if (floor.afloat) floor.y += Math.sin(time * 1.6 + avatar.id) * 0.035
  if (!feet.airborne && feet.y - floor.y > 0.6) {
    feet.airborne = true
    avatar.rise = 0
  }
  if (feet.airborne) {
    avatar.rise -= GRAVITY * dt
    feet.y += avatar.rise * dt
    if (avatar.rise < 0 && feet.y <= floor.y) {
      feet.airborne = false
      avatar.landedAt = time
      if (floor.afloat) sparks.burst('foam', point.set(at.x, 0.1, at.z), 8, 1.8)
    }
  }
  if (!feet.airborne) feet.y += (floor.y - feet.y) * (1 - Math.exp(-dt * 20))
  at.y = feet.y
  sail(avatar, dt)
}

function sail(avatar: Avatar, dt: number) {
  const { at, feet } = avatar
  if (feet.afloat && !avatar.boat) {
    avatar.boat = createBoat(BOAT_COLORS[(avatar === me ? myId : avatar.id) % BOAT_COLORS.length])
    scene.add(avatar.boat)
  }
  if (!avatar.boat) return
  avatar.boat.visible = feet.afloat
  if (!feet.afloat) return
  avatar.boat.position.set(at.x, feet.airborne ? 0 : at.y - 0.06, at.z)
  avatar.boat.rotation.set(Math.sin(time * 1.3 + avatar.id) * 0.025 - avatar.speed * 0.012, avatar.turn, Math.sin(time * 1.1 + avatar.id) * 0.04, 'YXZ')
  if (avatar.speed > 1.5 && Math.random() < dt * avatar.speed * 3) sparks.burst('foam', point.set(at.x - Math.sin(avatar.turn) * 1.5, -0.05, at.z - Math.cos(avatar.turn) * 1.5), 1, 0.7)
  if (avatar !== me || boarded) return
  boarded = true
  ui.toast('배를 탔어요. 바닷가나 섬에 닿으면 내려요.')
}

let trainX = 0
function dodgeTrain() {
  const { train } = beach
  const side = me.at.z - train.position.z
  const rolled = train.position.x - trainX
  trainX = train.position.x
  if (train.visible && Math.abs(rolled) < 1 && Math.abs(side) < 1.12 && Math.abs(me.at.x - trainX) < 9 && !me.feet.airborne && me.feet.y > TRAIN_ROOF) me.at.x = clamp(me.at.x + rolled, BOUNDS.minX, BOUNDS.maxX)
  if (!train.visible || Math.abs(side) > 1.35 || Math.abs(me.at.x - train.position.x) > 9.4 || me.feet.y > TRAIN_ROOF) return
  me.at.z = train.position.z + (side < 0 ? -1.45 : 1.45)
  walkTo = null
  visiting = null
  if (!me.hurt) me.hitAt = time
}

const hurried = () => mode() === 'play' && (keys.has('ShiftLeft') || keys.has('ShiftRight'))
const step = new THREE.Vector3()
function walk(dt: number) {
  const forward = Number(keys.has('ArrowUp') || keys.has('KeyW')) - Number(keys.has('ArrowDown') || keys.has('KeyS'))
  const side = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'))
  step.set(0, 0, 0)
  if (mode() !== 'play') return
  const hurry = ui.running() || hurried()
  const { afloat } = me.feet
  const pace = (afloat ? (hurry ? FAST_SAIL_SPEED : SAIL_SPEED) : hurry ? RUN_SPEED : WALK_SPEED) * dt
  joystick.follow(side, -forward)
  const { tilt } = joystick
  if (forward || side || tilt.x || tilt.y) {
    walkTo = null
    visiting = null
    step.set(side + tilt.x, 0, tilt.y - forward).clampLength(0, 1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, view.yaw).multiplyScalar(pace)
  } else {
    const friend = visiting ? avatars.get(visiting.id) : undefined
    const goal = friend ? friend.at : walkTo
    if (!goal) {
      visiting = null
      report()
      return
    }
    step.subVectors(goal, me.at).setY(0)
    const left = step.length() - (!friend ? 0 : afloat ? BOAT_DISTANCE : PET_DISTANCE)
    if (friend) me.goalTurn = Math.atan2(step.x, step.z)
    if (left < 0.05) {
      if (friend && visiting) {
        const { emote } = visiting
        visiting = null
        startEmote(me, emote, friend.id)
        report(true)
        const sent = send(emote === 'gift' ? { t: 'gift', to: friend.id } : { t: 'emote', e: 'pet', to: friend.id })
        if (!sent && emote === 'gift') ui.toast('연결이 끊겼어요. 다시 연결되면 세뱃돈을 주세요.')
      }
      walkTo = null
      report()
      return
    }
    step.setLength(Math.min(left, pace))
  }
  stopEmote(me)
  const before = me.at.clone()
  me.goalTurn = Math.atan2(step.x, step.z)
  if (afloat && !visiting && !walkTo) {
    const oars = step.length()
    step.set(Math.sin(me.turn), 0, Math.cos(me.turn)).multiplyScalar(oars * Math.max(0.2, Math.cos(me.goalTurn - me.turn)))
  }
  me.at.add(step)
  pushOut(me.at, me.feet)
  const ashore = !afloat && !me.feet.airborne && perch(before.x, before.z, me.feet.y) === undefined
  if (ashore && atSea(me.at.x, me.at.z) && perch(me.at.x, me.at.z, me.feet.y) === undefined) {
    me.at.z = before.z
    if (atSea(me.at.x, me.at.z)) me.at.x = before.x
  }
  me.at.x = clamp(me.at.x, BOUNDS.minX, BOUNDS.maxX)
  me.at.z = clamp(me.at.z, BOUNDS.minZ, BOUNDS.maxZ)
  if (before.distanceTo(me.at) < step.length() * 0.15) {
    walkTo = null
    visiting = null
  }
  report()
}

const point = new THREE.Vector3()
const above = new THREE.Vector3()
const up = (height: number) => above.set(0, height, 0)
function animate(avatar: Avatar, dt: number) {
  const { at, character } = avatar
  const { root } = character
  if (avatar !== me) {
    const near = Math.hypot(avatar.goal.x - at.x, avatar.goal.z - at.z) > TELEPORT_DISTANCE ? 1 : 1 - Math.exp(-dt * 9)
    at.x += (avatar.goal.x - at.x) * near
    at.z += (avatar.goal.z - at.z) * near
  }
  const moved = Math.hypot(at.x - root.position.x, at.z - root.position.z) / Math.max(dt, 0.001)
  avatar.speed += (Math.min(moved, avatar.feet.afloat ? FAST_SAIL_SPEED : RUN_SPEED) - avatar.speed) * (1 - Math.exp(-dt * 14))
  const applauding = credits.playing() && avatar.speed < 0.2
  const goalTurn = applauding ? 0 : avatar.goalTurn
  const delta = Math.atan2(Math.sin(goalTurn - avatar.turn), Math.cos(goalTurn - avatar.turn))
  avatar.turn += delta * (1 - Math.exp(-dt * (applauding ? 3 : avatar.feet.afloat ? 4 : 11)))
  stand(avatar, dt)
  root.position.copy(at)
  root.rotation.y = avatar.turn

  const age = time - avatar.since
  if (avatar.emote && age > EMOTES.find((e) => e.id === avatar.emote)!.seconds) stopEmote(avatar)
  if (time > avatar.quietAt) delete avatar.label.dataset.say
  avatar.label.toggleAttribute('data-typing', time < avatar.typingUntil && !avatar.label.dataset.say && !muted.has(avatar.id))
  if (time >= avatar.bonkAt) {
    avatar.bonkAt = Infinity
    ouch(avatar)
  }
  if (time >= avatar.hitAt && !avatar.hurt) ouch(avatar)
  avatar.hurt = time >= avatar.hitAt
  const petted = time < avatar.pettedUntil
  const { afloat, airborne } = avatar.feet
  const emote = applauding ? 'clap' : avatar.emote ?? (afloat ? 'sit' : null)
  if (petted && Math.random() < dt * 7) sparks.burst('heart', point.copy(at).add(up(1.65)), 1)
  if ((emote === 'clap' || emote === 'dance') && Math.random() < dt * (applauding ? 0.5 : 4)) sparks.burst('star', point.copy(at).add(up(1.5)), 1, 0.9)
  const lift = character.update({ time, dt, speed: afloat ? 0 : avatar.speed, emote, since: applauding ? time + (avatar.id % 10) * 0.13 : age, petted, swung: time - avatar.swungAt, airborne, landed: time - avatar.landedAt, tooted: time - avatar.tootedAt, charge: avatar === me ? charged() : 0, hurt: avatar.hurt ? time - avatar.hitAt : Infinity, holding: time < avatar.holdsUntil })
  root.visible = avatar === me || (mode() === 'play' ? camera.position.distanceTo(at) > camera.position.distanceTo(me.at) * 0.62 : at.z < me.at.z - 1.6)

  point.set(at.x, root.position.y + 1.95 + Math.max(0, lift - 0.2) + (time < avatar.holdsUntil ? 0.5 : 0), at.z).project(camera)
  const seen = root.visible && point.z < 1 && camera.position.distanceTo(at) < 26
  avatar.label.style.visibility = seen ? '' : 'hidden'
  if (!seen) return
  const x = (point.x * 0.5 + 0.5) * frame.width
  avatar.label.style.transform = `translate(${x}px, ${(-point.y * 0.5 + 0.5) * frame.height}px) translate(-50%, -100%)`
  const { say } = avatar.label.dataset
  avatar.label.style.zIndex = String((say ? 100 : 50) - Math.round(camera.position.distanceTo(at)))
  if (say) avatar.label.style.setProperty('--lean', `${bubbleLean(x, say) * -100}%`)
}

function bubbleLean(x: number, text: string) {
  const width = Math.min(250, frame.width * 0.62, text.length * 18 + 32)
  const inside = clamp(0.5, (x + width + BUBBLE_MARGIN - frame.width) / width, (x - BUBBLE_MARGIN) / width)
  return clamp(inside, 0.12, 0.88)
}

function measure() {
  if (mode() === 'play') {
    view.shiftX = 0
    view.shiftY = 0
    return
  }
  const box = document.getElementById(mode() === 'create' ? 'lobby' : 'closet')!.getBoundingClientRect()
  const sheet = box.width > frame.width * 0.9
  view.shiftX = sheet ? 0 : (frame.width - box.left) / 2
  view.shiftY = sheet ? (frame.height - box.top) / 2 - 44 : 0
}
onFrame(measure)

const shift = { x: 0, y: 0 }
const look = new THREE.Vector3()
function moveCamera(dt: number) {
  const editing = mode() !== 'play'
  const ease = 1 - Math.exp(-dt * 4.5)
  view.close += ((editing ? 1 : 0) - view.close) * ease
  shift.x += (view.shiftX - shift.x) * ease
  shift.y += (view.shiftY - shift.y) * ease
  const ease8 = 1 - Math.exp(-dt * 8)
  view.focus.x += (me.at.x - view.focus.x) * ease8
  view.focus.z += (me.at.z - view.focus.z) * ease8
  const height = me.feet.airborne ? clamp(view.focus.y, me.at.y - JUMP_HEADROOM, me.at.y) : me.at.y
  view.focus.y += (height - view.focus.y) * (1 - Math.exp(-dt * (me.feet.airborne ? 9 : 5)))
  if (credits.playing() && time - creditsAt < CREDITS_TURN_SECONDS) {
    const turn = 1 - Math.exp(-dt * 1.6)
    view.yaw += (Math.round(view.yaw / (Math.PI * 2)) * Math.PI * 2 - view.yaw) * turn
    view.pitch += (-0.04 - view.pitch) * turn
  }
  const portraitScreen = frame.width < frame.height
  const yaw = view.yaw * (1 - view.close)
  const pitch = THREE.MathUtils.lerp(view.pitch, 0.04, view.close)
  const distance = THREE.MathUtils.lerp(view.distance, portraitScreen ? 6.3 : 4.6, view.close)
  look.set(view.focus.x, view.focus.y + THREE.MathUtils.lerp(1.95, 0.95, view.close), view.focus.z)
  camera.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * distance, look.y + Math.sin(pitch) * distance, look.z + Math.cos(yaw) * Math.cos(pitch) * distance)
  camera.position.y = Math.max(0.35, camera.position.y, groundHeight(camera.position.x, camera.position.z) + 0.35)
  camera.lookAt(look)
  stage.shift(shift.x, shift.y)
}

const pointers = new Map<number, { x: number; y: number }>()
let travelled = 0
let pinch = 0

canvas.onpointerdown = (event) => {
  canvas.setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (pointers.size === 1) travelled = 0
  else travelled = 99
  pinch = spread()
}
canvas.onpointermove = (event) => {
  const last = pointers.get(event.pointerId)
  if (!last) {
    canvas.style.cursor = mode() === 'play' && (pickLantern(event) || pickAvatar(event)) ? 'pointer' : ''
    return
  }
  const dx = event.clientX - last.x
  const dy = event.clientY - last.y
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  travelled += Math.hypot(dx, dy)
  if (pointers.size === 2) {
    const now = spread()
    view.distance = clamp(view.distance * (pinch / now), 3.4, 16)
    pinch = now
  } else if (mode() !== 'play') me.turn = me.goalTurn = me.turn + dx * 0.012
  else if (travelled > 6) {
    view.yaw -= dx * 0.005
    view.pitch = clamp(view.pitch + dy * 0.0035, -0.16, 1.1)
  }
}
canvas.onpointerup = (event) => {
  if (pointers.delete(event.pointerId) && pointers.size === 0 && travelled <= 6 && mode() === 'play') tap(event)
}
canvas.onpointercancel = (event) => void pointers.delete(event.pointerId)
canvas.addEventListener('wheel', (event) => {
  event.preventDefault()
  view.distance = clamp(view.distance * Math.exp(event.deltaY * 0.0012), 3.4, 16)
}, { passive: false })

const typing = (event: KeyboardEvent) => event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement
addEventListener('keydown', (event) => {
  if (typing(event) || document.querySelector('dialog[open]')) return
  keys.add(event.code)
  if (event.code.startsWith('Arrow') && mode() === 'play') event.preventDefault()
  if (event.code === 'Space' && mode() === 'play' && event.target === canvas && !event.repeat) {
    event.preventDefault()
    readyHop()
  }
})
addEventListener('keyup', (event) => {
  keys.delete(event.code)
  if (event.code === 'Space') releaseHop()
})
const letGo = () => {
  chargingSince = Infinity
  keys.clear()
  joystick.release()
}
addEventListener('blur', letGo)
document.addEventListener('visibilitychange', letGo)

function spread() {
  const [a, b] = [...pointers.values()]
  return a && b ? Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) : 0
}

const ray = new THREE.Raycaster()
const ball = new THREE.Sphere()
const flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const hit = new THREE.Vector3()

function aim(event: PointerEvent) {
  ray.setFromCamera(new THREE.Vector2((event.clientX / frame.width) * 2 - 1, 1 - (event.clientY / frame.height) * 2), camera)
  return ray.ray
}

function pickAvatar(event: PointerEvent) {
  const line = aim(event)
  return [...avatars.values()]
    .filter(({ at, character }) => character.root.visible && line.intersectSphere(ball.set(point.set(at.x, at.y + 0.8, at.z), 0.72), hit))
    .sort((a, b) => camera.position.distanceTo(a.at) - camera.position.distanceTo(b.at))[0]
}

function pickLantern(event: PointerEvent) {
  let best: { distance: number; index: number } | null = null
  lanterns.list().forEach(({ at }, index) => {
    point.copy(at).setY(at.y + 0.3).project(camera)
    if (point.z > 1) return
    const distance = Math.hypot((point.x * 0.5 + 0.5) * frame.width - event.clientX, (-point.y * 0.5 + 0.5) * frame.height - event.clientY)
    if (distance < (event.pointerType === 'touch' ? 34 : 24) && (!best || distance < best.distance)) best = { distance, index }
  })
  return best && lanterns.list()[(best as { index: number }).index].wish
}

function tap(event: PointerEvent) {
  const friend = pickAvatar(event)
  if (friend) {
    visiting = { id: friend.id, emote: 'pet' }
    walkTo = null
    return
  }
  const wish = pickLantern(event)
  if (wish) return ui.readWish(wish)
  flat.constant = -me.at.y
  if (!aim(event).intersectPlane(flat, hit)) return
  visiting = null
  walkTo = new THREE.Vector3(clamp(hit.x, BOUNDS.minX, BOUNDS.maxX), 0, clamp(hit.z, BOUNDS.minZ, BOUNDS.maxZ))
}

const inviteUrl = () => `${location.origin}/?room=${room}`

async function invite() {
  const url = inviteUrl()
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: '해맞이 바다', url })
    else {
      await navigator.clipboard.writeText(url)
      ui.toast('초대 링크를 복사했어요. 친구에게 보내 주세요.')
    }
  } catch (error) {
    if ((error as Error).name !== 'AbortError') ui.toast(`이 주소를 친구에게 보내 주세요: ${url}`)
  }
}

document.getElementById('invite')!.onclick = invite

const isNewYear = (now: number) => clock === null && sunriseOf(clock, now) === FIRST_SUNRISE

function watchSunrise(altitude: number) {
  if (lastAltitude !== null && lastAltitude < -SUN_RADIUS && altitude >= -SUN_RADIUS && altitude < 0) {
    ui.banner(isNewYear(serverNow()) ? '2027년 첫 해가 떠올라요\n새해 복 많이 받으세요' : '해가 떠올라요\n새해 복 많이 받으세요')
    for (const avatar of everyone()) sparks.burst('star', point.copy(avatar.at).add(up(1.6)), 5, 1.2)
  }
  lastAltitude = altitude
}

function rollCredits(shown: SunClock, now: number) {
  if (!sunIsUp(shown, now)) {
    creditsShown = false
    return
  }
  if (creditsShown || !online || mode() !== 'play' || time - enteredAt < SETTLE_SECONDS || document.querySelector('dialog[open], body.saying')) return
  creditsShown = true
  creditsAt = time
  ui.closeWheel()
  joystick.release()
  credits.play(lanterns.list().map(({ wish }) => wish), myWishes, totalWishes, isNewYear(now) ? '2027년 첫 해와 함께\n떠오른 소원들' : '해와 함께\n떠오른 소원들')
}

let previous = 0
let second = 0
stage.renderer.setAnimationLoop((ms) => {
  time = ms / 1000
  const elapsed = time - previous
  const dt = Math.min(elapsed, 0.1)
  previous = time
  const now = serverNow()
  const shown = shownClock()
  const altitude = !room ? LOBBY_ALTITUDE : debugAltitude === null ? sunAltitude(shown, now) : Number(debugAltitude)
  const west = room ? sunWestward(clock, now) : 0
  const drift = 1 - Math.exp(-dt * 1.5)
  sky ??= { altitude, west }
  sky.altitude += (altitude - sky.altitude) * drift
  sky.west += (west - sky.west) * drift

  walk(dt)
  moveCamera(dt)
  camera.updateMatrixWorld()
  if (cat.emote === null && Math.random() < dt * 0.12) startEmote(cat, Math.random() < 0.6 ? 'sit' : 'wave')
  else if (cat.emote === 'sit' && time - cat.since > 14) stopEmote(cat)
  for (const avatar of everyone()) animate(avatar, dt)
  carryGifts()
  if (!me.feet.airborne) hops = 0
  ui.strayed(me.feet.afloat || Math.hypot(me.at.x, me.at.z - 3) > FAR_FROM_FIRE)
  ui.busy({
    run: ui.running() || hurried(),
    net: time - me.swungAt < SWING_SECONDS,
    hop: hops > 0 || chargingSince < Infinity,
    act: me.emote !== null && me.emote !== 'wish',
    wish: me.emote === 'wish',
  })
  const power = mode() === 'play' && !me.feet.airborne ? charged() : 0
  if (power && me.emote) stopEmote(me)
  point.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(-0.95).add(me.at).add(up(0.95)).project(camera)
  ui.gauge(power, (point.x * 0.5 + 0.5) * frame.width, (-point.y * 0.5 + 0.5) * frame.height)
  if (ui.wheelIsOpen()) {
    point.copy(me.at).add(up(0.8)).project(camera)
    ui.placeWheel((point.x * 0.5 + 0.5) * frame.width, (-point.y * 0.5 + 0.5) * frame.height)
  }
  beach.update(time)
  clearView(point.copy(me.at).add(up(1.2)), camera.position, dt)
  lanterns.update(now / 1000)
  sparks.update(dt)
  fireworks(dt, credits.playing(), view.focus)
  if (room) watchSunrise(altitude)
  const tick = Math.floor((now - (shown ?? 0)) / 1000)
  if (tick !== second) {
    second = tick
    ui.clock(shown, now)
    ui.calls(online && clock !== null && clock - now > CALL_LEAD ? calls : null)
    rollCredits(shown, now)
  }
  stage.render(time, sky.altitude, sky.west, view.focus, view.close)
  if (mode() !== 'loading') document.body.classList.add('ready')
  if (!document.hidden) stage.adapt(elapsed)
})

function openRoom(info: RoomInfo) {
  room = info.code
  clock = info.sunrise
  second = NaN
  ui.showLink(inviteUrl())
  ui.start()
  join(room)
}

async function arrive() {
  const code = new URLSearchParams(location.search).get('room')
  if (code === null) return ui.lobby('')
  try {
    const info = await findRoom(code)
    if (!info) return ui.lobby('초대받은 방을 찾을 수 없어요. 링크를 다시 확인하거나 새 방을 만들어 주세요.')
    if (info.full) return ui.lobby('초대받은 방이 꽉 찼어요. 잠시 뒤 링크로 다시 들어오거나 새 방을 만들어 주세요.')
    sky = null
    openRoom(info)
  } catch {
    ui.lobby('방에 연결하지 못했어요. 잠시 뒤 새로고침해 주세요.')
  }
}

arrive()
