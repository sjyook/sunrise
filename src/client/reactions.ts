import { ANIMALS, type EmoteId } from '../shared.ts'

const FUR = '#6d7397'
const PINK = '#ff6f91'
const YELLOW = '#ffb81f'
const BLUE = '#35a7e8'
const VIOLET = '#8f7be8'
const CORAL = '#ff7f5c'

const mirror = (shape: string) => `${shape}<g transform="matrix(-1 0 0 1 100 0)">${shape}</g>`
const line = (d: string, color: string, width = 3.6) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" />`
const mark = (d: string, color: string, width = 4) => line(d, '#fff', width + 4.5) + line(d, color, width)

const EARS: Record<(typeof ANIMALS)[number]['id'], string> = {
  rat: mirror('<circle cx="26" cy="32" r="13" />'),
  ox: mirror('<path d="M37 37Q18 36 19 15q7 11 25 14z" /><ellipse cx="19" cy="47" rx="10" ry="5.5" transform="rotate(12 19 47)" />'),
  tiger: mirror('<circle cx="30" cy="34" r="9.5" />'),
  rabbit: mirror('<ellipse cx="39" cy="21" rx="7" ry="19" transform="rotate(-5 39 21)" />'),
  dragon: mirror('<path d="M35 42L25 24l-8-2 7-4 0-8 6 7 5-7 2 12 9 14z" /><path d="M25 50l-12-5 5 9-5 8 13-1z" />'),
  snake: '<ellipse cx="50" cy="44" rx="22" ry="19" />',
  horse: mirror('<path d="M32 40q-6-14 1-25 11 7 10 21z" />') + '<path d="M43 36q-3-13 7-20 10 7 7 20z" /><ellipse cx="50" cy="66" rx="19" ry="14" />',
  sheep: mirror('<circle cx="33" cy="36" r="10" /><circle cx="43" cy="28" r="10" /><path d="M27 42q-18-3-17 11 1 10 12 9-5-4-3-9 3-4 8-2z" />'),
  monkey: mirror('<circle cx="22" cy="51" r="10" />') + '<path d="M42 34q0-12 8-15 0 5 8 5-2 6-2 10z" />',
  rooster: '<circle cx="40" cy="28" r="7" /><circle cx="50" cy="23" r="8" /><circle cx="60" cy="28" r="7" />',
  dog: mirror('<ellipse cx="24" cy="48" rx="8.5" ry="17" transform="rotate(14 24 48)" />'),
  pig: mirror('<path d="M27 44l-3-19q14 0 20 10z" />'),
}

const EYES = {
  happy: line('M33 51q6-8 12 0M55 51q6-8 12 0', '#fff'),
  closed: line('M33 48q6 7 12 0M55 48q6 7 12 0', '#fff'),
  round: mirror(`<circle cx="39" cy="49" r="6" fill="#fff" /><circle cx="39.8" cy="49" r="2.6" fill="${FUR}" />`),
  ouch: mirror(line('M33 43l10 6-10 6', '#fff')),
  wide: mirror(`<circle cx="38" cy="48" r="7.4" fill="#fff" /><circle cx="38.6" cy="48" r="2.6" fill="${FUR}" />`),
}

const MOUTHS = {
  smile: line('M43 60q7 6 14 0', '#fff', 3.2),
  open: '<path d="M41 57h18q-1 12-9 12t-9-12z" fill="#fff" />',
  small: line('M46 61q4 3 8 0', '#fff', 3.2),
}

const heart = (x: number, y: number, size: number) => `<path transform="translate(${x} ${y}) scale(${size})" d="M0 9C-14 0-9-10-3-8Q-1-7 0-4 1-7 3-8 9-10 0 9z" fill="${PINK}" stroke="#fff" stroke-width="5" paint-order="stroke" />`
const paw = (x: number, y: number, turn: number) => `<ellipse cx="${x}" cy="${y}" rx="7.5" ry="9.5" transform="rotate(${turn} ${x} ${y})" fill="${FUR}" stroke="#fff" stroke-width="3.5" />`
const note = (x: number, y: number, color: string) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="3.8" transform="rotate(-20 ${x} ${y})" fill="${color}" stroke="#fff" stroke-width="5" paint-order="stroke" />${mark(`M${x + 4} ${y - 1}v-16q2 5 7 6`, color, 3.4)}<ellipse cx="${x}" cy="${y}" rx="5" ry="3.8" transform="rotate(-20 ${x} ${y})" fill="${color}" />`

const pouch = (x: number, y: number) => `<g transform="translate(${x} ${y})"><path d="M-7-15Q0-10 7-15L5-7Q19 2 15 12 11 19 0 19T-15 12Q-19 2-5-7z" fill="#ee4f4b" stroke="#fff" stroke-width="7" stroke-linejoin="round" paint-order="stroke" /><path d="M-7-7H7" stroke="${YELLOW}" stroke-width="4" stroke-linecap="round" /><circle cy="6" r="5.5" fill="${YELLOW}" /></g>`

type Reaction = Exclude<EmoteId, 'wish' | 'swing'>
const LOOKS: Record<Reaction, { eyes: keyof typeof EYES; mouth: keyof typeof MOUTHS; marks: string }> = {
  pet: { eyes: 'happy', mouth: 'smile', marks: heart(87, 27, 1.15) + heart(13, 24, 0.85) + heart(95, 47, 0.6) },
  clap: { eyes: 'happy', mouth: 'open', marks: paw(41, 77, 28) + paw(59, 77, -28) + mirror(mark('M24 74l-9-3M27 83l-8 4', YELLOW)) },
  jump: { eyes: 'wide', mouth: 'open', marks: mirror(mark('M14 34l-9-5M10 48H0', YELLOW, 4)) + mark('M35 77q15 6 30 0M42 84q8 3 16 0', BLUE) },
  wave: { eyes: 'round', mouth: 'open', marks: paw(83, 58, 24) + mark('M92 40q6 5 7 12M84 38q-3-2-6-2', CORAL) },
  bow: { eyes: 'closed', mouth: 'small', marks: mirror(mark('M12 34q-7 9-3 19M4 40q-4 6-2 11', VIOLET)) + mark('M39 79l11 5 11-5', VIOLET) },
  dance: { eyes: 'happy', mouth: 'smile', marks: note(8, 40, PINK) + note(85, 32, BLUE) },
  bonk: { eyes: 'ouch', mouth: 'small', marks: paw(68, 27, 38) + mark('M80 13l5-9M88 22l10-4M69 9l-2-9', YELLOW) },
  gift: { eyes: 'happy', mouth: 'smile', marks: pouch(85, 46) + paw(70, 62, 42) + mark('M100 24l6-7M110 40h8', YELLOW) },
  sit: { eyes: 'round', mouth: 'smile', marks: `<path d="M20 77q30-8 60 0 5 6 0 11-30 6-60 0-5-5 0-11z" fill="${CORAL}" stroke="#fff" stroke-width="4" />` },
}

const petals = Array.from({ length: 180 }, (_, i) => {
  const angle = (i / 180) * Math.PI * 2
  const reach = 43 + 6.5 * Math.abs(Math.sin(angle * 5)) ** 0.7
  return `${(50 + Math.sin(angle) * reach).toFixed(1)} ${(50 - Math.cos(angle) * reach).toFixed(1)}`
}).join('L')

function face(animal: number, reaction: Reaction) {
  const id = ANIMALS[animal].id
  const { eyes, mouth, marks } = LOOKS[reaction]
  const shape = `${EARS[id]}<ellipse cx="50" cy="53" rx="28" ry="21" />`
  const muzzle =
    id === 'rooster' ? `<path d="M42 56q8-5 16 0l-8 11z" fill="${YELLOW}" />`
    : id === 'pig' ? `<ellipse cx="50" cy="60" rx="9.5" ry="6.5" fill="#fff" /><circle cx="46.6" cy="60" r="1.9" fill="${FUR}" /><circle cx="53.4" cy="60" r="1.9" fill="${FUR}" />`
    : MOUTHS[mouth]
  const extra = id === 'tiger' ? line('M50 34v6M42 36l2 5M58 36l-2 5', '#fff', 2.8) : id === 'horse' ? '<path d="M46 38q4 5 8 0l-2 18h-4z" fill="#fff" />' : id === 'snake' ? mirror('<ellipse cx="38" cy="35" rx="4" ry="3" fill="#a9aed0" />') + '<ellipse cx="50" cy="31" rx="4" ry="3" fill="#a9aed0" />' + line('M50 66v7l-3 4M50 73l3 4', PINK, 2.6) : ''
  return `<g fill="#fff" stroke="#fff" stroke-width="8" stroke-linejoin="round">${shape}</g><g fill="${FUR}">${shape}</g>${EYES[eyes]}${muzzle}${extra}${marks}`
}

export const reactionBadge = (animal: number, reaction: Reaction) =>
  `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="petals" d="M${petals}z" /><g transform="translate(12 2) scale(0.76)">${face(animal, reaction)}</g></svg>`

export const reactionFace = (animal: number) => `<svg viewBox="4 6 92 72" aria-hidden="true">${face(animal, 'wave').split(paw(83, 58, 24))[0]}</svg>`
