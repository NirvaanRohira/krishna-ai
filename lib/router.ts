import type { Choice } from '@/lib/llm'
import type { Lang } from '@/lib/language'
import type { Kind } from '@/lib/scripture/understand'

// Which model writes which reply, best first; the rest are tried in order when one is busy or down.
//
// The idea is Microsoft's BEST-Route (github.com/microsoft/best-route-llm, MIT): judge the message,
// then send it to the cheapest model that answers that kind well. Their code trains a router on
// scored samples and needs a server of its own to run it, so here the judging is what we already
// know for free (language, and the kind from lib/scripture/understand.ts) and the ranking comes
// from our own blind trial (docs/REPLY_STYLE.md).
//
// Every host listed must be named in the privacy notice (app/privacy/page.tsx).

// Best and cheapest writer in the trial, most of all in Hindi and Hinglish. Used once
// OPENROUTER_API_KEY is set, and only at US hosts that keep nothing (lib/llm.ts).
const DEEPSEEK: Choice = { provider: 'deepseek-us', model: 'deepseek/deepseek-v4.1-flash-1214' }
const GPT_OSS: Choice = { provider: 'groq', model: 'openai/gpt-oss-120b' }
// "Preview" at Groq: it can disappear at short notice, so it must never stand alone.
const QWEN: Choice = { provider: 'groq', model: 'qwen/qwen3.8-27b' }

// 23 Dec 2026, 19 made-up messages: the order is the same for every kind of message, because the same
// model won at all of them. Of the two at Groq, Qwen is no better in English, writes broken Hindi and
// Hinglish, and costs about three times as much, so it goes last.

/** Who checks replies afterwards: not the model that wrote them first, so it doesn't mark its own work. */
export const reviewers = (): Choice[] => [GPT_OSS, ...(process.env.OPENROUTER_API_KEY ? [DEEPSEEK] : [])]

type Checker = Choice & { body: Record<string, unknown>; /** Go on to the next model after this long. */ hurryMs?: number }
// Little thinking: medium took 7 to 9 seconds a check. Run scripts/eval_check.ts after changing it.
// Room to think before the answer: at the usual limit a long check was cut off in the middle.
const ROOM = { max_tokens: 4000 }
const text = { type: 'string' }
const obj = (properties: Record<string, object>) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties })
const yesNo = { type: 'string', enum: ['yes', 'no'] }
// Without a fixed shape one answer in four could not be read, and each cost three seconds.
const SHAPE = { response_format: { type: 'json_schema', json_schema: { name: 'check', strict: true, schema: obj({
  lines: { type: 'array', items: obj({ n: { type: 'integer' }, claim: text, verdict: { type: 'string', enum: ['none', 'backed', 'against', 'missing'] }, by: { type: 'array', items: { type: 'integer' } }, says: text, fix: text }) },
  answers: yesNo, softens: yesNo, why: text,
}) } } }

/**
 * Who reads a reply about the books before it is shown (lib/check/verify.ts): two readers from different
 * makers, side by side. In each, the next model steps in when the one before is busy.
 */
export function checkers(): Checker[][] {
  const groq: Checker = { ...GPT_OSS, body: { ...ROOM, reasoning_effort: 'medium' } }
  if (!process.env.OPENROUTER_API_KEY) return [[groq]]
  const baseten: Checker = { provider: 'gpt-oss-us', model: GPT_OSS.model, body: { ...ROOM, ...SHAPE, reasoning: { effort: 'low' } } }
  // Fast enough to think longer: with little thinking it missed lines that were plainly there.
  const cerebras: Checker = { ...baseten, provider: 'gpt-oss-fast', body: { ...baseten.body, reasoning: { effort: 'medium' } }, hurryMs: 6_000 }
  return [
    // Both must answer (lib/check/verify.ts), so a busy one is asked again, and then a third maker's model.
    [cerebras, baseten, groq, { ...QWEN, body: { ...ROOM, reasoning_effort: 'none' } }],
    [{ ...DEEPSEEK, body: ROOM }, { ...DEEPSEEK, body: ROOM }],
  ]
}

/** Who looks again when only one checker objected: one of each maker, and both must agree (lib/check/verify.ts). */
export const umpires = (): Checker[] => process.env.OPENROUTER_API_KEY
  ? [{ provider: 'gpt-oss-fast', model: GPT_OSS.model, body: { max_tokens: 2000, reasoning: { effort: 'medium' } } }, { ...DEEPSEEK, body: { max_tokens: 800 } }]
  : []

export type Route = { lang: Lang; kind: Kind }

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function modelsFor(route: Route): Choice[] {
  return [...(process.env.OPENROUTER_API_KEY ? [DEEPSEEK] : []), GPT_OSS, QWEN]
}
