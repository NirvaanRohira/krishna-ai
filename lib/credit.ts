import { alertOwner } from '@/lib/alert'
import { log } from '@/lib/log'

// OpenRouter writes the replies and checks what they say about the books. When its credit runs out most
// questions about the books get "I am not certain", and once nobody knew for an hour. So: a warning while
// some is left, and another the moment it refuses.

const API = 'https://openrouter.ai/api/v1'
const LOOK_EVERY_MS = 30 * 60_000
const REPEAT_MS = 6 * 3_600_000 // the same warning again, from one server
const WHERE = 'Top up: https://openrouter.ai/settings/credits . The key\'s own limit: https://openrouter.ai/settings/keys'

let lookedAt = 0
const warnedAt = new Map<'low' | 'out', number>()

async function warn(kind: 'low' | 'out', text: string): Promise<boolean> {
  if (Date.now() - (warnedAt.get(kind) ?? -Infinity) < REPEAT_MS) return false
  warnedAt.set(kind, Date.now())
  const sent = await alertOwner(text)
  log.error('credit', kind === 'out' ? 'openrouter refused: no credit' : 'openrouter credit is low', { sent })
  return sent
}

async function ask(path: string): Promise<Record<string, unknown> | null> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` }, signal: AbortSignal.timeout(8000) }).catch(() => null)
  if (!res?.ok) return null
  const body = (await res.json().catch(() => null)) as { data?: Record<string, unknown> } | null
  return body?.data ?? null
}
const usd = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/**
 * Dollars left before OpenRouter stops: the key's own limit or the account's balance, whichever ends first.
 * Null when neither can be read (some keys may not see the balance, and a key may have no limit).
 */
export async function creditLeft(): Promise<number | null> {
  if (!process.env.OPENROUTER_API_KEY) return null
  const [key, account] = await Promise.all([ask('/key'), ask('/credits')])
  const bought = usd(account?.total_credits), used = usd(account?.total_usage)
  const left = [usd(key?.limit_remaining), bought !== null && used !== null ? bought - used : null].filter((x) => x !== null)
  return left.length ? Math.round(Math.min(...left) * 100) / 100 : null
}

/** Looks at the balance and warns when it is low. From a chat it looks at most every half hour. */
export async function watchCredit({ now = false } = {}): Promise<{ left: number | null; warned: boolean }> {
  if (!process.env.OPENROUTER_API_KEY || (!now && Date.now() - lookedAt < LOOK_EVERY_MS)) return { left: null, warned: false }
  lookedAt = Date.now()
  const left = await creditLeft()
  const line = Number(process.env.OPENROUTER_LOW_USD) || 2
  if (left === null || left >= line) return { left, warned: false }
  return { left, warned: await warn('low', `⚠️ Kanha: about $${Math.max(0, left).toFixed(2)} of OpenRouter credit is left. When it runs out, most questions about the books go unanswered. ${WHERE}`) }
}

/** A refused request: warns at once if it was for want of credit. Reads a copy, so the caller still has the answer. */
export async function noteRefusal(res: Response): Promise<void> {
  if (res.status !== 402 && res.status !== 403) return
  if (res.status === 403 && !/limit|budget/i.test(await res.clone().text().catch(() => ''))) return
  await warn('out', `🛑 Kanha: OpenRouter is refusing requests because the credit or the key's limit is used up. Replies are flatter now, and most questions about the books go unanswered. ${WHERE}`)
}
