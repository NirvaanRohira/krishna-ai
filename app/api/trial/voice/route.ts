import { NextResponse } from 'next/server'
import { checkRateLimit } from '@/lib/rateLimit'
import { trialOpen } from '@/lib/trial'
import { TRIAL_LINES, TRIAL_VOICES } from '@/lib/trial-voices'
import { synthesize } from '@/lib/tts'

/** One of the listed voices saying one of the fixed lines, for the owner's listening test. */
export async function POST(req: Request) {
  // Without the private key this route doesn't exist.
  if (!trialOpen(req.headers.get('x-trial-key'))) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { allowed, retryAfterSec } = checkRateLimit('trial-voice', { limit: 80, windowMs: 60 * 60_000 })
  if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': String(retryAfterSec) } })

  const body = await req.json().catch(() => null) as { voice?: unknown; lang?: unknown } | null
  const voice = TRIAL_VOICES.find((v) => v.id === body?.voice)
  const lang = body?.lang === 'en' || body?.lang === 'hi' ? body.lang : null
  if (!voice || !lang) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })

  try {
    const { audio, contentType } = await synthesize(TRIAL_LINES[lang], { voice: { name: `${lang}-IN-${voice.name}`, rate: voice.rate, pitch: voice.pitch } })
    return new Response(new Uint8Array(audio), { headers: { 'Content-Type': contentType, 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[trial] voice failed:', voice.id, lang, err)
    return NextResponse.json({ error: 'unavailable' }, { status: 502 })
  }
}
