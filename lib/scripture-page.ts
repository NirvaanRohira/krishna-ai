// What a reply is made of: Kanha's own words, then (sometimes) a small verse leaf, then two
// things the person might say back. The model writes the last two as light XML:
//
//   <page ref="bhagavad_gita chapter 2 verse 47" title="Your right is to the action">
//   <teaching>…</teaching><practice>…</practice>
//   </page>
//   <next>But what if I fail?|I don't know where to start</next>
//
// Replies from before v3, and the daily verse, also carry <moment> and <life>.
//
// This module splits a (possibly still-streaming) reply into text and page segments, builds
// the human label for the reference, and turns everything into plain speech for the voice.

import { BOOK_TITLES } from '@/lib/scripture-meta'

export type ScripturePage = {
  ref: string
  title: string
  moment: string
  teaching: string
  life: string
  practice: string
  /** False while the closing </page> hasn't streamed in yet. */
  complete: boolean
}

export type Segment = { kind: 'text'; text: string } | { kind: 'page'; page: ScripturePage }

const OPEN = /<page\b([^>]*)>/i
const CLOSE = /<\/page>/i

function attr(attrs: string, name: string): string {
  const m = attrs.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i')) ?? attrs.match(new RegExp(`${name}\\s*=\\s*'([^']*)'`, 'i'))
  return (m?.[1] ?? '').trim()
}

function section(body: string, tag: string): string {
  const m = body.match(new RegExp(`<${tag}>([\\s\\S]*?)(?:</${tag}>|$)`, 'i'))
  return (m?.[1] ?? '').replace(/<[^>]*$/, '').trim()
}

/** Drop a half-streamed tag at the very end ("…the moment <tea") so it never flashes on screen. */
function trimPartialTag(s: string): string {
  return s.replace(/<\/?[a-z]*[^>]*$/i, '')
}

const NEXT = /<next>([\s\S]*?)(?:<\/next>|$)/i
const MAX_NEXT_CHARS = 80

/**
 * The two things the person might say back. Plain text, capped. Call it once the reply is done:
 * models sometimes forget the closing tag, so the end of the line closes it too.
 */
export function nextReplies(content: string): string[] {
  const m = content.match(/<next>([^\n]*?)(?:<\/next>|\n|$)/i)
  if (!m) return []
  const out = m[1].split('|').map((x) => x.replace(/<[^>]*>?/g, '').replace(/\s+/g, ' ').trim())
  return [...new Set(out)].filter((x) => x && x.length <= MAX_NEXT_CHARS).slice(0, 2)
}

export function splitReply(content: string): Segment[] {
  const out: Segment[] = []
  let rest = content.replace(NEXT, '')
  while (rest.length) {
    const open = rest.match(OPEN)
    if (!open || open.index === undefined) {
      const text = trimPartialTag(rest).trim()
      if (text) out.push({ kind: 'text', text })
      break
    }
    const before = rest.slice(0, open.index).trim()
    if (before) out.push({ kind: 'text', text: before })
    const afterOpen = rest.slice(open.index + open[0].length)
    const close = afterOpen.match(CLOSE)
    const body = close && close.index !== undefined ? afterOpen.slice(0, close.index) : afterOpen
    out.push({
      kind: 'page',
      page: {
        ref: attr(open[1], 'ref'),
        title: attr(open[1], 'title'),
        moment: section(body, 'moment'),
        teaching: section(body, 'teaching'),
        life: section(body, 'life'),
        practice: section(body, 'practice'),
        complete: Boolean(close),
      },
    })
    rest = close && close.index !== undefined ? afterOpen.slice(close.index + close[0].length) : ''
  }
  return out
}

export function hasPage(content: string): boolean {
  return OPEN.test(content)
}

/** The books a reference can point at. */
export type RefBook = 'gita' | 'bhagavatam' | 'yoga' | 'katha' | 'isha' | 'kena' | 'mundaka' | 'prashna' | 'mandukya' | 'taittiriya' | 'aitareya' | 'other'
export type ParsedRef = { text: RefBook; skandha?: number; chapter?: number; verse?: number; /** Other books: "1.2.20". */ place?: string }

const OTHER_BOOKS: [RegExp, RefBook][] = [
  [/yoga[\s_-]*sutra/, 'yoga'], [/katha/, 'katha'], [/\bish[ao]/, 'isha'], [/kena/, 'kena'], [/mundaka/, 'mundaka'],
  [/prashna/, 'prashna'], [/mandukya/, 'mandukya'], [/taittiriya/, 'taittiriya'], [/aitareya/, 'aitareya'],
]

/** "bhagavad_gita chapter 2 verse 47" / "srimad_bhagavatam 11.17.57" / "Gita 2.47" / "katha_upanishad 1.2.20" */
export function parseRef(ref: string): ParsedRef {
  const r = ref.toLowerCase()
  const nums = (r.match(/\d+/g) ?? []).map(Number)
  if (r.includes('bhagavatam')) {
    const [skandha, chapter, verse] = nums
    return { text: 'bhagavatam', skandha, chapter, verse }
  }
  if (r.includes('gita')) {
    const [chapter, verse] = nums
    return { text: 'gita', chapter, verse }
  }
  const book = OTHER_BOOKS.find(([re]) => re.test(r))?.[1]
  return book && nums.length ? { text: book, place: nums.join('.') } : { text: 'other' }
}

const DEVANAGARI = '०१२३४५६७८९'
export const toDevanagari = (n: number) => String(n).replace(/\d/g, (d) => DEVANAGARI[Number(d)])

/** Display label for a page's reference; generic when it can't be read. */
export function refLabel(ref: string): { book: string; place: string; numeral: string } {
  const p = parseRef(ref)
  if (p.text === 'gita' && p.chapter) {
    return { book: 'Bhagavad Gita', place: `Chapter ${p.chapter}${p.verse ? ` · Verse ${p.verse}` : ''}`, numeral: toDevanagari(p.chapter) }
  }
  if (p.text === 'bhagavatam' && p.skandha) {
    return {
      book: 'Srimad Bhagavatam',
      place: `Canto ${p.skandha}${p.chapter ? ` · Chapter ${p.chapter}` : ''}${p.verse ? ` · Verse ${p.verse}` : ''}`,
      numeral: toDevanagari(p.skandha),
    }
  }
  if (p.place) return { book: BOOK_TITLES[p.text].latin, place: p.place, numeral: toDevanagari(Number(p.place.split('.')[0])) }
  return { book: 'From the teachings', place: '', numeral: 'ॐ' }
}

/** Whether a page's reference is one of the passages actually retrieved for this answer. */
export function refInSources(ref: string, sources: { text_source: string; book_chapter: string | number; verse: string | number }[]): boolean {
  const p = parseRef(ref)
  return sources.some((s) => {
    const ch = Number(s.book_chapter)
    const v = Number(String(s.verse).split(/[-–]/)[0])
    if (p.text === 'gita') return s.text_source === 'bhagavad_gita' && ch === p.chapter && v === p.verse
    if (p.text === 'bhagavatam') {
      return s.text_source === 'bhagavatam' && Math.floor(ch / 1000) === p.skandha && ch % 1000 === p.chapter && (p.verse === undefined || v === p.verse)
    }
    // The server only lets a leaf through when its verse was found (lib/reply-gate.ts); the book is enough here.
    return p.text !== 'other' && s.text_source === (p.text === 'yoga' ? 'yoga_sutras' : `${p.text}_upanishad`)
  })
}

/**
 * What the voice says, and what the model is shown of its own earlier replies: Kanha's words.
 * The leaf is there to be read, not read out. (A reply that is only a page still says its teaching.)
 */
export function toSpeech(content: string): string {
  const segs = splitReply(content)
  const words = segs.flatMap((x) => (x.kind === 'text' ? [x.text] : []))
  const said = words.length ? words : segs.flatMap((x) => (x.kind === 'page' ? [x.page.teaching] : []))
  return said.join(' ').replace(/\s+/g, ' ').trim()
}

/** Plain text for captions, previews and memory. */
export const toPlain = toSpeech
