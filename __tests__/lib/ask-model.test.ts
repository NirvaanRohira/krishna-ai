// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { askModel } from '@/lib/llm'

// The real OpenAI client against a stand-in for Google's server.
const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })))

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('askModel', () => {
  it('says which Google quota ran out, which the client library drops', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'x')
    answer(429, [{ error: { code: 429, details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }])
    await expect(askModel('gemini', 'some-model', 'hi')).rejects.toMatchObject({ status: 429, quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' })
  })

  it('sends the thinking level asked for and counts thinking as output', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'x')
    answer(200, { choices: [{ message: { content: 'Hello.' } }], usage: { prompt_tokens: 10, completion_tokens: 2, total_tokens: 30 } })
    expect(await askModel('gemini', 'some-model', 'hi', 5_000, { reasoning_effort: 'minimal' })).toMatchObject({ text: 'Hello.', tokensIn: 10, tokensOut: 20 })
    const [, init] = vi.mocked(fetch).mock.calls[0]
    expect(JSON.parse(String(init?.body))).toMatchObject({ reasoning_effort: 'minimal' })
  })
})
