// Reads data/scripture/*.txt, our own plain-words account of the saved books, into parents
// (sections: a scene or a teaching) and children (one verse, or a short run of verses).
//
// Format, one item per line:
//   # text_source|Book title
//   ## 2.11-30|Section title|What is happening, who speaks, the gist
//   2.13|What the verse says|when it may help (optional)
//   16.21|=                      (the meaning lives in lib/verses/life.ts)
// Bhagavatam refs are skandha.chapter for a whole chapter, skandha.chapter.verse for a verse.
// mahabharata.txt and tradition.txt are stories and answers told from no single verse: their numbers
// only keep them in order (the Mahabharata's first number is the book), and are never shown.
// Build-time only: scripts/build-scripture.ts and the tests use it, never a request.

import { LIFE_VERSES } from '@/lib/verses/life'

export type Child = {
  source: string
  /** Display reference without the book: "2.47", "1.2.18-20", "10.80". */
  ref: string
  meaning: string
  helps: string
  /** The verses covered, as stored in krishna_corpus. Empty when that book's rows are commentary. */
  chapter: number | null
  from: number | null
  to: number | null
}
export type Section = { source: string; book: string; ref: string; title: string; context: string; children: Child[] }

/** Not in krishna_corpus, or there mostly as a commentary, so a verse number does not point at a verse. */
const NO_SANSKRIT = new Set(['isha_upanishad', 'prashna_upanishad', 'mandukya_upanishad', 'mahabharata', 'tradition'])

const nums = (ref: string) => {
  const m = /^(?:(\d+)\.)?(?:(\d+)\.)?(\d+)(?:-(\d+))?$/.exec(ref)
  if (!m) throw new Error(`Bad reference: ${ref}`)
  const parts = [m[1], m[2], m[3]].filter((x) => x !== undefined).map(Number)
  return { parts, end: m[4] ? Number(m[4]) : parts[parts.length - 1] }
}

/** Upanishad chapters are stored as 11, 12, 21…; people write 1.1, 1.2, 2.1. Katha's are 1 to 6. */
export function displayRef(source: string, ref: string): string {
  const { parts } = nums(ref)
  if (parts.length !== 2) return ref
  const tail = ref.slice(ref.indexOf('.') + 1)
  if (source === 'mundaka_upanishad' || source === 'aitareya_upanishad') {
    return `${Math.floor(parts[0] / 10)}.${parts[0] % 10}.${tail}`
  }
  if (source === 'katha_upanishad') return `${parts[0] <= 3 ? 1 : 2}.${((parts[0] - 1) % 3) + 1}.${tail}`
  return ref
}

/** Sort key and containment: [chapter, first, last]. */
const span = (ref: string): [number, number, number] => {
  const { parts, end } = nums(ref)
  if (parts.length === 1) return [0, parts[0], end]
  if (parts.length === 3) return [parts[0] * 1000 + parts[1], parts[2], end]
  return [parts[0], parts[1], end]
}

export function parseScripture(files: string[]): Section[] {
  const sections: Section[] = []
  const loose: Child[] = []
  for (const text of files) {
    let source = ''
    let book = ''
    let current: Section | null = null
    for (const raw of text.split('\n')) {
      const line = raw.trim()
      if (!line) continue
      if (line.startsWith('## ')) {
        const [ref, title, context] = line.slice(3).split('|')
        if (!context) throw new Error(`Section without context: ${line}`)
        current = { source, book, ref, title, context, children: [] }
        sections.push(current)
      } else if (line.startsWith('# ')) {
        ;[source, book] = line.slice(2).split('|')
        current = null
      } else {
        const [ref, meaning, helps = ''] = line.split('|')
        if (!meaning) throw new Error(`Line without a meaning: ${line}`)
        if (meaning === '=') continue // filled in below
        const child = toChild(source, ref, meaning, helps)
        if (current) current.children.push(child)
        else loose.push(child)
      }
    }
  }
  for (const v of LIFE_VERSES) loose.push(toChild('bhagavad_gita', v.ref, v.says, v.for))
  for (const c of loose) {
    const home = sections.find((s) => s.source === c.source && covers(s, c))
    if (!home) throw new Error(`No section covers ${c.source} ${c.ref}`)
    home.children.push(c)
  }
  for (const s of sections) {
    s.children.sort((a, b) => order(a.ref) - order(b.ref))
  }
  return sections
}

const order = (ref: string) => {
  const { parts } = nums(ref)
  return parts.length === 3 ? (parts[0] * 1000 + parts[1]) * 1000 + parts[2]
    : parts.length === 2 && parts[0] <= 12 ? (parts[0] * 1000 + parts[1]) * 1000 : (parts[0] * 1000 + (parts[1] ?? 0)) * 1000
}

function covers(s: Section, c: Child): boolean {
  const [sc, from, to] = span(s.ref)
  if (c.source === 'bhagavatam') {
    const { parts } = nums(c.ref)
    return parts[0] === sc && parts[1] >= from && parts[1] <= to
  }
  const [cc, a, b] = span(c.ref)
  return cc === sc && a >= from && b <= to
}

function toChild(source: string, ref: string, meaning: string, helps: string): Child {
  const { parts, end } = nums(ref)
  let at: Pick<Child, 'chapter' | 'from' | 'to'> = { chapter: null, from: null, to: null }
  if (!NO_SANSKRIT.has(source)) {
    if (source === 'bhagavatam') {
      at = parts.length === 3
        ? { chapter: parts[0] * 1000 + parts[1], from: parts[2], to: end }
        : { chapter: parts[0] * 1000 + parts[1], from: null, to: null }
    } else at = { chapter: parts[0], from: parts[1], to: end }
  }
  return { source, ref: displayRef(source, ref), meaning, helps, ...at }
}

/** What gets embedded: the child in its context, so "he" and "this" mean something on their own. */
export function contextual(s: Section, c: Child): string {
  return `${s.book}, ${s.title}. ${s.context} ${c.meaning}${c.helps ? ` Speaks to: ${c.helps}.` : ''}`
}
