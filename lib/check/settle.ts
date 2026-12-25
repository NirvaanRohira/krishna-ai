import type { SupabaseClient } from '@supabase/supabase-js'
import { mentionsBooks, namesBooks, release } from '@/lib/check/claims'
import { verify, type Seen, type Spend, type Verdict } from '@/lib/check/verify'
import { detectLanguage } from '@/lib/language'
import { log } from '@/lib/log'
import { buildPrompt, type PromptOptions } from '@/lib/prompts/chat'
import type { Passage } from '@/lib/scripture/passages'

// Nothing about the books reaches a person unchecked. Ordinary words go straight through; from the
// first sentence about the books the reply waits, is checked against the library, is written again
// once or twice if something is wrong, and in the end says it isn't certain rather than guess.

type Message = { role: 'user' | 'assistant'; content: string }
export type Turn = {
  supabase: SupabaseClient
  message: string
  history: Message[]
  passages: Passage[]
  systemPrompt?: string
  opts: PromptOptions
  /** Asks the writer for a whole reply. */
  write: (prompt: string) => Promise<string>
  spent?: Spend
  /** What happened, for the accuracy test. */
  note?: (step: { text: string; problems: string[]; checked: boolean; writeMs: number; lookMs: number; by: Parameters<Seen>[0][] }) => void
}

const TRIES = 2 // rewrites after the first draft
const MOST_OF_IT = 0.6 // enough of the first draft passed: show that much and don't write it again
const SHORTEST = 60 // "In one telling, yes." is no answer
const LAST_START_MS = 20_000 // no new draft after this long: the person is waiting

/** Said when an answer can't be stood behind. Written by us, so it needs no check. */
export function notCertain(message: string): string {
  const lang = detectLanguage(message)
  if (lang === 'hi') return 'इसका पक्का उत्तर मैं अभी नहीं दे सकता, और जिसे लोग इतनी श्रद्धा से मानते हैं, उस पर अंदाज़ा लगाना ठीक नहीं। इसे किसी ऐसे व्यक्ति से पूछिए जिसने ये ग्रंथ पढ़े हैं, या मुझसे इसका कोई छोटा हिस्सा पूछिए।'
  if (lang === 'hinglish') return 'Iska pakka jawab main abhi nahi de sakta, aur jise log itni shraddha se maante hain, us par andaaza lagana theek nahi. Kisi aise insaan se poochho jisne ye granth padhe hain, ya mujhse iska koi chhota hissa poochho.'
  return 'I am not certain enough of this to tell you, and I will not guess at something people hold this dear. Ask someone who has studied the books, or ask me about one smaller part of it.'
}

/** For someone who spoke of their own life. "I am not certain" would be a cold answer to that. */
export function tellMeMore(message: string): string {
  const lang = detectLanguage(message)
  if (lang === 'hi') return 'इसके बारे में थोड़ा और बताइए। इसमें सबसे भारी बात क्या लग रही है?'
  if (lang === 'hinglish') return 'Iske baare mein thoda aur batao. Isme sabse bhaari baat kya lag rahi hai?'
  return 'Tell me a little more about this. Which part of it is the heaviest?'
}

// Whole paragraphs: picking single sentences once left "And it says the cruel are thrown into dark births" standing alone.
const THE_BOOKS = /\b(?:books?|texts?|it says|they say|kitab\w*|granth\w*)\b|ग्रंथ|ग्रन्थ|किताब|पुस्तक/i
const aboutThemOnly = (draft: string, theirs: string): string => draft.replace(/<next>[\s\S]*$|<page[\s\S]*?(?:<\/page>|$)/gi, '')
  .split(/\n+/).map((p) => p.trim()).filter((p) => p && !THE_BOOKS.test(p) && !mentionsBooks(p, theirs)).join('\n\n')

function again(turn: Turn, sent: string, draft: string, verdict: Verdict): string {
  const { message, history, passages, systemPrompt, opts } = turn
  // Someone who asks whether karma will punish them needs an answer to that, not a change of subject.
  const texts = opts.kind === 'texts' || namesBooks(message)
  // What was found for the reply's own statements often holds the right answer.
  const known = [...passages, ...verdict.evidence.filter((e) => !passages.some((p) => p.source === e.source && p.ref === e.ref))].slice(0, 18)
  const note = `[A first draft was stopped before anyone saw it.
Draft: ${JSON.stringify(draft.slice(0, 1500))}
What was wrong with it:
${verdict.problems.slice(0, 8).map((p) => `- ${p}`).join('\n')}
${texts
    ? 'Write the reply again. Correct what was wrong and leave out what has nothing behind it: say only what the passages above, or your list of moments, say. Add no detail, feeling, reason or quote of your own. If that leaves part of the question open, say in a few words that you are not certain of that part. Do not mention a draft, a library or a check.'
    : `${sent ? `They have already read this much: ${JSON.stringify(sent)}\nWrite only what comes after it, one to three sentences and the <next> line.` : 'Write the reply again.'} This time say nothing at all about the books, their people, or your own life in the old stories: speak only about this person and what they told you. No verse leaf. Do not mention a draft or a check.`}]`
  return buildPrompt(texts ? known : [], history, message, systemPrompt, { ...opts, note })
}

/** Everything said so far. A name from here is one they know. */
const said = (turn: Pick<Turn, 'message' | 'history'>): string => [turn.message, ...turn.history.map((m) => m.content)].join('\n')

/** Checks what was held back, and gives back what may be shown in its place. */
export async function settle(turn: Turn, sent: string, held: string): Promise<string> {
  const started = Date.now()
  const { supabase, message, history, passages, opts, spent } = turn
  // A short follow-up ("and his mother?") means nothing to the checker alone.
  const before = history.findLast((m) => m.role === 'user')?.content
  const question = before ? `(before that: ${before.slice(0, 400)})\n${message}` : message
  const kind = opts.kind ?? 'heart'
  const done = (text: string, tries: number, how: string) => { log.info('check', 'settled', { kind, tries, how, ms: Date.now() - started }); return text }
  let draft = held
  let evidence: Verdict['evidence'] | null = null
  let mine = '' // paragraphs of a draft that say nothing about the books: they stand whatever the check says
  let writeMs = 0 // of a rewrite; the first draft was timed by whoever wrote it
  for (let i = 0; i <= TRIES; i++) {
    // The second attempt at an ordinary reply is told to leave the books alone. If it did, there is nothing to check.
    if (i > 0 && kind !== 'texts' && !mentionsBooks(draft, said(turn))) return done(draft, i, 'without the books')
    if (kind !== 'texts') mine = aboutThemOnly(draft, said(turn)) || mine
    const by: Parameters<Seen>[0][] = []
    const verdict = await verify(supabase, question, sent + draft, kind, evidence ?? passages, spent, (x) => by.push(x), evidence !== null)
    if (kind === 'texts') evidence = verdict.evidence // looking again took two seconds in Hindi
    turn.note?.({ text: draft, problems: verdict.problems, checked: verdict.checked, writeMs, lookMs: verdict.lookMs, by })
    if (verdict.ok) return done(draft, i, 'checked')

    // What passed, up to the first sentence that didn't: later sentences lean on it ("he", "that day").
    const last = i === TRIES || Date.now() - started > LAST_START_MS
    const safe = verdict.safe.slice(sent.length).trimEnd()
    const next = draft.match(/<next>[\s\S]*$/i)?.[0] ?? ''
    // One checker finding a true answer thin is no reason to refuse it.
    const good = kind === 'texts' && verdict.answers && verdict.proven && safe !== '' && (verdict.onlyCard || safe.length === draft.replace(next, '').trimEnd().length || safe.length >= SHORTEST)
    if (good && (verdict.onlyCard || last || verdict.safe.length >= MOST_OF_IT * (sent + draft).replace(/<next>[\s\S]*$|<page[\s\S]*<\/page>/gi, '').length)) return done(`${safe}${next && `\n${next}`}`, i, 'cut short')

    // With no checker answering, another draft about the books could not be checked either.
    if (last || (!verdict.checked && kind === 'texts')) break
    const asked = Date.now()
    try {
      draft = (await turn.write(again(turn, sent, draft, verdict))).trim()
      writeMs = Date.now() - asked
    } catch (err) {
      log.warn('check', 'rewrite failed', {}, err)
      break
    }
    if (!draft) break
    // It follows on from what they have already read.
    if (sent && !/\s$/.test(sent)) draft = `\n\n${draft}`
  }
  log.warn('check', 'not certain', { kind, ms: Date.now() - started })
  // Something plain was already said: better to stop there than to add a guess.
  if (kind === 'texts') return notCertain(message)
  if (sent.trim().length >= 40) return ''
  return mine.length >= SHORTEST ? mine : `${sent.trim() ? '\n\n' : ''}${tellMeMore(message)}`
}

/** The reply as it may be shown: `stream` is what the model writes, word by word. */
export async function* checkedReply(turn: Turn, stream: AsyncIterable<string>): AsyncGenerator<string> {
  let sent = ''
  let waiting = ''
  const before = said(turn)
  // When they bring up the books, he answers about them from his first word, often without a name in it.
  let holding = turn.opts.kind === 'texts' || namesBooks(turn.message)
  for await (const chunk of stream) {
    waiting += chunk
    if (holding) continue
    const r = release(waiting, false, before)
    if (r.free) { sent += r.free; yield r.free }
    waiting = r.rest
    holding = r.holding
  }
  if (!holding) {
    const r = release(waiting, true, before)
    if (r.free) { sent += r.free; yield r.free }
    waiting = r.rest
    holding = r.holding
  }
  if (holding && waiting) yield await settle(turn, sent, waiting)
}
