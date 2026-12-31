import { DurableObject } from 'cloudflare:workers'
import {
  ANIMALS,
  BOUNDS,
  CALL_LEAD,
  EMOTES,
  GIFTS,
  MAX_WAIT,
  NAME_LENGTH,
  ROOM_CAPACITY,
  SAY_INTERVAL,
  SAY_LENGTH,
  TALKS_KEPT,
  WISHES_PER_PAGE,
  WISH_LENGTH,
  callsNeeded,
  clamp,
  cleanLook,
  cleanText,
  isBlocked,
  isRoomCode,
  newRoomCode,
  type ClientMessage,
  type Player,
  type RoomInfo,
  type ServerMessage,
  type SunClock,
  type Talk,
  type Wish,
} from './shared.ts'

declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof import('./worker.ts')
      durableNamespaces: 'Room' | 'WishBook'
    }
  }
}

type Session = Player & { room: string; joined: boolean; visitor: string; wishedAt: number; saidAt: number; gaveAt: number; called: boolean }

const HIDE_AFTER_REPORTS = 3
const WISHES_PER_NETWORK = 200
const WISH_INTERVAL = 3000
const GIFT_INTERVAL = 1000
const MESSAGES_PER_SECOND = 25

export default {
  async fetch(request, _env, ctx) {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    if (origin && URL.parse(origin)?.host !== url.host) return new Response('Forbidden', { status: 403 })

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const body = await request.json<{ after?: unknown }>().catch(() => null)
      if (!body || (body.after !== null && !Number.isFinite(body.after))) return new Response('Bad request', { status: 400 })
      const code = newRoomCode()
      const sunrise = body.after === null ? null : Date.now() + clamp(body.after, 0, MAX_WAIT)
      return Response.json(await ctx.exports.Room.getByName(code).open(code, sunrise))
    }

    const [, listed] = /^\/api\/rooms\/([^/]+)\/wishes$/.exec(url.pathname) ?? []
    if (listed) {
      if (!isRoomCode(listed)) return new Response('Not found', { status: 404 })
      return Response.json(await ctx.exports.WishBook.getByName(listed).page(Number(url.searchParams.get('before')) || Number.MAX_SAFE_INTEGER))
    }

    const code = url.pathname === '/ws' ? (url.searchParams.get('room') ?? '') : url.pathname.replace('/api/rooms/', '')
    if (!isRoomCode(code)) return new Response('Not found', { status: 404 })
    const room = ctx.exports.Room.getByName(code)
    if (url.pathname !== '/ws') {
      const info = await room.info()
      return info ? Response.json(info) : new Response('Not found', { status: 404 })
    }
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected websocket', { status: 426 })
    return room.fetch(request)
  },
} satisfies ExportedHandler

export class Room extends DurableObject {
  private moved = new Map<number, [number, number, number, number]>()
  private flushTimer: ReturnType<typeof setTimeout> | null = null
  private budgets = new WeakMap<WebSocket, { at: number; left: number }>()

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async open(code: string, sunrise: SunClock): Promise<RoomInfo> {
    await this.ctx.storage.put('room', { code, sunrise })
    return { code, sunrise, full: false }
  }

  async info(): Promise<RoomInfo | null> {
    const room = await this.settings()
    return room ? { ...room, full: this.ctx.getWebSockets().length >= ROOM_CAPACITY } : null
  }

  async fetch(request: Request): Promise<Response> {
    const room = await this.info()
    if (!room) return new Response('Not found', { status: 404 })
    if (this.ctx.getWebSockets().length >= ROOM_CAPACITY) return new Response('Full', { status: 503 })
    const visitor = await hash(request.headers.get('CF-Connecting-IP') ?? 'local')
    const { wishes, total } = await this.ctx.exports.WishBook.getByName(room.code).recent()

    const { 0: client, 1: server } = new WebSocketPair()
    const session: Session = {
      id: crypto.getRandomValues(new Uint32Array(1))[0],
      room: room.code,
      name: '',
      look: cleanLook(null),
      x: 0,
      z: 0,
      r: 0,
      sit: false,
      joined: false,
      wishedAt: 0,
      saidAt: 0,
      gaveAt: 0,
      called: false,
      visitor,
    }
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment(session)
    send(server, { t: 'hi', id: session.id, now: Date.now(), sunrise: room.sunrise, players: this.sessions().map(toPlayer), wishes, total, talks: await this.talks() })
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== 'string' || raw.length > 1024 || !this.spend(ws)) return
    let message: ClientMessage
    try {
      message = JSON.parse(raw)
    } catch {
      return
    }
    if (typeof message !== 'object' || message === null) return
    const session = ws.deserializeAttachment() as Session

    if (message.t === 'join') {
      const look = cleanLook(message.look)
      const name = cleanText(message.name, NAME_LENGTH)
      Object.assign(session, place(message), {
        look,
        name: name && !isBlocked(name) ? name : `${ANIMALS[look.animal].name} 손님`,
        joined: true,
        sit: false,
      })
      ws.serializeAttachment(session)
      this.broadcast({ t: 'join', player: toPlayer(session) })
      await this.tally()
      return
    }

    if (!session.joined) return

    if (message.t === 'move') {
      Object.assign(session, place(message), { sit: false })
      ws.serializeAttachment(session)
      this.moved.set(session.id, [session.id, session.x, session.z, session.r])
      this.flushTimer ??= setTimeout(() => this.flush(), 100)
    } else if (message.t === 'emote') {
      const emote = EMOTES.find((e) => e.id === message.e)
      if (!emote || emote.id === 'gift') return
      if (this.moved.has(session.id)) this.flush()
      session.sit = emote.id === 'sit'
      ws.serializeAttachment(session)
      const to = Number.isInteger(message.to) ? message.to : undefined
      this.broadcast({ t: 'emote', id: session.id, e: emote.id, to }, ws)
    } else if (message.t === 'hop') {
      session.sit = false
      ws.serializeAttachment(session)
      const power = typeof message.power === 'number' ? Math.min(1, Math.max(0, message.power)) : 0
      this.broadcast({ t: 'hop', id: session.id, again: message.again === true, power }, ws)
    } else if (message.t === 'typing') {
      this.broadcast({ t: 'typing', id: session.id, on: message.on === true }, ws)
    } else if (message.t === 'gift' && Number.isInteger(message.to) && message.to !== session.id) {
      if (Date.now() - session.gaveAt < GIFT_INTERVAL) {
        send(ws, { t: 'notice', text: '복주머니를 새로 채우고 있어요. 잠시 뒤에 다시 주세요.' })
        return
      }
      if (this.moved.has(session.id)) this.flush()
      Object.assign(session, { gaveAt: Date.now(), sit: false })
      ws.serializeAttachment(session)
      this.broadcast({ t: 'gift', id: session.id, to: message.to, won: GIFTS[Math.floor(Math.random() * GIFTS.length)] })
    } else if (message.t === 'say') {
      const text = cleanText(message.text, SAY_LENGTH)
      if (!text) return
      if (isBlocked(text)) {
        send(ws, { t: 'notice', text: '욕설, 링크, 연락처는 말할 수 없어요.' })
        return
      }
      if (Date.now() - session.saidAt < SAY_INTERVAL * 0.8) {
        send(ws, { t: 'notice', text: '조금만 천천히 말해 주세요.' })
        return
      }
      session.saidAt = Date.now()
      ws.serializeAttachment(session)
      const talk: Talk = { id: session.id, name: session.name, text }
      this.broadcast({ t: 'say', ...talk })
      await this.ctx.storage.put('talks', [...(await this.talks()), talk].slice(-TALKS_KEPT))
    } else if (message.t === 'wish') {
      const text = cleanText(message.text, WISH_LENGTH)
      if (!text) return
      if (isBlocked(text)) {
        send(ws, { t: 'notice', text: '욕설, 링크, 연락처가 들어간 소원은 띄울 수 없어요.' })
        return
      }
      if (Date.now() - session.wishedAt < WISH_INTERVAL) {
        send(ws, { t: 'notice', text: '풍등은 3초에 하나씩 띄울 수 있어요. 잠시 뒤에 다시 띄워 주세요.' })
        return
      }
      session.wishedAt = Date.now()
      ws.serializeAttachment(session)
      const saved = await this.ctx.exports.WishBook.getByName(session.room).add(session.name, session.look.animal, text, session.visitor)
      if (saved) this.broadcast({ t: 'wish', by: session.id, wish: saved.wish, total: saved.total })
      else send(ws, { t: 'notice', text: '지금 풍등이 너무 많이 올라가고 있어요. 10분 뒤에 다시 띄워 주세요.' })
    } else if (message.t === 'report' && Number.isInteger(message.wish)) {
      await this.ctx.exports.WishBook.getByName(session.room).report(message.wish, session.visitor)
      send(ws, { t: 'notice', text: '신고했어요. 이 소원은 더 이상 보이지 않아요.' })
    } else if (message.t === 'call') {
      session.called = true
      ws.serializeAttachment(session)
      const tally = await this.tally(session.id)
      if (!tally || tally.called < tally.need) return
      const sunrise = Date.now() + CALL_LEAD
      await this.ctx.storage.put('room', { ...tally.room, sunrise })
      this.broadcast({ t: 'sun', sunrise })
    }
  }

  webSocketClose(ws: WebSocket) {
    return this.leave(ws)
  }

  webSocketError(ws: WebSocket) {
    return this.leave(ws)
  }

  private settings() {
    return this.ctx.storage.get<{ code: string; sunrise: SunClock }>('room')
  }

  private async tally(by?: number, gone?: WebSocket) {
    const room = await this.settings()
    if (!room?.sunrise || room.sunrise - Date.now() <= CALL_LEAD) return null
    const sessions = this.sessions().filter(({ id }) => id !== (gone?.deserializeAttachment() as Session | undefined)?.id)
    const called = sessions.filter((session) => session.called).length
    const need = callsNeeded(sessions.length)
    this.broadcast({ t: 'call', by, called, need }, gone)
    return { room, called, need }
  }

  private async leave(ws: WebSocket) {
    const session = ws.deserializeAttachment() as Session
    this.moved.delete(session.id)
    if (!session.joined) return
    this.broadcast({ t: 'leave', id: session.id }, ws)
    await this.tally(undefined, ws)
  }

  private sessions(): Session[] {
    return this.ctx
      .getWebSockets()
      .map((ws) => ws.deserializeAttachment() as Session | null)
      .filter((session): session is Session => session?.joined === true)
  }

  private async talks(): Promise<Talk[]> {
    return (await this.ctx.storage.get<Talk[]>('talks')) ?? []
  }

  private flush() {
    if (this.flushTimer) clearTimeout(this.flushTimer)
    this.flushTimer = null
    this.broadcast({ t: 'move', p: [...this.moved.values()] })
    this.moved.clear()
  }

  private broadcast(message: ServerMessage, except?: WebSocket) {
    const data = JSON.stringify(message)
    for (const ws of this.ctx.getWebSockets()) {
      if (ws !== except && ws.readyState === WebSocket.OPEN) ws.send(data)
    }
  }

  private spend(ws: WebSocket): boolean {
    const now = Date.now()
    const budget = this.budgets.get(ws) ?? { at: now, left: MESSAGES_PER_SECOND }
    budget.left = Math.min(MESSAGES_PER_SECOND, budget.left + ((now - budget.at) / 1000) * MESSAGES_PER_SECOND)
    budget.at = now
    this.budgets.set(ws, budget)
    if (budget.left < 1) return false
    budget.left -= 1
    return true
  }
}

export class WishBook extends DurableObject {
  private sql: SqlStorage

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS wishes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        animal INTEGER NOT NULL,
        text TEXT NOT NULL,
        visitor TEXT NOT NULL,
        created INTEGER NOT NULL,
        hidden INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS wishes_visitor ON wishes (visitor, created);
      CREATE TABLE IF NOT EXISTS reports (
        wish INTEGER NOT NULL,
        visitor TEXT NOT NULL,
        PRIMARY KEY (wish, visitor)
      );
    `)
  }

  recent(): { wishes: Wish[]; total: number } {
    const wishes = this.sql
      .exec<Wish>('SELECT id, name, animal, text FROM wishes WHERE hidden = 0 ORDER BY id DESC LIMIT 70')
      .toArray()
    return { wishes, total: this.total() }
  }

  page(before: number): Wish[] {
    return this.sql
      .exec<Wish>('SELECT id, name, animal, text FROM wishes WHERE hidden = 0 AND id < ? ORDER BY id DESC LIMIT ?', before, WISHES_PER_PAGE)
      .toArray()
  }

  add(name: string, animal: number, text: string, visitor: string): { wish: Wish; total: number } | null {
    const now = Date.now()
    const { n } = this.sql
      .exec<{ n: number }>('SELECT COUNT(*) AS n FROM wishes WHERE visitor = ? AND created > ?', visitor, now - 600_000)
      .one()
    if (n >= WISHES_PER_NETWORK) return null
    const wish = this.sql
      .exec<Wish>(
        'INSERT INTO wishes (name, animal, text, visitor, created) VALUES (?, ?, ?, ?, ?) RETURNING id, name, animal, text',
        name, animal, text, visitor, now,
      )
      .one()
    return { wish, total: this.total() }
  }

  report(wish: number, visitor: string) {
    this.sql.exec('INSERT OR IGNORE INTO reports (wish, visitor) VALUES (?, ?)', wish, visitor)
    this.sql.exec(
      'UPDATE wishes SET hidden = 1 WHERE id = ? AND (SELECT COUNT(*) FROM reports WHERE wish = ?) >= ?',
      wish, wish, HIDE_AFTER_REPORTS,
    )
  }

  private total(): number {
    return this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM wishes WHERE hidden = 0').one().n
  }
}

function place(input: { x: number; z: number; r: number }) {
  return {
    x: clamp(input.x, BOUNDS.minX, BOUNDS.maxX),
    z: clamp(input.z, BOUNDS.minZ, BOUNDS.maxZ),
    r: clamp(input.r, -7, 7),
  }
}

function toPlayer({ id, name, look, x, z, r, sit }: Session): Player {
  return { id, name, look, x, z, r, sit }
}

function send(ws: WebSocket, message: ServerMessage) {
  ws.send(JSON.stringify(message))
}

async function hash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`sunrise:${value}`))
  return [...new Uint8Array(digest).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
