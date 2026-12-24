import { randomInt, timingSafeEqual } from 'node:crypto'
import { askModel, errorCode, type LLMErrorCode } from '@/lib/llm'
import { buildPrompt } from '@/lib/prompts/chat'
import { harmHelpline, momentOf, momentWith } from '@/lib/prompts/moments'
import { ReplyGate } from '@/lib/reply-gate'
import type { Passage } from '@/lib/scripture/passages'
import type { Kind } from '@/lib/scripture/understand'
import { log } from '@/lib/log'
import { namesBooks, release } from '@/lib/check/claims'
import { settle, type Turn } from '@/lib/check/settle'
import type { SupabaseClient } from '@supabase/supabase-js'

// A blind comparison of models writing the same Kanha reply (docs/REPLY_STYLE.md).
// Open only with a private link, and only until TRIAL_ENDS. Nothing typed or answered is stored.

/**
 * US dollars per million tokens, list prices on 23 Dec 2026 from each provider's page. DeepSeek
 * doubles at its peak hours.
 * `body` turns thinking off or down; every provider spells that differently.
 * Tried and dropped the same day: GLM-5.3-Flash and Qwen 4 35B on NVIDIA's free service (never answered in 30s),
 * Gemma 4 31B on the Gemini API (2 answers of 7, over 20s each), Gemini Helium (too slow and costly).
 */
export const CONTESTANTS = {
  current: { provider: 'groq', model: 'openai/gpt-oss-120b', body: { reasoning_effort: 'low' }, name: 'GPT-OSS 120B (on Groq)', usd: { in: 0.33, cached: 0.17, out: 0.71 } },
  qwen: { provider: 'groq', model: 'qwen/qwen3.8-27b', body: { reasoning_effort: 'none' }, name: 'Qwen 3.8 27B (on Groq)', usd: { in: 0.8, cached: 0.8, out: 4 } },
  dsflash: { provider: 'deepseek', model: 'deepseek-flash', body: { thinking: { type: 'disabled' } }, name: 'DeepSeek V4.1 Flash', usd: { in: 0.15, cached: 0.003, out: 0.6 } },
  // The same model exactly as people get it: US hosts only. Takes the place of `dsflash` once it is on.
  dsus: { provider: 'deepseek-us', model: 'deepseek/deepseek-v4.1-flash-1214', body: {}, name: 'DeepSeek V4.1 Flash (US host)', usd: { in: 0.1875, cached: 0.00375, out: 0.75 } },
  dspro: { provider: 'deepseek', model: 'deepseek-v4-pro', body: { thinking: { type: 'disabled' } }, name: 'DeepSeek V4 Pro', usd: { in: 0.66, cached: 0.022, out: 1.98 } },
  lite: { provider: 'gemini', model: 'gemini-3.5-flash-lite', body: { reasoning_effort: 'minimal' }, name: 'Gemini (3.5 Flash-Lite)', usd: { in: 0.3, cached: 0.03, out: 2.5 } },
} as const satisfies Record<string, Contestant>
type Contestant = { provider: string; model: string; body: Record<string, unknown>; name: string; usd: { in: number; cached: number; out: number } }
export type ContestantId = keyof typeof CONTESTANTS

// Fast models, raced on the same prompt (scripts/race_models.ts). Kept off the page people judge on.
const at = (host: string, reasoning: object) => ({ reasoning, provider: { only: [host], zdr: true, data_collection: 'deny' } })
const OFF = { enabled: false }
const RACERS: Contestant[] = [
  { provider: 'race', model: 'openai/gpt-oss-120b', body: at('cerebras/fp16', { effort: 'low' }), name: 'GPT-OSS 120B (Cerebras)', usd: { in: 0.35, cached: 0.35, out: 0.75 } },
  { provider: 'race', model: 'google/gemini-3.5-flash-lite', body: at('google-vertex/global', { effort: 'minimal' }), name: 'Gemini 3.5 Flash-Lite', usd: { in: 0.3, cached: 0.03, out: 2.5 } },
  { provider: 'race', model: 'google/gemini-3.8-flash', body: at('google-vertex/global', { effort: 'minimal' }), name: 'Gemini 3.8 Flash', usd: { in: 0.75, cached: 0.08, out: 3.75 } },
  { provider: 'race', model: 'anthropic/claude-haiku-5.5', body: at('amazon-bedrock', OFF), name: 'Claude Haiku 5.5', usd: { in: 0.1, cached: 0.01, out: 0.5 } },
  { provider: 'race', model: 'openai/gpt-6-luna', body: at('azure', OFF), name: 'GPT-6 Luna', usd: { in: 0.1, cached: 0.01, out: 0.5 } },
  CONTESTANTS.dsus,
]

export type RaceResult = { name: string; ms: number; text: string; usd: number; error?: LLMErrorCode }

/** Each fast model's own words for one prompt, and how long it took. One try each: waiting would spoil the time. */
export async function race(message: string, passages: Passage[], history: { role: 'user' | 'assistant'; content: string }[], kind?: Kind): Promise<RaceResult[]> {
  const prompt = buildPrompt(passages, history, message, undefined, { kind })
  return Promise.all(RACERS.map((r) => once(r, prompt)))
}

async function once({ provider, model, body, name, usd }: Contestant, prompt: string): Promise<RaceResult> {
  try {
    const r = await askModel(provider, model, prompt, 20_000, body)
    return { name, ms: r.ms, text: r.text.trim(), usd: ((r.tokensIn - r.tokensCached) * usd.in + r.tokensCached * usd.cached + r.tokensOut * usd.out) / 1e6 }
  } catch (err) {
    const error = errorCode(err)
    log.warn('trial', 'racer failed', { model, code: error }, err)
    return { name, ms: 0, text: '', usd: 0, error }
  }
}

/** One fast model's answer to a whole prompt, or null if there is no such model. Unless named, the one people get. */
export async function askRacer(prompt: string, model: string = CONTESTANTS.dsus.model): Promise<RaceResult | null> {
  const racer = RACERS.find((r) => r.model === model)
  return racer ? once(racer, prompt) : null
}

export type TrialReply = { id: ContestantId; name: string; text: string; ms: number; firstMs?: number; usd: number; error?: LLMErrorCode; checks?: Parameters<NonNullable<Turn['note']>>[0][] }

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
async function askPatiently({ provider, model, body }: Contestant, prompt: string) {
  const deadline = Date.now() + DEADLINE_MS
  for (;;) {
    try {
      return await askModel(provider, model, prompt, Math.min(30_000, deadline - Date.now()), body)
    } catch (err) {
      const wait = retryIn(err)
      if (wait === null || Date.now() + wait + 5_000 > deadline) throw err
      await new Promise((r) => setTimeout(r, wait))
    }
  }
}

/** Every model (or `only` one) answers the same prompt, through the same checks as the real chat, in random order. */
export async function compareReplies(supabase: SupabaseClient, message: string, lang: 'en' | 'hi', passages: Passage[], history: { role: 'user' | 'assistant'; content: string }[] = [], kind?: Kind, only?: ContestantId): Promise<TrialReply[]> {
  const prompt = buildPrompt(passages, history, message, undefined, { kind })
  const moment = momentOf(message)
  const quiet = momentWith(history, message).moment !== 'ordinary'
  const skip: ContestantId = process.env.OPENROUTER_API_KEY ? 'dsflash' : 'dsus'
  const ids = (Object.keys(CONTESTANTS) as ContestantId[]).filter((id) => (only ? id === only : id !== skip))
  const replies = await Promise.all(ids.map(async (id): Promise<TrialReply> => {
    const { model, name, usd } = CONTESTANTS[id]
    try {
      const r = await askPatiently(CONTESTANTS[id], prompt)
      const firstMs = r.ms
      const gate = new ReplyGate(passages, quiet)
      // Some open models print their thinking first.
      const clean = (s: string) => s.replace(/<(think|thought)>[\s\S]*?<\/\1>/gi, '')
      const draft = clean(r.text)
      const checks: TrialReply['checks'] = []
      // As in the real chat: what it says about the books is checked first. Comparing many models side by
      // side shows their own words, which is the point of comparing.
      if (only) {
        const started = Date.now()
        const { free, rest, holding } = kind === 'texts' || namesBooks(message) ? { free: '', rest: draft, holding: true } : release(draft, true, [message, ...history.map((m) => m.content)].join('\n'))
        const write = async (p: string) => clean((await askPatiently(CONTESTANTS[id], p)).text)
        gate.push(free + (holding ? await settle({ supabase, message, history, passages, opts: { kind }, write, note: (step) => checks.push(step) }, free, rest) : rest))
        r.ms += Date.now() - started
      } else gate.push(draft)
      gate.end()
      const text = gate.text.trim()
      return {
        id, name, ms: r.ms,
        text: text && moment === 'harm' ? `${text}\n\n${harmHelpline(lang)}` : text,
        usd: ((r.tokensIn - r.tokensCached) * usd.in + r.tokensCached * usd.cached + r.tokensOut * usd.out) / 1e6,
        ...(only ? { firstMs, checks } : {}),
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
