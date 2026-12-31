import type { Wish } from '../shared.ts'
import { reactionFace } from './reactions.ts'

const WISHES = 60
const PIXELS_PER_SECOND = 52
const HOLD_LAST_CARD = 7000

export function wishRow(wish: Wish, mine: boolean) {
  const item = document.createElement('li')
  if (mine) item.className = 'mine'
  const author = document.createElement('span')
  author.innerHTML = reactionFace(wish.animal)
  author.append(wish.name)
  const text = document.createElement('p')
  text.textContent = wish.text
  item.append(author, text)
  return item
}

export function createCredits() {
  const reel = document.getElementById('reel')!
  const roll = document.getElementById('roll')!
  const list = document.getElementById('rollwishes')!
  const ending = document.getElementById('rollend')!
  let scroll: Animation | null = null
  let closing = 0

  const playing = () => document.body.classList.contains('credits')
  const stop = () => {
    clearTimeout(closing)
    scroll?.pause()
    document.body.classList.remove('credits')
  }
  document.getElementById('rollstop')!.onclick = stop
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && playing() && !document.querySelector('dialog[open]')) stop()
  })

  const play = (recent: Wish[], mine: Wish[], total: number, title: string) => {
    const own = new Set(mine.map(({ id }) => id))
    const others = recent.filter(({ id }) => !own.has(id)).slice(0, WISHES).reverse()
    if (!others.length && !mine.length) return
    document.getElementById('rolltitle')!.textContent = title
    document.getElementById('rolltotal')!.textContent = `지금까지 하늘로 떠오른 소원 ${total.toLocaleString('ko')}개`
    list.replaceChildren(...others.map((wish) => wishRow(wish, false)), ...mine.map((wish) => wishRow(wish, true)))
    scroll?.cancel()
    scroll = null
    reel.scrollTop = 0
    document.body.classList.add('credits')
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const from = reel.clientHeight
    const to = reel.clientHeight / 2 - ending.offsetTop - ending.offsetHeight / 2
    const current = roll.animate(
      [{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }],
      { duration: ((from - to) / PIXELS_PER_SECOND) * 1000, fill: 'both' },
    )
    scroll = current
    current.onfinish = () => {
      closing = window.setTimeout(stop, HOLD_LAST_CARD)
    }
  }

  return { play, playing }
}
