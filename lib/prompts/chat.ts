import { SYSTEM_PROMPT_V3 } from '@/lib/prompts/system_v3'
import { parseRef, splitReply } from '@/lib/scripture-page'
import { MOMENT_NOTES, momentOf } from '@/lib/prompts/moments'
import { missingGitaVerse } from '@/lib/verses/life'

function formatRef(source: string, bookChapter: string | number, verse: string | number): string {
  const src = String(source)
  const ch = Number(bookChapter)
  // The corpus stores the Bhagavatam under text_source 'bhagavatam' with the chapter
  // skandha-encoded as skandha*1000 + chapter (e.g. 11002). Decode it and render the
  // human label the system prompts describe ('srimad_bhagavatam Skandha X Chapter Y ...').
  if (src === 'bhagavatam' && ch >= 1000) {
    const skandha = Math.floor(ch / 1000)
    const chapter = ch % 1000
    return `srimad_bhagavatam Skandha ${skandha} Chapter ${chapter} verse ${verse}`
  }
  if (src === 'bhagavad_gita') return `bhagavad_gita chapter ${bookChapter} verse ${verse}`
  if (src === 'yoga_sutras') return `yoga_sutras ${bookChapter}.${verse}`
  return `${src} ${bookChapter}.${verse}`
}
import type { RRFResult } from '@/lib/retrieval/rrfMerge'
import { detectLanguage, type Lang } from '@/lib/language'
import type { LookupResult } from '@/lib/retrieval/structuralLookup'

type Message = { role: 'user' | 'assistant'; content: string }

const LANGUAGE_NAMES: Partial<Record<Lang, string>> = {
  hi: 'Hindi, in Devanagari script', bn: 'Bengali, in Bengali script', ta: 'Tamil, in Tamil script', te: 'Telugu, in Telugu script',
  kn: 'Kannada, in Kannada script', ml: 'Malayalam, in Malayalam script', gu: 'Gujarati, in Gujarati script',
  pa: 'Punjabi, in Gurmukhi script', or: 'Odia, in Odia script', hinglish: 'Hinglish (Hindi written in Latin letters, the way the seeker writes)',
}

/**
 * The reply language, stated right before the answer is written: models drift to English
 * when the long system prompt and the context are English, so a rule buried at the top of
 * the prompt isn't enough. Everything the seeker reads (including the page's sections and
 * title) follows it; the page's ref attribute stays as the context label.
 */
export function replyLanguageLine(message: string, voice = false): string {
  const name = LANGUAGE_NAMES[detectLanguage(message)]
  // Said out loud for English too: with Hindi in the prompt's examples, silence isn't enough.
  if (!name) return '[Reply in the language the seeker just wrote in, which looks like English. Not Hindi.]'
  return voice
    ? `[Speak your entire reply in ${name}.]`
    : `[Write your entire reply in ${name}: your words, the next line, and the title, teaching and practice of a leaf. A leaf still starts exactly <page ref="gita 2.47" title="…">, with its own reference.]`
}

const shortRef = (ref: string) => { const p = parseRef(ref); return p.text === 'gita' ? `gita ${p.chapter}.${p.verse}` : ref }
const lastReply = (history: Message[]) => [...history].reverse().find((m) => m.role === 'assistant')?.content ?? ''
const wordsOf = (content: string) => splitReply(content).flatMap((x) => (x.kind === 'text' ? [x.text] : [])).join('\n')

/**
 * The note placed right before the reply, where models follow instructions best. Two things are
 * decided here rather than left to the model, because left alone it gets them wrong:
 *  - questions: having asked one, it asks another, and the person never gets an answer;
 *  - the verse leaf: it attaches one to everything, or repeats the same verse.
 * What it writes is checked again on the way out (lib/reply-gate.ts).
 */
export function replyNote(history: Message[], message: string, voice = false): string {
  const moment = momentOf(message)
  if (moment !== 'ordinary') return `[${voice ? 'Spoken reply. ' : ''}${MOMENT_NOTES[moment]}]`

  const missing = missingGitaVerse(message)
  if (missing) return `[${voice ? 'Spoken reply. ' : ''}${missing} Say so kindly in your first sentence, make nothing up about it, and ask what they were looking for. Under 50 words. No verse leaf.]`

  const last = lastReply(history)
  const asked = /[?？]["”’)\s]*$/.test(wordsOf(last))
  const noQuestion = asked ? ' You asked them something last time, so answer now and ask nothing.' : ''
  if (voice) return `[Spoken reply: 25 to 60 words, answer first, plain sentences someone would say aloud.${noQuestion} No <page>, no <next>.]`

  const used = [...new Set(history.flatMap((m) => (m.role === 'assistant' ? splitReply(m.content) : []))
    .flatMap((x) => (x.kind === 'page' && x.page.ref ? [shortRef(x.page.ref)] : [])))]
  const leaf = !last.includes('<page')
    ? ` If something hurts or a real choice is in front of them, and one of your verses truly says what you say, add its leaf${used.length ? ` (not ${used.join('; ')}, already shown)` : ''}.`
    : ' No verse leaf this time.'
  return `[35 to 80 words, fewer for small talk. Answer first, be specific to them, end on the line that lands.${noQuestion}${leaf} Then the <next> line, unless this is grief or a goodbye.]`
}

export function buildPrompt(
  sources: RRFResult[],
  history: Message[],
  message: string,
  systemPrompt?: string,
  anchors?: LookupResult[],
  opts: { voice?: boolean } = {},
): string {
  const voice = opts.voice === true
  const anchorBlock = anchors && anchors.length > 0
    ? anchors.map(a => `[Anchor] ${a.label} (${a.text_source} ${a.book_chapter}:${a.verse_start}-${a.verse_end})`).join('\n')
    : ''

  const contextBlock = sources
    .map((s, i) => `[${i + 1}] ${formatRef(s.text_source, s.book_chapter, s.verse)}: ${s.text}`)
    .join('\n')

  const historyBlock = history
    // Its own words only: old leaves and suggestions would teach it to repeat them, and cost tokens.
    .map((m) => (m.role === 'user' ? `Seeker: ${m.content}` : `Kanha: ${wordsOf(m.content)}`))
    .join('\n')

  return [
    systemPrompt ?? SYSTEM_PROMPT_V3,
    '',
    ...(anchorBlock || contextBlock
      ? ['--- Passages found for this question (Sanskrit, for reference) ---', anchorBlock, contextBlock, '--- End ---']
      : []),
    '',
    historyBlock,
    `Seeker: ${message}`,
    replyNote(history, message, voice),
    replyLanguageLine(message, voice),
    'Kanha:',
  ]
    .filter(Boolean)
    .join('\n')
}
