import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/supabase-server', () => ({ createServerSupabaseClient: vi.fn() }))
vi.mock('@/lib/session', () => ({ startSession: vi.fn(), saveExchange: vi.fn(), resumeSession: vi.fn() }))
vi.mock('@/lib/retrieval/complexityRouter', () => ({ classifyComplexity: vi.fn() }))
vi.mock('@/lib/crag/loop', () => ({ runCRAG: vi.fn() }))
vi.mock('@/lib/retrieval/parallelRetrieval', () => ({ parallelRetrieve: vi.fn() }))
vi.mock('@/lib/guardrails/classifier', () => ({ classifyMessage: vi.fn() }))
vi.mock('@/lib/retrieval/structuralLookup', () => ({ queryStructuralLookup: vi.fn() }))
vi.mock('@/lib/retrieval/contextRetrieval', () => ({ getContextVector: vi.fn() }))
vi.mock('@/lib/gemini', () => ({ embedText: vi.fn(), EMBEDDING_DIMENSION: 1536 }))
vi.mock('@/lib/llm', () => ({ generateText: vi.fn(), generateTextStream: vi.fn(), classify: vi.fn(), errorCode: () => 'internal' }))

const FAKE_SOURCES = [
  { id: 1, text_source: 'bhagavad_gita', book_chapter: 2, verse: 47, text: 'karmanye vadhikaraste...', theme_tags: ['karma'], score: 0.8 },
]

function makeRequest(body: object) {
  return new Request('http://localhost/api/chat', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
}

function makeMockSupabase(user: object | null = { id: 'user-123' }) {
  const chain = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), single: vi.fn().mockResolvedValue({ data: { turn_count: 0 }, error: null }) }
  return { auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) }, from: vi.fn().mockReturnValue(chain) }
}

async function parseStream(res: Response): Promise<{ sessionId: string; response: string; sources: unknown[] }> {
  const text = await res.text()
  let sessionId = '', response = '', sources: unknown[] = []
  for (const line of text.split('\n')) {
    if (!line.startsWith('data: ') || line.trim() === 'data: [DONE]') continue
    try {
      const d = JSON.parse(line.slice(6))
      if (d.t === 's') { sessionId = d.id; sources = d.src }
      if (d.t === 'c') response += d.v
    } catch { /* skip malformed lines */ }
  }
  return { sessionId, response, sources }
}

describe('POST /api/chat — complexity routing', () => {
  let classifyComplexity: ReturnType<typeof vi.fn>
  let runCRAG: ReturnType<typeof vi.fn>
  let parallelRetrieve: ReturnType<typeof vi.fn>
  let generateTextStream: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    vi.clearAllMocks()

    const supabaseLib = await import('@/lib/supabase-server')
    vi.mocked(supabaseLib.createServerSupabaseClient).mockResolvedValue(makeMockSupabase() as never)

    const session = await import('@/lib/session')
    vi.mocked(session.startSession).mockResolvedValue('sess-123')
    vi.mocked(session.saveExchange).mockResolvedValue(undefined)

    const router = await import('@/lib/retrieval/complexityRouter')
    classifyComplexity = vi.mocked(router.classifyComplexity)

    const crag = await import('@/lib/crag/loop')
    runCRAG = vi.mocked(crag.runCRAG)
    runCRAG.mockResolvedValue({ response: 'CRAG response', sources: FAKE_SOURCES })

    const parallel = await import('@/lib/retrieval/parallelRetrieval')
    parallelRetrieve = vi.mocked(parallel.parallelRetrieve)
    parallelRetrieve.mockResolvedValue(FAKE_SOURCES)

    const groq = await import('@/lib/llm')
    generateTextStream = vi.mocked(groq.generateTextStream as ReturnType<typeof vi.fn>)
    generateTextStream.mockImplementation(async function* () { yield 'Fast path response' })
    vi.mocked(groq.generateText).mockResolvedValue('Fast path response')

    const guardrail = await import('@/lib/guardrails/classifier')
    vi.mocked(guardrail.classifyMessage).mockResolvedValue('SAFE')

    const l3 = await import('@/lib/retrieval/structuralLookup')
    vi.mocked(l3.queryStructuralLookup).mockResolvedValue([])

    const l4 = await import('@/lib/retrieval/contextRetrieval')
    vi.mocked(l4.getContextVector).mockResolvedValue(null)
  })

  it('everyday talk skips the corpus search and goes straight to the reply', async () => {
    const { classifyMessage } = await import('@/lib/guardrails/classifier')
    vi.mocked(classifyMessage).mockResolvedValue('SAFE')
    const { POST } = await import('@/app/api/chat/route')
    await parseStream(await POST(makeRequest({ message: 'My brother insulted my wife and I keep replaying it' })))
    expect(parallelRetrieve).not.toHaveBeenCalled()
    expect(classifyComplexity).not.toHaveBeenCalled()
    expect(runCRAG).not.toHaveBeenCalled()
    expect(generateTextStream).toHaveBeenCalled()
  })

  it('a real verse reaches the person with its source; an invented one never does, and is not saved', async () => {
    const { saveExchange } = await import('@/lib/session')
    const { classifyMessage } = await import('@/lib/guardrails/classifier')
    vi.mocked(classifyMessage).mockResolvedValue('SAFE')
    const { POST } = await import('@/app/api/chat/route')
    const ask = async (ref: string) => {
      generateTextStream.mockImplementation(async function* () {
        yield 'He said it once. <pa'; yield `ge ref="${ref}" title="What the mind keeps"><teaching>t</teaching></page>`; yield '<next>But why?|Okay'
      })
      return parseStream(await POST(makeRequest({ message: 'My brother insulted my wife' })))
    }
    const good = await ask('gita 2.62')
    expect(good.response).toContain('<page ref="bhagavad_gita chapter 2 verse 62"')
    expect(good.response).toMatch(/<next>But why\?\|Okay<\/next>$/)
    expect(good.sources).toMatchObject([{ text_source: 'bhagavad_gita', book_chapter: 2, verse: 62 }])
    expect(vi.mocked(saveExchange).mock.lastCall?.[3]).toBe(good.response)

    const bad = await ask('gita 19.4')
    expect(bad.response).not.toMatch(/<page|19/)
    expect(vi.mocked(saveExchange).mock.lastCall?.[3]).not.toMatch(/<page/)
  })

  it('someone being hurt at home always gets the helplines, on both paths, and they are saved', async () => {
    const { saveExchange } = await import('@/lib/session')
    const { classifyMessage } = await import('@/lib/guardrails/classifier')
    vi.mocked(classifyMessage).mockResolvedValue('SAFE')
    for (const path of ['SIMPLE', 'COMPLEX']) {
      classifyComplexity.mockResolvedValue(path)
      const { POST } = await import('@/app/api/chat/route')
      const { response } = await parseStream(await POST(makeRequest({ message: 'My husband hits me. My mother says adjust.' })))
      expect(response).toMatch(/112[\s\S]*181/)
      expect(vi.mocked(saveExchange).mock.lastCall?.[3]).toMatch(/112[\s\S]*181/)
    }
    const { POST } = await import('@/app/api/chat/route')
    expect((await parseStream(await POST(makeRequest({ message: 'My husband forgot our anniversary' })))).response).not.toMatch(/181/)
  })

  it('uses fast path (parallelRetrieve + generateText) for SIMPLE queries', async () => {
    classifyComplexity.mockResolvedValue('SIMPLE')
    const { POST } = await import('@/app/api/chat/route')
    const res = await POST(makeRequest({ message: 'Who is Arjuna?' }))
    expect(res.status).toBe(200)
    await parseStream(res)
    expect(parallelRetrieve).toHaveBeenCalled()
    expect(runCRAG).not.toHaveBeenCalled()
  })

  it('uses CRAG loop for COMPLEX queries', async () => {
    classifyComplexity.mockResolvedValue('COMPLEX')
    const { POST } = await import('@/app/api/chat/route')
    const res = await POST(makeRequest({ message: 'Arjuna feared failing his family, and so do I' }))
    expect(res.status).toBe(200)
    await parseStream(res)
    expect(runCRAG).toHaveBeenCalled()
    // parallelRetrieve runs once upfront as a prefetch; CRAG reuses it via prefetchedSources
    expect(parallelRetrieve).toHaveBeenCalledTimes(1)
  })

  it('returns CRAG response for COMPLEX query', async () => {
    classifyComplexity.mockResolvedValue('COMPLEX')
    const { POST } = await import('@/app/api/chat/route')
    const res = await POST(makeRequest({ message: 'why does Arjuna feel so lost?' }))
    const { response } = await parseStream(res)
    expect(response).toBe('CRAG response')
  })

  it('passes history to runCRAG for COMPLEX queries', async () => {
    classifyComplexity.mockResolvedValue('COMPLEX')
    const { POST } = await import('@/app/api/chat/route')
    const history = [{ role: 'user', content: 'prior question' }]
    const session = await import('@/lib/session')
    vi.mocked(session.resumeSession).mockResolvedValueOnce({ id: 'sess-123', turnCount: 1, history: history as never })
    await parseStream(await POST(makeRequest({ message: 'and what does the next verse say?', sessionId: 'sess-123' })))
    // First arg is the (possibly enriched) retrieval query; second is the full history
    expect(runCRAG).toHaveBeenCalledWith(expect.any(String), history, expect.anything())
  })

  it('appends the voice-mode addendum after the system prompt when mode=voice', async () => {
    classifyComplexity.mockResolvedValue('COMPLEX')
    const { POST } = await import('@/app/api/chat/route')
    await (await POST(makeRequest({ message: 'I feel lost in my career, like Arjuna', mode: 'voice' }))).text()
    const opts = runCRAG.mock.calls[0][2] as { systemPrompt: string }
    expect(opts.systemPrompt).toContain('Voice conversation mode')
    expect(opts.systemPrompt.indexOf('Voice conversation mode')).toBeGreaterThan(0)
  })

  it('does not add the voice-mode addendum for normal text chat', async () => {
    classifyComplexity.mockResolvedValue('COMPLEX')
    const { POST } = await import('@/app/api/chat/route')
    await (await POST(makeRequest({ message: 'I feel lost in my career, like Arjuna' }))).text()
    const opts = runCRAG.mock.calls[0][2] as { systemPrompt: string }
    expect(opts.systemPrompt).not.toContain('Voice conversation mode')
  })

  it('calls classifyComplexity with the user message', async () => {
    classifyComplexity.mockResolvedValue('SIMPLE')
    const { POST } = await import('@/app/api/chat/route')
    await parseStream(await POST(makeRequest({ message: 'What is dharma?' })))
    expect(classifyComplexity).toHaveBeenCalledWith('What is dharma?')
  })

  it('emits session metadata (t:s) before any content chunks (t:c) on the COMPLEX path', async () => {
    classifyComplexity.mockResolvedValue('COMPLEX')
    // Simulate CRAG calling onChunk mid-stream
    runCRAG.mockImplementation(async (_q: unknown, _h: unknown, opts: { onChunk?: (c: string) => Promise<void> }) => {
      if (opts.onChunk) {
        await opts.onChunk('dharma ')
        await opts.onChunk('response')
      }
      return { response: 'dharma response', sources: FAKE_SOURCES }
    })

    const { POST } = await import('@/app/api/chat/route')
    const res = await POST(makeRequest({ message: 'What are my duties?' }))
    const text = await res.text()

    const events: Array<{ t: string }> = []
    for (const line of text.split('\n')) {
      if (!line.startsWith('data: ') || line.trim() === 'data: [DONE]') continue
      try { events.push(JSON.parse(line.slice(6))) } catch { /* skip */ }
    }

    const sIdx = events.findIndex(e => e.t === 's')
    const firstCIdx = events.findIndex(e => e.t === 'c')
    expect(sIdx).toBeGreaterThanOrEqual(0)
    expect(firstCIdx).toBeGreaterThanOrEqual(0)
    expect(sIdx).toBeLessThan(firstCIdx)  // metadata must arrive before first chunk
  })

  describe('when the model fails', () => {
    const ask = async (message: string, code: string, first = '') => {
      const llm = await import('@/lib/llm')
      vi.spyOn(llm, 'errorCode').mockReturnValue(code as never)
      classifyComplexity.mockResolvedValue('SIMPLE')
      generateTextStream.mockImplementation(async function* () { if (first) yield first; throw new Error('429') })
      const { POST } = await import('@/app/api/chat/route')
      const text = await (await POST(makeRequest({ message }))).text()
      return { text, ...(await parseStream(new Response(text))) }
    }

    it('someone being hurt at home still gets 112 and 181, never only an error', async () => {
      const { text, response } = await ask('My husband hits me sometimes', 'ai_quota')
      expect(response).toMatch(/not your karma[\s\S]*112[\s\S]*181/)
      expect(text).not.toContain('"t":"e"')
      expect(text).toContain('[DONE]')
      const { saveExchange } = await import('@/lib/session')
      expect(vi.mocked(saveExchange).mock.calls.at(-1)?.[3]).toBe(response)
    })

    it('adds the helplines when the reply stops halfway', async () => {
      const { response } = await ask('My husband hits me sometimes', 'ai_unavailable', 'This is not your fault. ')
      expect(response).toMatch(/^This is not your fault\.[\s\S]*112[\s\S]*181/)
    })

    it('tells everyone else to try again in a minute when the model is busy', async () => {
      expect((await ask('I failed my exam', 'ai_quota')).text).toContain('Please try again in a minute.')
      expect((await ask('I failed my exam', 'internal')).text).toContain('Something went wrong.')
    })
  })
})

describe('POST /api/chat — sources sent to the browser', () => {
  const SRC = [{ id: 1, text_source: 'bhagavad_gita', book_chapter: 2, verse: 47, text: 'karmanye vadhikaraste', theme_tags: [], score: 0.8 }]
  async function sourcesFor(complexity: 'SIMPLE' | 'COMPLEX') {
    const router = await import('@/lib/retrieval/complexityRouter')
    vi.mocked(router.classifyComplexity).mockResolvedValue(complexity)
    const parallel = await import('@/lib/retrieval/parallelRetrieval')
    vi.mocked(parallel.parallelRetrieve).mockResolvedValue(SRC)
    const crag = await import('@/lib/crag/loop')
    vi.mocked(crag.runCRAG).mockResolvedValue({ response: 'answer', sources: SRC })
    const { POST } = await import('@/app/api/chat/route')
    const { sources } = await parseStream(await POST(makeRequest({ message: 'what does the Gita say about failure at work?' })))
    return sources as Array<Record<string, unknown>>
  }

  it('deep (CRAG) answers now include their sources too', async () => {
    const src = await sourcesFor('COMPLEX')
    expect(src).toEqual([{ text_source: 'bhagavad_gita', book_chapter: 2, verse: 47 }])
  })

  it('verse text is withheld by default and included only when SHOW_VERSE_TEXT=true', async () => {
    expect((await sourcesFor('SIMPLE'))[0]).not.toHaveProperty('text')
    vi.stubEnv('SHOW_VERSE_TEXT', 'true')
    try {
      expect((await sourcesFor('SIMPLE'))[0].text).toBe('karmanye vadhikaraste')
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
