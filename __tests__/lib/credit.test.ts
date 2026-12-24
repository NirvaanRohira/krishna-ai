import { beforeEach, describe, expect, it, vi } from 'vitest'

type Reply = Record<string, unknown> | number
let key: Reply, credits: Reply
const sent: { url: string; body: Record<string, string> }[] = []
const load = async () => { vi.resetModules(); return import('@/lib/credit') }

beforeEach(() => {
  vi.unstubAllEnvs()
  vi.stubEnv('OPENROUTER_API_KEY', 'secret-key')
  vi.stubEnv('ALERT_WEBHOOK_URL', 'https://hooks.example/abc')
  key = { limit_remaining: 8 }; credits = 403
  sent.length = 0
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.startsWith('https://openrouter.ai/')) { sent.push({ url, body: JSON.parse(String(init?.body)) }); return new Response('ok') }
    const r = url.endsWith('/key') ? key : credits
    return typeof r === 'number' ? new Response('', { status: r }) : Response.json({ data: r })
  }))
})

describe('creditLeft', () => {
  it.each([
    ['the key limit alone', { limit_remaining: 3.456 }, 403, 3.46],
    ['the balance, when it ends first', { limit_remaining: 8 }, { total_credits: 10, total_usage: 9 }, 1],
    ['the balance, when the key has no limit', { limit_remaining: null }, { total_credits: 10, total_usage: 4 }, 6],
    ['nothing, when neither can be read', 500, 403, null],
  ])('gives %s', async (_, k, c, left) => {
    key = k as Reply; credits = c as Reply
    expect(await (await load()).creditLeft()).toBe(left)
  })
})

describe('watchCredit', () => {
  it('warns once when little is left, and never sends the key', async () => {
    key = { limit_remaining: 0.9 }
    const { watchCredit } = await load()
    expect(await watchCredit({ now: true })).toEqual({ left: 0.9, warned: true })
    expect((await watchCredit({ now: true })).warned).toBe(false)
    expect(sent).toHaveLength(1)
    expect(sent[0].body.text).toContain('$0.90')
    expect(JSON.stringify(sent)).not.toContain('secret-key')
  })
  it('stays quiet with enough left, and when the balance can’t be read', async () => {
    const { watchCredit } = await load()
    await watchCredit({ now: true })
    key = 500
    expect(await watchCredit({ now: true })).toEqual({ left: null, warned: false })
    expect(sent).toHaveLength(0)
  })
  it('asks at most every half hour from chats', async () => {
    const { watchCredit } = await load()
    await watchCredit(); await watchCredit()
    expect(fetch).toHaveBeenCalledTimes(2) // /key and /credits, once each
  })
  it('sends Google Chat only the field it knows', async () => {
    vi.stubEnv('ALERT_WEBHOOK_URL', 'https://chat.googleapis.com/v1/spaces/x')
    key = { limit_remaining: 0 }
    await (await load()).watchCredit({ now: true })
    expect(Object.keys(sent[0].body)).toEqual(['text'])
  })
})

describe('noteRefusal', () => {
  it.each([[402, 'Insufficient credits', 1], [403, 'Key limit exceeded', 1], [403, 'Flagged by moderation', 0], [429, 'Rate limit', 0], [500, 'limit', 0]])('%s %s: %s warning', async (status, text, n) => {
    const res = new Response(text, { status })
    await (await load()).noteRefusal(res)
    expect(sent).toHaveLength(n)
    expect(await res.text()).toBe(text) // the caller can still read it
  })
})
