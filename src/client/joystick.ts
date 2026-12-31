const DEAD_ZONE = 0.14

export function createJoystick(base: HTMLElement) {
  const knob = base.querySelector<HTMLElement>('i')!
  const tilt = { x: 0, y: 0 }
  let finger: number | null = null

  const place = (x: number, y: number) => {
    const reach = (base.offsetWidth - knob.offsetWidth) / 2
    knob.style.translate = x || y ? `${x * reach}px ${y * reach}px` : ''
  }

  let shown = ''
  const follow = (x: number, y: number) => {
    if (finger !== null || shown === `${x} ${y}`) return
    shown = `${x} ${y}`
    const length = Math.hypot(x, y) || 1
    place(x / length, y / length)
  }

  const release = () => {
    finger = null
    tilt.x = tilt.y = 0
    shown = ''
    place(0, 0)
    base.classList.remove('held')
  }

  const lean = (event: PointerEvent) => {
    const box = base.getBoundingClientRect()
    const reach = (box.width - knob.offsetWidth) / 2
    const x = (event.clientX - box.left - box.width / 2) / reach
    const y = (event.clientY - box.top - box.height / 2) / reach
    const length = Math.hypot(x, y)
    const limit = 1 / Math.max(1, length)
    place(x * limit, y * limit)
    tilt.x = length < DEAD_ZONE ? 0 : x * limit
    tilt.y = length < DEAD_ZONE ? 0 : y * limit
  }

  base.onpointerdown = (event) => {
    event.preventDefault()
    finger = event.pointerId
    base.setPointerCapture(finger)
    base.classList.add('held')
    lean(event)
  }
  base.onpointermove = (event) => {
    if (event.pointerId === finger) lean(event)
  }
  base.onpointerup = base.onpointercancel = base.onlostpointercapture = (event) => {
    if (event.pointerId === finger) release()
  }
  base.oncontextmenu = (event) => event.preventDefault()
  base.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false })

  const releaseIfLifted = ({ touches }: TouchEvent) => {
    if (finger !== null && ![...touches].some(({ target }) => base.contains(target as Node))) release()
  }
  for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) addEventListener(type, releaseIfLifted, true)

  return { tilt, release, follow }
}
