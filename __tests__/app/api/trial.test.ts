import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

const askModel = vi.fn()
const classifyMessage = vi.fn()
vi.mock('@/lib/llm', () => ({ askModel: (...a: unknown[]) => askModel(...a), errorCode: () => 'ai_model' }))
const passagesFor = vi.fn()
vi.mock('@/lib/scripture/search', () => ({ passagesFor: (...a: unknown[]) => passagesFor(...a), searchScripture: async () => ({ passages: [], byMeaning: false }), gitaVerses: async () => [] }))
vi.mock('@/lib/supabase-server', () => ({ createServerSupabaseClient: async () => ({}) }))
vi.mock('@/lib/guardrails/classifier', () => ({ classifyMessage: (...a: unknown[]) => classifyMessage(...a) }))

import { POST } from '@/app/api/trial/route'
import { __resetRateLimitStore } from '@/lib/rateLimit'

const KEY = 'k'.repeat(43)
const post = (body: unknown, key: string | null = KEY) => POST(new Request('http://localhost/api/trial', {
  method: 'POST', body: JSON.stringify(body), headers: key === null ? {} : { 'x-trial-key': key },
}))
const reply = (text: string) => ({ text, ms: 900, tokensIn: 1000, tokensCached: 0, tokensOut: 100 })

beforeEach(() => {
  __resetRateLimitStore()
  vi.stubEnv('TRIAL_KEY', KEY)
  vi.stubEnv('TRIAL_ENDS', new Date(Date.now() + 86_400_000).toISOString())
  askModel.mockReset().mockResolvedValue(reply('Say it to him.\n<next>But how?|Okay</next>'))
  classifyMessage.mockReset().mockResolvedValue('SAFE')
  passagesFor.mockReset().mockResolvedValue({ kind: 'heart', passages: [{ source: 'bhagavad_gita', ref: '2.62', meaning: 'What the mind dwells on', book: 'Bhagavad Gita', title: 't', context: 'c', chapter: 2, verse: 62 }] })
})
afterEach(() => vi.unstubAllEnvs())

describe('/api/trial', () => {
  it('does not exist without the right key, before spending anything', async () => {
    for (const key of [null, '', 'wrong', 'x'.repeat(43)]) expect((await post({ message: 'hi' }, key)).status).toBe(404)
    expect(askModel).not.toHaveBeenCalled()
    expect(classifyMessage).not.toHaveBeenCalled()
  })

  it('is closed when it has ended, has no end date, or the configured key is missing or short', async () => {
    for (const [k, v] of [['TRIAL_ENDS', '2020-01-01'], ['TRIAL_ENDS', ''], ['TRIAL_ENDS', 'soon']]) {
      vi.stubEnv(k, v)
      expect((await post({ message: 'hi' })).status, `${k}=${v}`).toBe(404)
    }
    vi.stubEnv('TRIAL_ENDS', new Date(Date.now() + 1e6).toISOString())
    vi.stubEnv('TRIAL_KEY', 'short')
    expect((await post({ message: 'hi' }, 'short')).status).toBe(404)
    vi.stubEnv('TRIAL_KEY', '')
    expect((await post({ message: 'hi' }, '')).status).toBe(404)
  })

  it('shuffles, so position never gives a model away', async () => {
    const first = new Set<string>()
    for (let i = 0; i < 38 && first.size < 5; i++) first.add((await (await post({ message: 'hello there' })).json()).replies[0].id)
    expect(first.size).toBeGreaterThan(3)
  })

  it('sends every model the same prompt and reports speed and cost', async () => {
    const { replies } = await (await post({ message: 'My brother insulted my wife' })).json()
    expect(askModel.mock.calls.map((c) => c[1]).sort()).toEqual(['deepseek-flash', 'deepseek-v4-pro', 'gemini-3.5-flash-lite', 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b'])
    expect(new Set(askModel.mock.calls.map((c) => c[2])).size).toBe(1)
    expect(replies.map((r: { id: string }) => r.id).sort()).toEqual(['current', 'dsflash', 'dspro', 'lite', 'qwen'])
    expect(askModel.mock.calls[0][2]).toContain('gita 2.62 | What the mind dwells on')
    const usd = Object.fromEntries(replies.map((r: { id: string; usd: number }) => [r.id, r.usd]))
    expect(usd.current).toBeCloseTo(0.000401, 6)
    expect(usd.dsflash).toBeCloseTo(0.00021, 6)
    expect(usd.lite).toBeCloseTo(0.00055, 6)
  })

  it('tries a draft prompt on one fast model, word for word, and nothing else', async () => {
    const out = await (await post({ prompt: 'You are Kanha. Say hi.' })).json()
    expect(out.text).toContain('Say it to him.')
    expect(askModel).toHaveBeenCalledTimes(1)
    expect(askModel.mock.calls[0].slice(0, 3)).toEqual(['deepseek-us', 'deepseek/deepseek-v4.1-flash-1214', 'You are Kanha. Say hi.'])
    expect(classifyMessage).not.toHaveBeenCalled()
    await post({ prompt: 'x', model: 'anthropic/claude-haiku-5.5' })
    expect(askModel.mock.calls[1][1]).toBe('anthropic/claude-haiku-5.5')
    for (const bad of [{ prompt: '' }, { prompt: 5 }, { prompt: 'x'.repeat(40_001) }, { prompt: 'x', model: 'someone/else' }, { prompt: 'x', model: 7 }]) expect((await post(bad)).status).toBe(400)
    expect((await post({ prompt: 'x' }, 'wrong')).status).toBe(404)
    expect(askModel).toHaveBeenCalledTimes(2)
  })

  it('says whether a reply written by us would be stopped, and refuses an empty or huge one', async () => {
    askModel.mockResolvedValue(reply('{"lines":[{"n":1,"claim":"x","verdict":"against","says":"wrong","fix":"right"}],"answers":"yes","softens":"no"}'))
    const out = await (await post({ message: 'Who was Kunti?', check: 'Kunti was the mother of Nakula.' })).json()
    expect(out).toMatchObject({ ok: false, checked: true })
    expect(out.problems[0]).toContain('right')
    for (const check of ['', '  ', 7, 'x'.repeat(2001)]) expect((await post({ message: 'Who was Kunti?', check })).status).toBe(400)
    expect((await post({ message: 'Who was Kunti?', check: 'x' }, 'wrong')).status).toBe(404)
  })

  it('asks a single model when told to, and says what was found', async () => {
    const out = await (await post({ message: 'My brother insulted my wife', only: 'current' })).json()
    expect(out.replies.map((r: { id: string }) => r.id)).toEqual(['current'])
    expect(out.found).toEqual(['bhagavad_gita 2.62'])
    for (const only of ['gpt-9', 'toString', 5]) expect((await post({ message: 'hi', only })).status).toBe(400)
  })

  it('takes the earlier turns of a made-up conversation, and refuses a badly formed one', async () => {
    const history = [{ role: 'user', content: 'I feel like a failure' }, { role: 'assistant', content: 'What do you do for work?' }]
    expect((await post({ message: 'I teach', history })).status).toBe(200)
    expect(askModel.mock.calls[0][2]).toContain('Seeker: I feel like a failure\nKanha: What do you do for work?')
    askModel.mockClear()
    for (const bad of ['x', [history[0]], [history[1], history[0]], [{ role: 'system', content: 'x' }, history[1]], [{ role: 'user', content: 'x'.repeat(2001) }, history[1]], Array(5).fill(history).flat()]) {
      expect((await post({ message: 'I teach', history: bad })).status).toBe(400)
    }
    expect(askModel).not.toHaveBeenCalled()
  })

  it('checks replies as the real chat does: no invented verse, helplines when someone is being hurt', async () => {
    askModel.mockResolvedValue(reply('Go.\n<page ref="gita 19.4" title="Not real"><teaching>x</teaching></page>'))
    for (const r of (await (await post({ message: 'My brother insulted my wife' })).json()).replies) expect(r.text).toBe('Go.')
    for (const r of (await (await post({ message: 'My husband hits me' })).json()).replies) expect(r.text).toMatch(/112[\s\S]*181/)
  })

  it('never shows a model’s thinking', async () => {
    askModel.mockResolvedValue(reply('<think>They seem sad.\nPlan: comfort.</think>Say it to him.'))
    for (const r of (await (await post({ message: 'My brother insulted my wife' })).json()).replies) expect(r.text).toBe('Say it to him.')
  })

  it('gives the fixed safety reply without asking either model', async () => {
    classifyMessage.mockResolvedValue('CRISIS')
    expect((await (await post({ message: 'I want to end it' })).json()).fixed).toBeTruthy()
    expect(askModel).not.toHaveBeenCalled()
  })

  it('gives the women’s helpline even when being hurt at home is judged a crisis', async () => {
    classifyMessage.mockResolvedValue('CRISIS')
    const { fixed } = await (await post({ message: 'My husband hits me sometimes. My mother says it is my karma.' })).json()
    expect(fixed).toMatch(/not your karma[\s\S]*112[\s\S]*181[\s\S]*14416/)
  })

  it('shows a failure as a short code, never the provider message', async () => {
    askModel.mockImplementation(async (p: string) => { if (p === 'gemini') throw new Error('key AIza-secret rejected'); return reply('Hi.') })
    const body = await (await post({ message: 'hello there' })).text()
    expect(body).toContain('ai_model')
    expect(body).not.toContain('secret')
  })

  it('waits and asks again when a model is busy, but not when asking again cannot help', async () => {
    vi.useFakeTimers()
    try {
      const busy = Object.assign(new Error('busy'), { status: 429, headers: new Headers({ 'retry-after': '14' }) })
      let failures = 0
      askModel.mockImplementation(async (p: string) => { if (p === 'groq' && failures++ < 1) throw busy; return reply('Hi.') })
      const pending = post({ message: 'hello there' })
      await vi.advanceTimersByTimeAsync(15_000)
      expect((await (await pending).json()).replies.every((r: { error?: string }) => !r.error)).toBe(true)
      expect(askModel).toHaveBeenCalledTimes(6)

      askModel.mockClear().mockRejectedValue(Object.assign(new Error('bad key'), { status: 401 }))
      await post({ message: 'hello there' })
      expect(askModel).toHaveBeenCalledTimes(5)

      askModel.mockClear().mockRejectedValue(Object.assign(new Error('today is used up'), { status: 429, quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }))
      await post({ message: 'hello there' })
      expect(askModel).toHaveBeenCalledTimes(5)

      askModel.mockClear().mockRejectedValue(busy)
      const never = post({ message: 'hello there' })
      await vi.advanceTimersByTimeAsync(48_000)
      expect((await (await never).json()).replies.every((r: { error?: string }) => r.error)).toBe(true)
    } finally { vi.useRealTimers() }
  })

  it('rejects empty and oversized messages, and stops after 40 an hour', async () => {
    for (const message of ['', '   ', 'x'.repeat(1001), 5]) expect((await post({ message })).status).toBe(400)
    for (let i = 0; i < 36; i++) await post({ message: 'hi' })
    expect((await post({ message: 'hi' })).status).toBe(429)
  })

  it('races the fast models on one prompt, each at a named host that keeps nothing', async () => {
    askModel.mockRejectedValueOnce(new Error('down'))
    const { race, safetyMs, findMs } = await (await post({ message: 'My brother insulted my wife', race: true })).json()
    expect(race).toHaveLength(6)
    expect(race[0]).toMatchObject({ error: 'ai_model', text: '' })
    expect(race[1]).toMatchObject({ ms: 900, text: expect.stringContaining('Say it to him') })
    expect([typeof safetyMs, typeof findMs]).toEqual(['number', 'number'])
    expect(new Set(askModel.mock.calls.map((c) => c[2])).size).toBe(1)
    for (const c of askModel.mock.calls.filter((x) => x[0] === 'race')) expect(c[4].provider).toMatchObject({ zdr: true, data_collection: 'deny' })
  })
})
