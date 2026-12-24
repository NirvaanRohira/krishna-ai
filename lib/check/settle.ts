import type { SupabaseClient } from '@supabase/supabase-js'
import { mentionsBooks, release } from '@/lib/check/claims'
import { verify, type Spend, type Verdict } from '@/lib/check/verify'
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
  note?: (step: { text: string; problems: string[]; checked: boolean }) => void
}

const TRIES = 2 // rewrites after the first draft

/** Said when an answer can't be stood behind. Written by us, so it needs no check. */
export function notCertain(message: string): string {
  const lang = detectLanguage(message)
  if (lang === 'hi') return 'इसका पक्का उत्तर मैं अभी नहीं दे सकता, और जिसे लोग इतनी श्रद्धा से मानते हैं, उस पर अंदाज़ा लगाना ठीक नहीं। इसे किसी ऐसे व्यक्ति से पूछिए जिसने ये ग्रंथ पढ़े हैं, या मुझसे इसका कोई छोटा हिस्सा पूछिए।'
  if (lang === 'hinglish') return 'Iska pakka jawab main abhi nahi de sakta, aur jise log itni shraddha se maante hain, us par andaaza lagana theek nahi. Kisi aise insaan se poochho jisne ye granth padhe hain, ya mujhse iska koi chhota hissa poochho.'
  return 'I am not certain enough of this to tell you, and I will not guess at something people hold this dear. Ask someone who has studied the books, or ask me about one smaller part of it.'
}

function again(turn: Turn, sent: string, draft: string, verdict: Verdict): string {
  const { message, history, passages, systemPrompt, opts } = turn
  const texts = opts.kind === 'texts'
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

/** Checks what was held back, and gives back what may be shown in its place. */
export async function settle(turn: Turn, sent: string, held: string): Promise<string> {
  const started = Date.now()
  const { supabase, message, history, passages, opts, spent } = turn
  // A short follow-up ("and his mother?") means nothing to the checker alone.
  const before = history.findLast((m) => m.role === 'user')?.content
  const question = before ? `(before that: ${before.slice(0, 400)})\n${message}` : message
  const kind = opts.kind ?? 'heart'
  let draft = held
  for (let i = 0; i <= TRIES; i++) {
    // The second attempt at an ordinary reply is told to leave the books alone. If it did, there is nothing to check.
    if (i > 0 && kind !== 'texts' && !mentionsBooks(draft)) { log.info('check', 'settled', { kind, tries: i, how: 'without the books', ms: Date.now() - started }); return draft }
    const verdict = await verify(supabase, question, sent + draft, kind, passages, spent)
    turn.note?.({ text: draft, problems: verdict.problems, checked: verdict.checked })
    if (verdict.ok) { log.info('check', 'settled', { kind, tries: i, how: 'checked', ms: Date.now() - started }); return draft }
    // With no checker answering, another draft about the books could not be checked either.
    if (i === TRIES || (!verdict.checked && kind === 'texts')) break
    try {
      draft = (await turn.write(again(turn, sent, draft, verdict))).trim()
    } catch (err) {
      log.warn('check', 'rewrite failed', {}, err)
      break
    }
    if (!draft) break
  }
  log.warn('check', 'not certain', { kind, ms: Date.now() - started })
  // Something plain was already said: better to stop there than to add a guess.
  return kind !== 'texts' && sent.trim().length >= 40 ? '' : notCertain(message)
}

/** The reply as it may be shown: `stream` is what the model writes, word by word. */
export async function* checkedReply(turn: Turn, stream: AsyncIterable<string>): AsyncGenerator<string> {
  let sent = ''
  let waiting = ''
  // A question about the books is about the books from its first word.
  let holding = turn.opts.kind === 'texts'
  for await (const chunk of stream) {
    waiting += chunk
    if (holding) continue
    const r = release(waiting)
    if (r.free) { sent += r.free; yield r.free }
    waiting = r.rest
    holding = r.holding
  }
  if (!holding) {
    const r = release(waiting, true)
    if (r.free) { sent += r.free; yield r.free }
    waiting = r.rest
    holding = r.holding
  }
  if (holding && waiting) yield await settle(turn, sent, waiting)
}
