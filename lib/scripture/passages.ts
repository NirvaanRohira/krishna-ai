import { parseRef, type RefBook } from '@/lib/scripture-page'

/** One verse (or a short run, or a Bhagavatam chapter) found for a message, with its parent scene. */
export type Passage = {
  source: string
  /** As people write it, without the book: "2.47", "6.11-12", "1.2.20", "10.80". */
  ref: string
  meaning: string
  book: string
  title: string
  context: string
  /** Where its Sanskrit is in krishna_corpus; null when it isn't there under this number. */
  chapter: number | null
  verse: number | null
}

const BOOKS: Record<string, { kind: RefBook; short: string }> = {
  bhagavad_gita: { kind: 'gita', short: 'gita' },
  bhagavatam: { kind: 'bhagavatam', short: 'bhagavatam' },
  yoga_sutras: { kind: 'yoga', short: 'yoga sutras' },
  katha_upanishad: { kind: 'katha', short: 'katha upanishad' },
  isha_upanishad: { kind: 'isha', short: 'isha upanishad' },
  kena_upanishad: { kind: 'kena', short: 'kena upanishad' },
  mundaka_upanishad: { kind: 'mundaka', short: 'mundaka upanishad' },
  prashna_upanishad: { kind: 'prashna', short: 'prashna upanishad' },
  mandukya_upanishad: { kind: 'mandukya', short: 'mandukya upanishad' },
  taittiriya_upanishad: { kind: 'taittiriya', short: 'taittiriya upanishad' },
  aitareya_upanishad: { kind: 'aitareya', short: 'aitareya upanishad' },
}

/**
 * How the model sees a reference, and writes it back: "gita 2.47". Stories and answers that come from no
 * single verse (mahabharata, tradition) have none: they feed Kanha's words and can't go on a leaf.
 */
export const promptRef = (p: Pick<Passage, 'source' | 'ref'>) => (BOOKS[p.source] ? `${BOOKS[p.source].short} ${p.ref}` : 'no verse, not for a leaf')

const split = (ref: string) => {
  const [head, end] = ref.split(/[-–]/)
  const nums = (head.match(/\d+/g) ?? []).map(Number)
  return { nums, end: end ? Number(end) : nums[nums.length - 1] }
}

/** The passage a reference points at, if it is one of those found for this message. */
export function findPassage<T extends Pick<Passage, 'source' | 'ref'>>(ref: string, passages: T[]): T | undefined {
  const kind = parseRef(ref).text
  const { nums } = split(ref)
  if (kind === 'other' || !nums.length) return undefined
  const last = nums[nums.length - 1]
  return passages.find((p) => {
    if (BOOKS[p.source]?.kind !== kind) return false
    const at = split(p.ref)
    return at.nums.length === nums.length
      && at.nums.slice(0, -1).every((n, i) => n === nums[i])
      && last >= at.nums[at.nums.length - 1] && last <= at.end
  })
}

/**
 * The reference stored with a reply. The Gita keeps the long form that saved chats and the installed
 * Android app already read. A run of verses is cited by its first.
 */
export function canonicalRef(p: Pick<Passage, 'source' | 'ref'>): string {
  const { nums } = split(p.ref)
  if (p.source === 'bhagavad_gita') return `bhagavad_gita chapter ${nums[0]} verse ${nums[1]}`
  return `${p.source === 'bhagavatam' ? 'srimad_bhagavatam' : p.source} ${nums.join('.')}`
}

/** The passages as the model reads them: each parent scene once, its verses under it. */
export function passageBlock(passages: Passage[]): string {
  const scenes = new Map<string, Passage[]>()
  for (const p of passages) {
    const key = `${p.book}, ${p.title}: ${p.context}`
    scenes.set(key, [...(scenes.get(key) ?? []), p])
  }
  return [...scenes].map(([scene, ps]) => `[${scene}]\n${ps.map((p) => `${promptRef(p)} | ${p.meaning}`).join('\n')}`).join('\n')
}
