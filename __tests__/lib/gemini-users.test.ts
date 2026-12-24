// @vitest-environment node
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The real client libraries against a stand-in for the internet: every address asked is recorded.
let asked: string[]
let sent: { url: string; body: unknown }[]
const supabaseClient = { rpc: () => ({ abortSignal: async () => ({ data: [], error: null }) }) } as never

beforeEach(() => {
  vi.resetModules()
  asked = []
  sent = []
  for (const k of ['GEMINI_API_KEY', 'GROQ_API_KEY', 'GOOGLE_TTS_API_KEY']) vi.stubEnv(k, 'x')
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => {
    const address = String(url instanceof Request ? url.url : url)
    asked.push(address)
    if (typeof init?.body === 'string') sent.push({ url: address, body: JSON.parse(init.body) })
    return new Response('{"error":{"message":"rate limit"}}', { status: 429, headers: { 'content-type': 'application/json', 'retry-after-ms': '1' } })
  }))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

const toGoogle = () => asked.filter((u) => u.includes('googleapis.com'))

async function everythingAPersonCanTrigger() {
  const llm = await import('@/lib/llm')
  const { transcribeAudio } = await import('@/lib/transcribe')
  const { passagesFor } = await import('@/lib/scripture/search')
  const { modelsFor } = await import('@/lib/router')
  const stream = async () => { for await (const chunk of llm.generateTextStream('my secret', { models: modelsFor({ lang: 'hi', kind: 'heart' }) })) void chunk }
  await Promise.allSettled([
    llm.generateText('my secret'), stream(), llm.classify('my secret'),
    transcribeAudio(new Blob(['my voice'])), passagesFor(supabaseClient, 'मेरा राज़', []),
  ])
}

describe('Gemini paused for people’s own words', () => {
  it.each([
    ['nothing set', {}],
    ['Gemini named as the backup', { LLM_FALLBACK: 'gemini' }],
    ['Gemini named as the main and safety-check model', { LLM_PROVIDER: 'gemini', LLM_CLASSIFY_PROVIDER: 'gemini' }],
    ['a value that isn’t exactly "on"', { GEMINI_USER_DATA: 'false', LLM_FALLBACK: 'gemini' }],
  ])('sends nothing to Google even when Groq refuses: %s', async (_, env) => {
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
    await everythingAPersonCanTrigger()
    expect(asked.some((u) => u.includes('api.groq.com'))).toBe(true)
    expect(toGoogle()).toEqual([])
  })

  it('uses Gemini again once it is switched on', async () => {
    vi.stubEnv('GEMINI_USER_DATA', 'on')
    vi.stubEnv('LLM_FALLBACK', 'gemini')
    await everythingAPersonCanTrigger()
    expect(toGoogle().length).toBeGreaterThan(2)
  })
})

describe('DeepSeek writes replies only from US hosts that keep nothing', () => {
  it('is not used at all until its key is set', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'x')
    await everythingAPersonCanTrigger()
    expect(asked.filter((u) => /openrouter|deepseek/.test(u))).toEqual([])
  })

  it('never reaches DeepSeek’s own service, and always carries the host and no-storage limits', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'x')
    vi.stubEnv('OPENROUTER_API_KEY', 'x')
    await everythingAPersonCanTrigger()
    expect(asked.filter((u) => u.includes('api.deepseek.com'))).toEqual([])
    const [{ checkers, umpires }, { askModel }] = await Promise.all([import('@/lib/router'), import('@/lib/llm')])
    const before = sent.length
    for (const { provider, model, body } of [...checkers().flat(), ...umpires()]) await askModel(provider, model, 'x', 5_000, body).catch(() => {})
    const checks = sent.splice(before)
    expect(checks.length).toBeGreaterThan(4)
    for (const { url, body } of checks.filter((r) => !r.url.includes('api.groq.com'))) {
      expect(url).toContain('openrouter.ai')
      const { provider } = body as { provider: { only: string[] } }
      expect(provider).toMatchObject({ zdr: true, data_collection: 'deny' })
      for (const host of provider.only) expect(['fireworks/us', 'baseten/us', 'together/us', 'baseten/fp4/us', 'cerebras/fp16']).toContain(host)
    }
    const calls = sent.filter((r) => r.url.includes('openrouter.ai'))
    expect(calls.length).toBeGreaterThan(0)
    const hosts = ['fireworks/us', 'baseten/us', 'together/us']
    for (const { body } of calls) {
      expect(body).toMatchObject({ reasoning: { enabled: false }, provider: { only: hosts, zdr: true, data_collection: 'deny' } })
    }
    // The notice people read has to name everyone who receives their words.
    const notice = readFileSync('app/privacy/page.tsx', 'utf8')
    for (const name of ['Groq', 'OpenRouter', 'Fireworks', 'Baseten', 'Together', 'Cerebras']) expect(notice).toContain(name)
  })
})
