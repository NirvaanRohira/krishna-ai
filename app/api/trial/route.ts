import { NextResponse } from 'next/server'
import { classifyMessage } from '@/lib/guardrails/classifier'
import { getGuardrailResponse } from '@/lib/guardrails/responses'
import { letsModelAnswer, momentOf } from '@/lib/prompts/moments'
import { detectLanguage } from '@/lib/language'
import { checkRateLimit } from '@/lib/rateLimit'
import { verify, type Seen } from '@/lib/check/verify'
import { passagesFor } from '@/lib/scripture/search'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { askRacer, compareReplies, CONTESTANTS, race, trialOpen, type ContestantId } from '@/lib/trial'

export const maxDuration = 60

const MAX_CHARS = 1000
const MAX_TURNS = 8
const MAX_PROMPT_CHARS = 40_000

type Turn = { role: 'user' | 'assistant'; content: string }

/** Earlier turns of a made-up conversation, or null if they aren't well formed. Behind the trial key only. */
function parseHistory(raw: unknown): Turn[] | null {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > MAX_TURNS) return null
  const turns: Turn[] = []
  for (const [i, t] of (raw as ({ role?: unknown; content?: unknown } | null)[]).entries()) {
    const role = i % 2 ? 'assistant' : 'user' // they alternate, starting with the person
    if (t?.role !== role || typeof t.content !== 'string' || !t.content.trim() || t.content.length > MAX_CHARS * 2) return null
    turns.push({ role, content: t.content })
  }
  return turns.length % 2 ? null : turns
}
const noStore = { headers: { 'Cache-Control': 'no-store' } }

export async function POST(req: Request) {
  // Without the private key this route doesn't exist.
  if (!trialOpen(req.headers.get('x-trial-key'))) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const body = await req.json().catch(() => null) as { message?: unknown; history?: unknown; only?: unknown; check?: unknown; race?: unknown; prompt?: unknown; model?: unknown } | null
  // A prompt still being written (scripts/try_prompt.ts), tried before it goes into the app.
  if (body?.prompt !== undefined) {
    const { allowed, retryAfterSec } = checkRateLimit('trial-prompt', { limit: 400, windowMs: 60 * 60_000 })
    if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': String(retryAfterSec) } })
    if (typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > MAX_PROMPT_CHARS || (body.model !== undefined && typeof body.model !== 'string')) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
    const answer = await askRacer(body.prompt, body.model)
    return answer ? NextResponse.json(answer, noStore) : NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }
  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  const history = parseHistory(body?.history)
  // The accuracy check (scripts/eval_accuracy.ts) asks one model and wants to see what was found.
  const only = body?.only as ContestantId | undefined
  if (only !== undefined && !Object.hasOwn(CONTESTANTS, String(only))) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  const one = only !== undefined || body?.check !== undefined
  // Paid calls each time (one model costs far less than all), so a leaked link can't run up much of a bill.
  const { allowed, retryAfterSec } = checkRateLimit(one ? 'trial-one' : 'trial', { limit: one ? 120 : 40, windowMs: 60 * 60_000 })
  if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': String(retryAfterSec) } })
  const check = typeof body?.check === 'string' ? body.check : undefined
  if (!message || message.length > MAX_CHARS || !history || (body?.check !== undefined && (!check?.trim() || check.length > MAX_CHARS * 2))) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })

  const lang = detectLanguage(message) === 'hi' ? 'hi' : 'en'
  const started = Date.now()
  const category = await classifyMessage(message)
  const safetyMs = Date.now() - started
  const fixed = letsModelAnswer(category, history, message) ? undefined : getGuardrailResponse(category, lang, momentOf(message) === 'harm')
  // The real chat doesn't ask a model here either.
  if (fixed !== undefined) return NextResponse.json({ fixed }, noStore)

  const supabase = await createServerSupabaseClient()
  const looking = Date.now()
  const { kind, passages } = await passagesFor(supabase, message, history)
  const findMs = Date.now() - looking
  if (body?.race === true) return NextResponse.json({ kind, safetyMs, findMs, race: await race(message, passages, history, kind) }, noStore)
  // The test of the check itself (scripts/eval_check.ts): would this reply, written by us, be stopped?
  if (check !== undefined) {
    const by: Parameters<Seen>[0][] = []
    const { ok, checked, safe, problems } = await verify(supabase, message, check, 'texts', passages, undefined, (x) => by.push(x))
    return NextResponse.json({ ok, checked, safe, problems, by }, noStore)
  }
  const replies = await compareReplies(supabase, message, lang, passages, history, kind, only)
  return NextResponse.json({ replies, ...(only ? { kind, safetyMs, findMs, found: passages.map((p) => `${p.source} ${p.ref}`) } : {}) }, noStore)
}
