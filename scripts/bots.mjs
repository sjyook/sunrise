const count = Number(process.argv[2] ?? 12)
const seconds = Number(process.argv[3] ?? 60)
const base = 'http://localhost:5173'
const room = process.argv[4] ?? (await (await fetch(`${base}/api/rooms`, { method: 'POST', body: JSON.stringify({ after: 600_000 }) })).json()).code
const url = `${base.replace('http', 'ws')}/ws?room=${room}`
console.log(`${base}/?room=${room}`)

const names = ['몽실', '보리', '두부', '감자', '초코', '하늘', '별이', '구름', '모찌', '콩이', '율무', '단추', '호빵', '새봄', '아라', '은하']
const wishes = ['가족 모두 건강하게 해주세요', '올해는 꼭 합격!', '좋은 사람들과 자주 웃기', '우리 강아지 오래오래 같이 살자', '매일 조금씩 운동하기', '세계 여행 떠나기']
const emotes = ['clap', 'jump', 'wave', 'bow', 'dance', 'wish', 'sit', 'pet']
const pick = (list) => list[Math.floor(Math.random() * list.length)]
const int = (n) => Math.floor(Math.random() * n)

let received = 0
let joined = 0
for (let i = 0; i < count; i++) {
  const ws = new WebSocket(url)
  const send = (message) => ws.readyState === 1 && ws.send(JSON.stringify(message))
  let x = (Math.random() - 0.5) * 18
  let z = -6 + Math.random() * 12
  let r = Math.PI + (Math.random() - 0.5)
  ws.onmessage = ({ data }) => {
    received++
    if (JSON.parse(data).t !== 'hi') return
    joined++
    send({ t: 'join', name: names[i % names.length], x, z, r, look: { animal: i % 12, fur: [1, 7, 4, 0, 9, 8, 6, 0, 7, 0, 5, 3][i % 12], face: int(10), outfit: 1 + (i % 8), color: int(8), hat: int(8), prop: int(6) } })
    if (i < wishes.length) setTimeout(() => send({ t: 'wish', text: wishes[i] }), 500 + i * 300)
  }
  let steps = 0
  setInterval(() => {
    if (steps > 0) {
      steps--
      x += Math.sin(r) * 0.36
      z += Math.cos(r) * 0.36
      if (Math.abs(x) > 14 || z < -8 || z > 9) r += Math.PI
      send({ t: 'move', x, z, r })
      if (steps === 0) send({ t: 'move', x, z, r: Math.PI + (Math.random() - 0.5) })
    } else if (Math.random() < 0.03) {
      r = Math.random() * 6.28
      steps = 6 + int(14)
    } else if (Math.random() < 0.03) {
      send({ t: 'emote', e: pick(emotes) })
    }
  }, 120)
}
setTimeout(() => {
  console.log(JSON.stringify({ count, joined, received }))
  process.exit(joined === count ? 0 : 1)
}, seconds * 1000)
