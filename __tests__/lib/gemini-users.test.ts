// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The real client libraries against a stand-in for the internet: every address asked is recorded.
let asked: string[]
const sparseRow = { id: 1, text_source: 'bhagavad_gita', book_chapter: 2, verse: 47, text: 'x', theme_tags: [], rank: 1 }
const supabaseClient = { rpc: vi.fn(async () => ({ data: [sparseRow], error: null })) } as never

beforeEach(() => {
  vi.resetModules()
  asked = []
  for (const k of ['GEMINI_API_KEY', 'GROQ_API_KEY', 'GOOGLE_TTS_API_KEY']) vi.stubEnv(k, 'x')
  vi.stubGlobal('fetch', vi.fn(async (url: unknown) => {
    asked.push(String(url instanceof Request ? url.url : url))
    return new Response('{"error":{"message":"rate limit"}}', { status: 429, headers: { 'content-type': 'application/json', 'retry-after-ms': '1' } })
  }))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

const toGoogle = () => asked.filter((u) => u.includes('googleapis.com'))

async function everythingAPersonCanTrigger() {
  const llm = await import('@/lib/llm')
  const { embedText } = await import('@/lib/gemini')
  const { transcribeAudio } = await import('@/lib/transcribe')
  const { parallelRetrieve } = await import('@/lib/retrieval/parallelRetrieval')
  const stream = async () => { for await (const chunk of llm.generateTextStream('my secret')) void chunk }
  await Promise.allSettled([
    llm.generateText('my secret'), stream(), llm.classify('my secret'),
    embedText('my secret'), transcribeAudio(new Blob(['my voice'])), parallelRetrieve('my secret', { supabaseClient }),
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
    expect(toGoogle().length).toBeGreaterThan(3)
  })

  it('still searches scripture by words, in our own database', async () => {
    const { parallelRetrieve } = await import('@/lib/retrieval/parallelRetrieval')
    expect(await parallelRetrieve('karma yoga', { supabaseClient })).toHaveLength(1)
  })
})
