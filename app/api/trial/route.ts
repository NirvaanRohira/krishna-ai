import { NextResponse } from 'next/server'
import { classifyMessage } from '@/lib/guardrails/classifier'
import { getGuardrailResponse } from '@/lib/guardrails/responses'
import { letsModelAnswer, momentOf } from '@/lib/prompts/moments'
import { detectLanguage } from '@/lib/language'
import { checkRateLimit } from '@/lib/rateLimit'
import { passagesFor } from '@/lib/scripture/search'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { compareReplies, trialOpen } from '@/lib/trial'

export const maxDuration = 60

const MAX_CHARS = 1000
const MAX_TURNS = 8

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

  // Several paid calls each time, so a leaked link can't run up much of a bill.
  const { allowed, retryAfterSec } = checkRateLimit('trial', { limit: 40, windowMs: 60 * 60_000 })
  if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': String(retryAfterSec) } })

  const body = await req.json().catch(() => null) as { message?: unknown; history?: unknown } | null
  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  const history = parseHistory(body?.history)
  if (!message || message.length > MAX_CHARS || !history) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })

  const lang = detectLanguage(message) === 'hi' ? 'hi' : 'en'
  const category = await classifyMessage(message)
  const fixed = letsModelAnswer(category, history, message) ? undefined : getGuardrailResponse(category, lang, momentOf(message) === 'harm')
  // The real chat doesn't ask a model here either.
  if (fixed !== undefined) return NextResponse.json({ fixed }, noStore)

  const { passages } = await passagesFor(await createServerSupabaseClient(), message, history)
  return NextResponse.json({ replies: await compareReplies(message, lang, passages, history) }, noStore)
}
