import { clamp } from '../shared.ts'

const KEYBOARD_HEIGHT = 120
const root = document.documentElement
const seen = visualViewport!
const listeners: (() => void)[] = []

export const touch = matchMedia('(pointer: coarse)').matches
export const frame = { width: 0, height: 0 }
export const onFrame = (listener: () => void) => void listeners.push(listener)

const typing = () => touch && !!document.activeElement?.matches('input:not([type=radio]), textarea')

function fit() {
  const { clientWidth: width, clientHeight } = root
  const height = typing() && width === frame.width ? Math.max(frame.height, clientHeight) : clientHeight
  const keyboard = typing() && height - seen.height > KEYBOARD_HEIGHT
  const top = keyboard ? seen.offsetTop : 0
  const visible = keyboard ? seen.height : clientHeight
  const slice = clamp(height / 2 - clamp(visible * 0.27, 84, 130), 0, Math.max(0, height - visible))
  document.body.classList.toggle('keyboard', keyboard)
  root.style.setProperty('--full', `${height}px`)
  root.style.setProperty('--seen', `${visible}px`)
  root.style.setProperty('--seen-top', `${top}px`)
  root.style.setProperty('--slide', `${keyboard ? top - slice : 0}px`)
  if (width === frame.width && height === frame.height) return
  Object.assign(frame, { width, height })
  for (const listener of listeners) listener()
}

addEventListener('resize', fit)
seen.addEventListener('resize', fit)
seen.addEventListener('scroll', fit)
fit()
