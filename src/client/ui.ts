import {
  ANIMALS, CLOTHES, EMOTES, FACES, FURS, HATS, NET, OUTFITS, PROPS, WISHES_PER_PAGE, WISH_LENGTH,
  cleanLook, minutesSinceSunrise, nextSunrise, randomLook, sunUpAt,
  type EmoteId, type Look, type SunClock, type Talk, type Wish,
} from '../shared.ts'
import { wishRow } from './credits.ts'
import { touch } from './frame.ts'
import { portrait } from './portraits.ts'
import { reactionBadge, reactionFace } from './reactions.ts'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

type Handlers = {
  create: (after: number | null) => Promise<void>
  invite: () => Promise<void>
  look: (look: Look) => void
  enter: (name: string) => void
  edit: () => void
  emote: (emote: EmoteId) => void
  hop: (down: boolean) => void
  takeNet: () => void
  wish: (text: string) => void
  wishes: (before?: number) => Promise<(Wish & { mine: boolean })[]>
  say: (text: string) => boolean
  typing: (on: boolean) => void
  readTalk: (id: number) => void
  report: (id: number) => void
  sound: (on: boolean) => void
  back: () => void
  call: () => void
  mode: () => void
}

const TABS: { key: keyof Look; label: string; names: readonly string[]; colors?: readonly { hex: string }[]; frame: 'head' | 'body' }[] = [
  { key: 'animal', label: '동물', names: ANIMALS.map((a) => a.name), frame: 'head' },
  { key: 'fur', label: '털색', names: FURS.map((f) => f.name), colors: FURS, frame: 'head' },
  { key: 'face', label: '표정', names: FACES, frame: 'head' },
  { key: 'outfit', label: '옷', names: OUTFITS, frame: 'body' },
  { key: 'color', label: '옷 색', names: CLOTHES.map((c) => c.name), colors: CLOTHES, frame: 'body' },
  { key: 'hat', label: '모자', names: HATS, frame: 'head' },
  { key: 'prop', label: '소품', names: PROPS, frame: 'body' },
]

const MINUTE = 60_000
const HOLD_TO_RUN = 350
const TALK_LINGER = 9000
const pad = (n: number) => String(n).padStart(2, '0')

function dayAndTime(at: number) {
  const date = new Date(at)
  const time = date.toLocaleTimeString('ko', { hour: 'numeric', minute: '2-digit' })
  return date.toDateString() === new Date().toDateString() ? time : `내일 ${time}`
}

function waiting(ms: number) {
  const minutes = Math.ceil(ms / MINUTE)
  const hours = Math.floor(minutes / 60)
  return [hours && `${hours}시간`, minutes % 60 && `${minutes % 60}분`].filter(Boolean).join(' ')
}

function countDown(label: string, ms: number) {
  const left = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(left / 3600)
  const time = document.createElement('b')
  time.textContent = `${hours ? `${hours}:` : ''}${hours ? pad(Math.floor((left % 3600) / 60)) : Math.floor(left / 60)}:${pad(left % 60)}`
  $('clock').replaceChildren(label, time)
}

type Calls = { called: number; need: number; mine: boolean }

const GESTURES = EMOTES.filter((emote) => emote.id !== 'wish' && emote.id !== 'swing')

function saved(): { name: string; look: Look } {
  try {
    const data = JSON.parse(localStorage.getItem('sunrise') ?? '')
    return { name: String(data.name ?? ''), look: cleanLook(data.look) }
  } catch {
    return { name: '', look: randomLook() }
  }
}

export function createUi(on: Handlers) {
  const state = saved()
  let tab = TABS[0]
  let toastTimer = 0
  let bannerTimer = 0
  let talkTimer = 0
  let openWish: Wish | null = null
  const nameInput = $<HTMLInputElement>('name')
  nameInput.value = state.name

  const openWheel = (open: boolean) => {
    $('act').setAttribute('aria-expanded', String(open))
  }
  const wheelIsOpen = () => $('act').getAttribute('aria-expanded') === 'true'
  $('wish').onclick = () => choose('wish')
  $('act').onclick = () => openWheel(!wheelIsOpen())
  addEventListener('pointerdown', (event) => {
    if (!wheelIsOpen() || (event.target as Element).closest('#act, #emotes')) return
    event.stopPropagation()
    openWheel(false)
  }, true)

  const setMode = (mode: 'create' | 'enter' | 'edit' | 'play') => {
    document.body.dataset.mode = mode
    openWheel(false)
    $('enter').textContent = mode === 'edit' ? '다 꾸몄어요' : '해돋이 보러 가기'
    if (mode === 'play') {
      drawEmotes()
      drawNet()
    }
    else if (mode !== 'create') drawShelf()
    on.mode()
  }

  const lobby = $<HTMLFormElement>('lobby')
  const sunAt = $<HTMLInputElement>('sunat')
  const soon = new Date(Date.now() + 60 * MINUTE)
  sunAt.value = `${pad(soon.getHours())}:${pad(soon.getMinutes())}`
  const waitChosen = (): number | null => {
    const data = new FormData(lobby)
    if (data.get('sun') === 'real') return null
    if (data.get('wait') !== 'at') return Number(data.get('wait')) * MINUTE
    const [hour, minute] = sunAt.value.split(':').map(Number)
    const target = new Date()
    target.setHours(hour, minute, 0, 0)
    if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1)
    return target.getTime() - Date.now()
  }
  const drawWaits = () => {
    const now = Date.now()
    $('realhint').textContent = `아침 7시 38분, 지금부터 ${waiting(nextSunrise(null, now)! - now)} 뒤에 떠요`
    const after = waitChosen()
    if (after !== null && !Number.isNaN(after)) $('soonhint').textContent = `${dayAndTime(now + after)}에 해가 떠요. 다 모이면 일찍 불러도 돼요.`
  }
  const lobbyNote = (text: string) => {
    $('lobbynote').textContent = text
    $('lobbynote').hidden = !text
  }
  lobby.oninput = drawWaits
  lobby.onsubmit = async (event) => {
    event.preventDefault()
    const after = waitChosen()
    if (Number.isNaN(after)) return lobbyNote('해가 뜰 시각을 정해 주세요.')
    const button = $<HTMLButtonElement>('create')
    button.disabled = true
    lobbyNote('')
    try {
      await on.create(after)
      inviteCard.showModal()
    } catch {
      lobbyNote('방을 만들지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
    }
    button.disabled = false
  }
  const inviteCard = $<HTMLDialogElement>('invitecard')
  $('invitenow').onclick = async () => {
    await on.invite()
    inviteCard.close()
  }

  const drawShelf = () => {
    const scroll = $('shelf').scrollTop
    $('shelf').replaceChildren(
      ...tab.names.map((name, value) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.setAttribute('aria-pressed', String(state.look[tab.key] === value))
        if (tab.colors) {
          const dot = document.createElement('span')
          dot.className = 'dot'
          dot.style.background = tab.colors[value].hex
          button.append(dot)
        } else {
          const look = { ...state.look, [tab.key]: value }
          if (tab.key === 'animal') Object.assign(look, { fur: ANIMALS[value].fur, hat: 0 })
          button.append(portrait({ look, frame: tab.frame }))
        }
        button.append(name)
        button.onclick = () => {
          state.look = { ...state.look, [tab.key]: value }
          if (tab.key === 'animal') state.look.fur = ANIMALS[value].fur
          on.look(state.look)
          drawShelf()
        }
        return button
      }),
    )
    $('shelf').scrollTop = scroll
  }

  $('tabs').replaceChildren(
    ...TABS.map((entry) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.role = 'tab'
      button.textContent = entry.label
      button.setAttribute('aria-selected', String(entry === tab))
      button.onclick = () => {
        tab = entry
        for (const other of $('tabs').children) other.setAttribute('aria-selected', String(other === button))
        $('shelf').scrollTop = 0
        drawShelf()
      }
      return button
    }),
  )

  const drawEmotes = () => {
    $('actface').innerHTML = reactionFace(state.look.animal)
    $('emotes').replaceChildren(
      ...GESTURES.map(({ id, name }, i) => {
        const button = document.createElement('button')
        button.type = 'button'
        button.dataset.emote = id
        button.style.setProperty('--turn', `${i / GESTURES.length}turn`)
        button.title = `${name} (숫자 ${(EMOTES.findIndex((emote) => emote.id === id) + 1) % 10})`
        button.innerHTML = `${reactionBadge(state.look.animal, id)}<span>${name}</span>`
        button.onclick = () => choose(id)
        return button
      }),
    )
  }

  const drawNet = () => ($('netname').textContent = state.look.prop === NET ? '휘두르기' : '잠자리채')
  const swing = () => {
    if (state.look.prop !== NET) {
      state.look = { ...state.look, prop: NET }
      localStorage.setItem('sunrise', JSON.stringify(state))
      on.look(state.look)
      on.takeNet()
      drawNet()
      toast('잠자리채를 꺼냈어요. 꾸미기에서 소품을 바꾸면 넣을 수 있어요.')
    }
    on.emote('swing')
  }
  const press = (id: string, act: () => void) => {
    $(id).onpointerdown = act
    $(id).onclick = ({ detail }) => {
      if (detail === 0) act()
    }
  }
  press('net', swing)
  const hop = $('hop')
  hop.onpointerdown = (event) => {
    hop.setPointerCapture(event.pointerId)
    on.hop(true)
  }
  hop.onpointerup = hop.onpointercancel = () => on.hop(false)
  hop.onclick = ({ detail }) => {
    if (detail) return
    on.hop(true)
    on.hop(false)
  }

  const run = $('run')
  const running = () => run.getAttribute('aria-pressed') === 'true'
  const setRunning = (on: boolean) => run.setAttribute('aria-pressed', String(on))
  let runHeldAt = 0
  run.onpointerdown = (event) => {
    run.setPointerCapture(event.pointerId)
    runHeldAt = running() ? -Infinity : event.timeStamp
    setRunning(true)
  }
  run.onpointerup = run.onpointercancel = ({ timeStamp }) => {
    if (timeStamp - runHeldAt > HOLD_TO_RUN) setRunning(false)
  }
  run.onclick = ({ detail }) => {
    if (detail === 0) setRunning(!running())
  }

  for (const button of [$('net'), $('hop'), run]) button.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false })
  addEventListener('mousedown', (event) => {
    if ((event.target as Element).closest('#act, #wish, #call, #net, #hop, #run, #emotes button')) event.preventDefault()
  })
  addEventListener('touchend', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('#act, #say, #wish, #call, #emotes button')
    if (!button || !event.touches.length) return
    event.preventDefault()
    button.click()
  }, { passive: false })

  const wishForm = $<HTMLDialogElement>('wishform')
  const wishText = $<HTMLTextAreaElement>('wishtext')
  const choose = (id: EmoteId) => {
    openWheel(false)
    if (id !== 'wish') return on.emote(id)
    wishForm.returnValue = ''
    wishForm.showModal()
    wishText.focus()
  }
  wishText.oninput = () => ($('wishcount').textContent = `${[...wishText.value].length}/${WISH_LENGTH}`)
  wishForm.onclose = () => {
    const text = wishText.value.trim()
    if (wishForm.returnValue === 'send' && text) on.wish(text)
  }

  const callForm = $<HTMLDialogElement>('callform')
  let calls: Calls | null = null
  $('call').onclick = () => {
    if (!calls) return
    if (calls.mine) return toast(`${calls.need - calls.called}명이 더 부르면 바로 해가 떠요.`)
    callForm.returnValue = ''
    callForm.showModal()
  }
  callForm.onclose = () => {
    if (callForm.returnValue === 'call') on.call()
  }

  const sayText = $<HTMLInputElement>('saytext')
  const saying = () => document.body.classList.contains('saying')
  const openSay = (open: boolean) => {
    openWheel(false)
    document.body.classList.toggle('saying', open)
    if (open) return
    on.typing(false)
    sayText.blur()
    $('view').focus()
  }
  const startTyping = () => {
    openSay(true)
    sayText.focus()
  }
  $('say').onclick = startTyping
  sayText.onfocus = () => openSay(true)
  sayText.oninput = () => on.typing(sayText.value.trim() !== '')
  $('send').onmousedown = (event) => event.preventDefault()
  $('log').onclick = ({ target }) => {
    const line = (target as Element).closest<HTMLElement>('[data-id]')
    if (!saying()) openSay(true)
    else if (line) on.readTalk(Number(line.dataset.id))
  }
  $('sayform').onsubmit = (event) => {
    event.preventDefault()
    const text = sayText.value.trim()
    if (text && !on.say(text)) return
    sayText.value = ''
    on.typing(false)
    if (!touch || !text) openSay(false)
  }
  addEventListener('pointerdown', (event) => {
    if (!saying() || (event.target as Element).closest('#chat, dialog')) return
    event.stopPropagation()
    openSay(false)
  }, true)

  const card = $<HTMLDialogElement>('wishcard')
  card.onclose = () => {
    if (card.returnValue !== 'report' || !openWish) return
    on.report(openWish.id)
    document.querySelector(`#booklist [data-wish='${openWish.id}']`)?.remove()
  }
  const readWish = (wish: Wish) => {
    openWish = wish
    $('cardtext').textContent = wish.text
    $('cardname').textContent = `${ANIMALS[wish.animal]?.name ?? ''} ${wish.name}의 소원`
    card.returnValue = ''
    card.showModal()
  }

  const book = $<HTMLDialogElement>('wishbook')
  const bookList = $('booklist')
  let oldest: number | undefined
  let bookState: 'more' | 'loading' | 'end' = 'end'
  const turnPage = async () => {
    if (bookState !== 'more') return
    bookState = 'loading'
    try {
      const wishes = await on.wishes(oldest)
      bookList.append(
        ...wishes.map((wish) => {
          const row = wishRow(wish, wish.mine)
          row.dataset.wish = String(wish.id)
          row.onclick = () => readWish(wish)
          return row
        }),
      )
      oldest = wishes.at(-1)?.id
      bookState = wishes.length < WISHES_PER_PAGE ? 'end' : 'more'
      $('booknote').textContent = bookList.children.length ? '' : '아직 떠오른 소원이 없어요. 첫 풍등을 띄워 보세요.'
    } catch {
      bookState = 'more'
      $('booknote').textContent = '소원을 불러오지 못했어요. 닫고 다시 열어 주세요.'
    }
  }
  const openBook = () => {
    wishForm.close('peek')
    bookList.replaceChildren()
    oldest = undefined
    bookState = 'more'
    $('booknote').textContent = '소원을 불러오고 있어요.'
    book.showModal()
    void turnPage()
  }
  bookList.onscroll = () => {
    if (bookList.scrollTop + bookList.clientHeight > bookList.scrollHeight - 240) void turnPage()
  }
  $('people').onclick = openBook
  $('wishpeek').onclick = openBook

  const talk = $<HTMLDialogElement>('talkcard')

  $('closet').onsubmit = (event) => {
    event.preventDefault()
    state.name = nameInput.value.trim()
    localStorage.setItem('sunrise', JSON.stringify(state))
    on.enter(state.name)
    setMode('play')
    $('view').focus()
  }
  $('shuffle').onclick = () => {
    state.look = randomLook()
    on.look(state.look)
    drawShelf()
  }
  $('dressup').onclick = () => {
    on.edit()
    setMode('edit')
  }
  $('back').onclick = on.back
  $('sound').onclick = () => {
    const pressed = $('sound').getAttribute('aria-pressed') !== 'true'
    $('sound').setAttribute('aria-pressed', String(pressed))
    on.sound(pressed)
  }

  addEventListener('keydown', (event) => {
    if (saying()) {
      if (event.key === 'Escape' && !event.isComposing) openSay(false)
      return
    }
    if (document.body.dataset.mode !== 'play' || event.repeat || event.metaKey || event.ctrlKey || document.querySelector('dialog[open]')) return
    if ((event.key === '/' || event.code === 'Slash') && !document.body.classList.contains('credits')) {
      event.preventDefault()
      startTyping()
      return
    }
    if (event.code === 'KeyE') return swing()
    const digit = /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1]
    const emote = digit && EMOTES[(Number(digit) + 9) % 10]
    if (emote) {
      event.preventDefault()
      choose(emote.id)
    }
  })

  const toast = (text: string) => {
    $('toast').textContent = text
    $('toast').classList.add('on')
    clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => $('toast').classList.remove('on'), 3200)
  }

  return {
    look: () => state.look,
    name: () => state.name,
    start: () => setMode('enter'),
    lobby: (note: string) => {
      lobbyNote(note)
      drawWaits()
      setMode('create')
    },
    showLink: (url: string) => {
      $('invitelink').textContent = url.replace(/^https?:\/\//, '')
    },
    toast,
    running,
    strayed: (far: boolean) => {
      $('back').hidden = !far
    },
    busy: (doing: Record<'run' | 'net' | 'hop' | 'act' | 'wish', boolean>) => {
      for (const [id, on] of Object.entries(doing)) $(id).classList.toggle('on', on)
    },
    talks: (talks: (Talk & { mine: boolean })[], fresh: boolean) => {
      const log = $('log')
      const height = log.scrollHeight
      $('talks').replaceChildren(
        ...talks.map(({ id, name, text, mine }) => {
          const line = document.createElement('li')
          const speaker = document.createElement('b')
          speaker.textContent = name
          line.dataset.id = String(id)
          line.classList.toggle('mine', mine)
          line.append(speaker, ' ', text)
          return line
        }),
      )
      if (log.scrollTop < -8) log.scrollTop -= log.scrollHeight - height
      if (!fresh) return
      $('chat').classList.add('fresh')
      clearTimeout(talkTimer)
      talkTimer = window.setTimeout(() => $('chat').classList.remove('fresh'), TALK_LINGER)
    },
    wheelIsOpen,
    closeWheel: () => openWheel(false),
    placeWheel: (x: number, y: number) => {
      $('emotes').style.setProperty('--x', `${x.toFixed(1)}px`)
      $('emotes').style.setProperty('--y', `${y.toFixed(1)}px`)
    },
    gauge: (power: number, x: number, y: number) => {
      const gauge = $('gauge')
      gauge.hidden = power === 0
      gauge.classList.toggle('full', power === 1)
      gauge.style.cssText = `--x: ${x.toFixed(1)}px; --y: ${y.toFixed(1)}px; --power: ${power.toFixed(3)}`
    },
    wishSent: () => {
      wishText.value = ''
      $('wishcount').textContent = `0/${WISH_LENGTH}`
    },
    banner: (text: string) => {
      $('banner').textContent = text
      $('banner').hidden = false
      clearTimeout(bannerTimer)
      bannerTimer = window.setTimeout(() => ($('banner').hidden = true), 7000)
    },
    readWish,
    readTalk: (name: string, text: string, muted: boolean, onMute: (on: boolean) => void) => {
      $('talktext').textContent = muted ? '이 사람의 말풍선을 숨기고 있어요' : text
      $('talkname').textContent = muted ? name : `${name}의 말`
      $('talkmute').textContent = muted ? '다시 보기' : '이 사람 말풍선 숨기기'
      talk.onclose = () => {
        if (talk.returnValue !== 'mute') return
        onMute(!muted)
        toast(muted ? '말풍선이 다시 보여요.' : '말풍선을 숨겼어요. 이름표를 누르면 다시 볼 수 있어요.')
      }
      talk.returnValue = ''
      talk.showModal()
    },
    people: (count: number, wishes: number, online: boolean) => {
      $('count').textContent = online ? `${count ? `${count}명이 함께` : '아직 아무도 없어요'}, 소원 ${wishes.toLocaleString('ko')}개` : '다시 연결하는 중'
    },
    calls: (state: Calls | null) => {
      calls = state
      $('call').hidden = !state
      if (!state) return callForm.close()
      const { called, need, mine } = state
      $('call').textContent = `${mine ? '불렀어요' : '해 부르기'}${called ? ` ${called}/${need}` : ''}`
      $('call').classList.toggle('mine', mine)
      $('call').classList.toggle('asked', called > 0 && !mine)
      $('callnote').textContent = `${need === 1 ? '지금 부르면 바로 해가 떠요.' : `${need}명이 부르면 바로 해가 떠요. 지금까지 ${called}명이 불렀어요.`} 나중에 들어오는 친구는 해가 뜨는 장면을 볼 수 없어요.`
    },
    clock: (clock: SunClock, now: number) => {
      if (document.body.dataset.mode === 'create') return drawWaits()
      $('roomtime').textContent = clock === null ? '실제 한국 시간에 맞춰 아침 7시 38분에 해가 떠요.' : `이 방은 ${dayAndTime(clock)}에 해가 떠요.`
      const next = nextSunrise(clock, now)
      $('roomtime').hidden = next === null
      const since = minutesSinceSunrise(clock, now)
      if (since >= 0 && (since < 30 || next === null)) {
        const rising = sunUpAt(clock, now) - now
        if (rising > 0) countDown('해가 다 뜰 때까지 ', rising)
        else $('clock').textContent = '해가 떴어요'
        return
      }
      countDown('해돋이까지 ', next! - now)
    },
  }
}
