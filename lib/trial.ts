import { randomInt, timingSafeEqual } from 'node:crypto'
import { askModel, errorCode, type LLMErrorCode } from '@/lib/llm'
import { buildPrompt } from '@/lib/prompts/chat'
import { harmHelpline, momentOf } from '@/lib/prompts/moments'
import { ReplyGate } from '@/lib/reply-gate'
import { log } from '@/lib/log'

// A blind comparison of models writing the same Kanha reply (docs/REPLY_STYLE.md).
// Open only with a private link, and only until TRIAL_ENDS. Nothing typed or answered is stored.

/**
 * US dollars per million tokens, from each provider's price page on 23 Dec 2026.
 * Effort is how long each may think: low, as in production; minimal is Flash-Lite's own default.
 */
export const CONTESTANTS = {
  current: { provider: 'groq', model: 'openai/gpt-oss-120b', effort: 'low', name: 'Current (gpt-oss-120b)', usd: { in: 0.33, cached: 0.17, out: 0.71 } },
  gemini: { provider: 'gemini', model: 'gemini-helium', effort: 'low', name: 'Gemini (Helium)', usd: { in: 1.5, cached: 0.075, out: 7.5 } },
  lite: { provider: 'gemini', model: 'gemini-3.5-flash-lite', effort: 'minimal', name: 'Gemini (3.5 Flash-Lite)', usd: { in: 0.3, cached: 0.03, out: 2.5 } },
} as const
export type ContestantId = keyof typeof CONTESTANTS

export type TrialReply = { id: ContestantId; name: string; text: string; ms: number; usd: number; error?: LLMErrorCode }

/** Closed unless a long key and a future end date are both configured, and the key matches. */
export function trialOpen(given: string | null, now = Date.now()): boolean {
  const key = process.env.TRIAL_KEY ?? ''
  const ends = Date.parse(process.env.TRIAL_ENDS ?? '')
  if (key.length < 32 || !(ends > now) || !given) return false
  const a = Buffer.from(key), b = Buffer.from(given)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Inside the route's 60 seconds, leaving time for the safety check before it.
const DEADLINE_MS = 48_000

/** How long to wait before asking a busy model again, or null when asking again won't help. */
function retryIn(err: unknown): number | null {
  const e = err as { status?: number; quotaId?: string; headers?: { get?: (name: string) => string | null } }
  if (e?.quotaId?.includes('PerDay')) return null
  if (e?.status === 429) return (Number(e.headers?.get?.('retry-after')) || 15) * 1000 + 500
  return typeof e?.status === 'number' && e.status >= 500 ? 2_000 : null
}

/** A rate limit or an overloaded server says nothing about the writing, so wait and ask again. */
async function askPatiently(provider: string, model: string, prompt: string, effort: 'minimal' | 'low') {
  const deadline = Date.now() + DEADLINE_MS
  for (;;) {
    try {
      return await askModel(provider, model, prompt, Math.min(30_000, deadline - Date.now()), effort)
    } catch (err) {
      const wait = retryIn(err)
      if (wait === null || Date.now() + wait + 5_000 > deadline) throw err
      await new Promise((r) => setTimeout(r, wait))
    }
  }
}

/** Every model answers the same prompt, through the same checks as the real chat, in random order. */
export async function compareReplies(message: string, lang: 'en' | 'hi'): Promise<TrialReply[]> {
  const prompt = buildPrompt([], [], message)
  const moment = momentOf(message)
  const replies = await Promise.all((Object.keys(CONTESTANTS) as ContestantId[]).map(async (id): Promise<TrialReply> => {
    const { provider, model, effort, name, usd } = CONTESTANTS[id]
    try {
      const r = await askPatiently(provider, model, prompt, effort)
      const gate = new ReplyGate([], moment !== 'ordinary')
      gate.push(r.text)
      gate.end()
      const text = gate.text.trim()
      return {
        id, name, ms: r.ms,
        text: text && moment === 'harm' ? `${text}\n\n${harmHelpline(lang)}` : text,
        usd: ((r.tokensIn - r.tokensCached) * usd.in + r.tokensCached * usd.cached + r.tokensOut * usd.out) / 1e6,
        ...(text ? {} : { error: 'internal' as const }),
      }
    } catch (err) {
      const error = errorCode(err)
      log.error('trial', 'model failed', { model, code: error, quota: (err as { quotaId?: string }).quotaId }, err)
      return { id, name, text: '', ms: 0, usd: 0, error }
    }
  }))
  // Fisher-Yates: every order is equally likely, so position gives nothing away.
  for (let i = replies.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    const moved = replies[i]
    replies[i] = replies[j]
    replies[j] = moved
  }
  return replies
}
