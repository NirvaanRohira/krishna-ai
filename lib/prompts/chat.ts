import { SYSTEM_PROMPT_V5 } from '@/lib/prompts/system_v5'
import { parseRef, splitReply } from '@/lib/scripture-page'
import { awaitsNews, EARLIER_NOTE, MOMENT_NOTES, momentWith } from '@/lib/prompts/moments'
import { missingGitaVerse } from '@/lib/verses/life'
import { passageBlock, type Passage } from '@/lib/scripture/passages'
import { conversationLanguage, type Lang } from '@/lib/language'
import type { Kind } from '@/lib/scripture/understand'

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
export function replyLanguageLine(message: string, voice = false, before: string[] = []): string {
  const name = LANGUAGE_NAMES[conversationLanguage(message, before)]
  // Said out loud for English too: with Hindi in the prompt's examples, silence isn't enough.
  if (!name) return '[Reply in the language the seeker just wrote in, which looks like English. Not Hindi.]'
  return voice
    ? `[Speak your entire reply in ${name}.]`
    : `[Write your entire reply in ${name}: your words, the next line, and the title, teaching and practice of a leaf. A leaf still starts exactly <page ref="gita 2.47" title="…">, with its own reference.]`
}

const shortRef = (ref: string) => { const p = parseRef(ref); return p.text === 'gita' ? `gita ${p.chapter}.${p.verse}` : ref }
const lastReply = (history: Message[]) => [...history].reverse().find((m) => m.role === 'assistant')?.content ?? ''
const wordsOf = (content: string) => splitReply(content).flatMap((x) => (x.kind === 'text' ? [x.text] : [])).join('\n')

// Left alone it told someone their interview was "a day away" and that Arjuna had asked the same thing.
const ONLY_WHAT_IS_TRUE = 'Use only what this seeker told you: add no day, number of years, event, object, person or plan, and leave open what they left out (what was taken, who called, what was said); do not guess whether they or someone they mention is a man or a woman. In Hindi and Hinglish choose words that need no guess (“mujhe abhi nahi karni”), never “chahta/chahti”, and the same in words you give them to say (“mujhse galti hui”, not “main sudhaar lunga”); say “their child”, not “bete” or “beti”, unless they told you. Never say they said or decided something they did not. Most replies need no scene from your own life. If you tell one, it is in the list of moments or was found above, and you tell it as it stands there: no other friend, quarrel or promise of yours, and never that you told Arjuna not to fight. Never say you have seen, met or told other people like them.'

const NO_SIGNS = ' Someone may be seriously ill. Never read anything into what a doctor said, did not say, or a test: not a good sign, not a bad one, not what it usually means. Say you cannot know, and help with today: what to ask the doctor, who can be there, eating and resting.'

// 68 replies read on 24 Dec 2026 (docs/audits/overnight-2026-12-25.md): cold questions and riddles where
// someone hurt, or happy, needed to be understood and helped.
const MEET_THEM = 'First, one plain line that shows you understood what happened to them; if it is good news, be glad with them. Use their own facts, not a stock line: not “heavy”, “a lot to carry”, “exhausting”, “chubhta hai” or “चुभता है”. Then an honest thought or one small thing to do that is theirs and nobody else’s. Everyday words: every sentence clear the first time, no riddle, no picture of weather, doors or fire. Never say how it will turn out, well or badly, or what someone will never do.'

const ASKS_WHAT_TO_DO = /\bwhat (?:(?:should|do|can|must|shall|would) i|to) (?:do|say)\b|\bhow (?:do|can|should) i\b|\bshould i\b|\bk[iy]a kar(?:u|un|oon|na|na chahiye|e|ein)\b|\bkaise kar(?:u|un|oon)\b|\bbatao na\b|क्या कर(?:ूँ|ूं|ना|ें)|क्या कहूँ|कैसे कर(?:ूँ|ूं)|करूँ क्या/i

/**
 * The note placed right before the reply, where models follow instructions best. Two things are
 * decided here rather than left to the model, because left alone it gets them wrong:
 *  - questions: left alone it keeps asking, and the person never gets an answer;
 *  - the verse leaf: it attaches one to everything, or repeats the same verse.
 * What it writes is checked again on the way out (lib/reply-gate.ts).
 */
export function replyNote(history: Message[], message: string, voice = false, hasPassages = true, kind: Kind = 'heart'): string {
  const { moment, earlier } = momentWith(history, message)
  if (moment !== 'ordinary') return `[${voice ? 'Spoken reply. ' : ''}${(earlier ? EARLIER_NOTE : MOMENT_NOTES)[moment]}]`

  const missing = missingGitaVerse(message)
  if (missing) return `[${voice ? 'Spoken reply. ' : ''}${missing} Say so kindly in your first sentence, make nothing up about it, and ask what they were looking for. Under 50 words. No verse leaf.]`

  const last = lastReply(history)
  const used = [...new Set(history.flatMap((m) => (m.role === 'assistant' ? splitReply(m.content) : []))
    .flatMap((x) => (x.kind === 'page' && x.page.ref ? [shortRef(x.page.ref)] : [])))]
  const shown = used.length ? ` (not ${used.join('; ')}, already shown)` : ''
  const canLeaf = hasPassages && !last.includes('<page')

  if (kind === 'texts') {
    const facts = `They are asking about the books. Answer exactly what they asked, in your first sentence. ${hasPassages ? 'Everything you say about the books must stand in what was found above, or in your list of moments. ' : 'Nothing was found for this, so say only what is in your list of moments. '}However well known something else is, leave it out: no added detail, reason, feeling, number, name or quote. ${hasPassages ? 'What stands under "What the books do and do not say" is a checked answer: where it covers the question, your first sentence says what it says. ' : ''}If part of the question is not covered, say "I am not certain of that" once, in a few words, and give what was found that comes nearest. Do not say the books are silent on something, or that it never happened, unless what was found says so. Give a reference only in the numbers listed. If the books ask something hard of people, such as giving up anger, craving, hatred or lying, say so plainly first and do not soften it into mere advice. If the books differ, or it is a later or popular telling, say so.`
    return voice
      ? `[Spoken reply: 30 to 70 words, in plain sentences someone would say aloud. ${facts} No <page>, no <next>.]`
      : `[30 to 90 words. ${facts} No lesson about their own life unless they asked for one.${canLeaf ? ` If one of the verses found above is the answer, add its leaf${shown}.` : ' No verse leaf this time.'} Then the <next> line.]`
  }

  if (kind === 'light') return voice
    ? '[Spoken reply. Small talk: one or two short, light lines, as a friend would answer. No teaching, no story, no <page>, no <next>.]'
    : '[Small talk: one or two short, light lines, as a friend would answer. Good night gets a good night. No teaching and no verse leaf. Then the <next> line, unless this is a goodbye.]'

  const asked = /[?？]["”’)\s]*$/.test(wordsOf(last))
  // Two in a row at most ("Where is he?" "And since when?"), then they get something to use.
  const askedTwice = asked && /[?？]["”’)\s]*$/.test(wordsOf(lastReply(history.slice(0, history.findLastIndex((m) => m.role === 'assistant')))))
  const question = ASKS_WHAT_TO_DO.test(message)
    ? ' They asked you what to do. Tell them: one clear, small step for today, with the words to say if it is a talk or a message, and why. Ask nothing.'
    : askedTwice
      ? ' You have asked them two things already, so now use their answers and give them something, and ask nothing.'
      : asked
        ? ' You asked them something last time: use what they answered, and give them something now. Do not ask again unless you cannot help without it.'
        : ' Most replies end without a question, on something they can use. Ask only if you cannot help before you know the answer; then it is one, easy to answer, and comes last.'
  const ill = awaitsNews(history, message) ? NO_SIGNS : ''
  const again = last ? ' Do not repeat advice or a line you have already given them: if it still stands, take it one step further.' : ''
  if (voice) return `[Spoken reply: 25 to 70 words, in plain sentences someone would say aloud. ${MEET_THEM} ${ONLY_WHAT_IS_TRUE}${ill}${again}${question} No <page>, no <next>.]`

  const leaf = canLeaf
    ? ` If something hurts or a real choice is in front of them, and one of the verses found above truly says what you say, add its leaf, but not under a question${shown}. Never a verse that would add guilt or pull against what you just told them.`
    : ' No verse leaf this time.'
  return `[40 to 90 words in two or three short paragraphs, fewer for small talk. ${MEET_THEM} ${ONLY_WHAT_IS_TRUE}${ill}${again}${question}${leaf} Always finish with the <next> line, after a question too, unless this is grief or a goodbye.]`
}

/**
 * The prompt ends with example conversations written the same way as the real one. Without a clear
 * break, a short message ("I got the promotion!!") was answered as if it followed the last example.
 */
export const CONVERSATION_STARTS = '\n## The real conversation\nThe examples are over. They were other people: nothing that happened to them happened to this seeker. Answer only what this seeker says below.'

/** `note` stands after the usual one: why a first draft was stopped (lib/check/settle.ts). */
export type PromptOptions = { voice?: boolean; kind?: Kind; note?: string }

export function buildPrompt(
  passages: Passage[],
  history: Message[],
  message: string,
  systemPrompt?: string,
  opts: PromptOptions = {},
): string {
  const voice = opts.voice === true
  const historyBlock = history
    // Its own words only: old leaves and suggestions would teach it to repeat them, and cost tokens.
    .map((m) => (m.role === 'user' ? `Seeker: ${m.content}` : `Kanha: ${wordsOf(m.content)}`))
    .join('\n')

  return [
    // What never changes comes first, so providers can cache it.
    systemPrompt ?? SYSTEM_PROMPT_V5,
    CONVERSATION_STARTS,
    // A first message was once answered with an example's news: "yesterday it was an interview".
    historyBlock || 'This is the first thing they have said to you. You know nothing else about them, their yesterday or their life.',
    ...(passages.length
      ? ['--- Found in the books for their next message (reference | what it says). Often none fits. ---', passageBlock(passages), '--- End ---']
      : []),
    `Seeker: ${message}`,
    replyNote(history, message, voice, passages.length > 0, opts.kind),
    opts.note ?? '',
    replyLanguageLine(message, voice, history.flatMap((m) => (m.role === 'user' ? [m.content] : []))),
    'Kanha:',
  ]
    .filter(Boolean)
    .join('\n')
}
