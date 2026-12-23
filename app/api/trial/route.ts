import { NextResponse } from 'next/server'
import { classifyMessage } from '@/lib/guardrails/classifier'
import { getGuardrailResponse } from '@/lib/guardrails/responses'
import { momentOf } from '@/lib/prompts/moments'
import { detectLanguage } from '@/lib/language'
import { checkRateLimit } from '@/lib/rateLimit'
import { passagesFor } from '@/lib/scripture/search'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { compareReplies, trialOpen } from '@/lib/trial'

export const maxDuration = 60

const MAX_CHARS = 1000
const noStore = { headers: { 'Cache-Control': 'no-store' } }

export async function POST(req: Request) {
  // Without the private key this route doesn't exist.
  if (!trialOpen(req.headers.get('x-trial-key'))) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Several paid calls each time, so a leaked link can't run up much of a bill.
  const { allowed, retryAfterSec } = checkRateLimit('trial', { limit: 40, windowMs: 60 * 60_000 })
  if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': String(retryAfterSec) } })

  const body = await req.json().catch(() => null) as { message?: unknown } | null
  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  if (!message || message.length > MAX_CHARS) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })

  const lang = detectLanguage(message) === 'hi' ? 'hi' : 'en'
  const fixed = getGuardrailResponse(await classifyMessage(message), lang, momentOf(message) === 'harm')
  // The real chat doesn't ask a model here either.
  if (fixed !== undefined) return NextResponse.json({ fixed }, noStore)

  const { passages } = await passagesFor(await createServerSupabaseClient(), message, [])
  return NextResponse.json({ replies: await compareReplies(message, lang, passages) }, noStore)
}
