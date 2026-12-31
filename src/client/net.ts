import type { ClientMessage, RoomInfo, ServerMessage, Wish } from '../shared.ts'

export async function createRoom(after: number | null): Promise<RoomInfo> {
  const response = await fetch('/api/rooms', { method: 'POST', body: JSON.stringify({ after }) })
  if (!response.ok) throw new Error(`room ${response.status}`)
  return response.json()
}

export async function findRoom(code: string): Promise<RoomInfo | null> {
  const response = await fetch(`/api/rooms/${encodeURIComponent(code)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`room ${response.status}`)
  return response.json()
}

export async function findWishes(code: string, before?: number): Promise<Wish[]> {
  const response = await fetch(`/api/rooms/${encodeURIComponent(code)}/wishes${before ? `?before=${before}` : ''}`)
  if (!response.ok) throw new Error(`wishes ${response.status}`)
  return response.json()
}

export function connect(onMessage: (message: ServerMessage) => void, onStatus: (online: boolean) => void) {
  let socket: WebSocket | null = null
  let retry = 500
  let room = ''

  const open = () => {
    const url = new URL('/ws', location.href)
    url.protocol = url.protocol.replace('http', 'ws')
    url.searchParams.set('room', room)
    socket = new WebSocket(url)
    socket.onmessage = ({ data }) => {
      if (data === 'pong') return
      const message = JSON.parse(data) as ServerMessage
      if (message.t === 'hi') {
        retry = 500
        onStatus(true)
      }
      onMessage(message)
    }
    socket.onclose = () => {
      onStatus(false)
      setTimeout(open, retry)
      retry = Math.min(retry * 2, 10_000)
    }
  }
  addEventListener('pagehide', () => socket?.close())
  setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send('ping'), 25_000)

  const join = (code: string) => {
    room = code
    open()
  }
  const send = (message: ClientMessage): boolean => {
    if (socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify(message))
    return true
  }
  return { join, send }
}
