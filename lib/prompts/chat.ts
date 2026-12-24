import { SYSTEM_PROMPT_V4 } from '@/lib/prompts/system_v4'
import { parseRef, splitReply } from '@/lib/scripture-page'
import { EARLIER_NOTE, MOMENT_NOTES, momentWith } from '@/lib/prompts/moments'
import { missingGitaVerse } from '@/lib/verses/life'
import { passageBlock, type Passage } from '@/lib/scripture/passages'
import { detectLanguage, type Lang } from '@/lib/language'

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
 *  - questions: left alone it keeps asking, and the person never gets an answer;
 *  - the verse leaf: it attaches one to everything, or repeats the same verse.
 * What it writes is checked again on the way out (lib/reply-gate.ts).
 */
export function replyNote(history: Message[], message: string, voice = false, hasPassages = true): string {
  const { moment, earlier } = momentWith(history, message)
  if (moment !== 'ordinary') return `[${voice ? 'Spoken reply. ' : ''}${(earlier ? EARLIER_NOTE : MOMENT_NOTES)[moment]}]`

  const missing = missingGitaVerse(message)
  if (missing) return `[${voice ? 'Spoken reply. ' : ''}${missing} Say so kindly in your first sentence, make nothing up about it, and ask what they were looking for. Under 50 words. No verse leaf.]`

  const last = lastReply(history)
  const asked = /[?？]["”’)\s]*$/.test(wordsOf(last))
  // Two in a row at most ("Where is he?" "And where is your fear?"), then they get the insight.
  const askedTwice = asked && /[?？]["”’)\s]*$/.test(wordsOf(lastReply(history.slice(0, history.findLastIndex((m) => m.role === 'assistant')))))
  const question = askedTwice
    ? ' You have asked them two things, so now use their answers, bring them to the insight, and ask nothing.'
    : asked
      ? ' You asked them something last time: use what they answered. Bring them to the insight now, or ask one last small question only if it leads straight there.'
      : ' If one small concrete question would start them seeing it, ask only that; if what they told you is already enough, answer.'
  if (voice) return `[Spoken reply: 10 to 25 words for a question, otherwise 30 to 70, in plain sentences someone would say aloud.${question} No <page>, no <next>.]`

  const used = [...new Set(history.flatMap((m) => (m.role === 'assistant' ? splitReply(m.content) : []))
    .flatMap((x) => (x.kind === 'page' && x.page.ref ? [shortRef(x.page.ref)] : [])))]
  const leaf = hasPassages && !last.includes('<page')
    ? ` If something hurts or a real choice is in front of them, and one of the verses found above truly says what you say, add its leaf, but not under a question${used.length ? ` (not ${used.join('; ')}, already shown)` : ''}.`
    : ' No verse leaf this time.'
  return `[30 to 90 words, fewer for small talk or a question. Be specific to them; an answer ends on the line that lands.${question}${leaf} Then the <next> line, unless this is grief or a goodbye.]`
}

/**
 * The prompt ends with example conversations written the same way as the real one. Without a clear
 * break, a short message ("I got the promotion!!") was answered as if it followed the last example.
 */
export const CONVERSATION_STARTS = '\n## The real conversation\nThe examples are over. They were other people: nothing that happened to them happened to this seeker. Answer only what this seeker says below.'

export function buildPrompt(
  passages: Passage[],
  history: Message[],
  message: string,
  systemPrompt?: string,
  opts: { voice?: boolean } = {},
): string {
  const voice = opts.voice === true
  const historyBlock = history
    // Its own words only: old leaves and suggestions would teach it to repeat them, and cost tokens.
    .map((m) => (m.role === 'user' ? `Seeker: ${m.content}` : `Kanha: ${wordsOf(m.content)}`))
    .join('\n')

  return [
    // What never changes comes first, so providers can cache it.
    systemPrompt ?? SYSTEM_PROMPT_V4,
    CONVERSATION_STARTS,
    historyBlock,
    ...(passages.length
      ? ['--- Found in the books for their next message (reference | what it says). Often none fits. ---', passageBlock(passages), '--- End ---']
      : []),
    `Seeker: ${message}`,
    replyNote(history, message, voice, passages.length > 0),
    replyLanguageLine(message, voice),
    'Kanha:',
  ]
    .filter(Boolean)
    .join('\n')
}
