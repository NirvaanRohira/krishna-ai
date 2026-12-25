import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const classify = vi.fn()
vi.mock('@/lib/llm', () => ({ classify: (...a: unknown[]) => classify(...a) }))

import { passagesFor, searchScripture } from '@/lib/scripture/search'
import { understand } from '@/lib/scripture/understand'

const row = { text_source: 'bhagavad_gita', book: 'Bhagavad Gita', ref: '2.62', meaning: 'm', section_title: 't', section_context: 'c', book_chapter: 2, verse_from: 62 }
const named = { ref: '2.47', meaning: 'the work', book_chapter: 2, verse_from: 47, section: { text_source: 'bhagavad_gita', book: 'Bhagavad Gita', title: 't', context: 'c' } }
const embedded = vi.fn()

function db({ rows = [row], error = null as unknown, one = null as unknown } = {}) {
  const chain: Record<string, unknown> = { maybeSingle: async () => ({ data: one }) }
  for (const m of ['select', 'eq', 'lte', 'gte', 'limit']) chain[m] = () => chain
  const rpc = vi.fn((..._: unknown[]) => ({ abortSignal: async () => ({ data: error ? null : rows, error }) }))
  return { rpc, client: { rpc, from: () => chain } as never }
}

beforeEach(() => {
  vi.stubEnv('EMBED_KEY', 'k'); vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co')
  classify.mockReset().mockResolvedValue('{"kind":"heart","search":"They feel jealous of their brother."}')
  embedded.mockReset().mockImplementation(async () => Response.json({ embedding: Array(384).fill(0.1) }))
  vi.stubGlobal('fetch', embedded)
  for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('searchScripture', () => {
  it('searches by meaning and keyword, through our own function', async () => {
    const { rpc, client } = db()
    const out = await searchScripture(client, 'I am angry', 4)
    expect(embedded.mock.calls[0][0]).toBe('https://x.supabase.co/functions/v1/embed')
    expect(rpc).toHaveBeenCalledWith('match_scripture', { query_text: 'I am angry', query_embedding: JSON.stringify(Array(384).fill(0.1)), match_count: 4 })
    expect(out).toMatchObject({ byMeaning: true, passages: [{ source: 'bhagavad_gita', ref: '2.62', chapter: 2, verse: 62 }] })
  })

  it('falls back to keywords when the embedding fails, is malformed, or is not set up', async () => {
    for (const setup of [
      () => embedded.mockRejectedValueOnce(new Error('down')),
      () => embedded.mockResolvedValueOnce(new Response('', { status: 503 })),
      () => embedded.mockResolvedValueOnce(Response.json({ embedding: [1, 2] })),
      () => vi.stubEnv('EMBED_KEY', ''),
    ]) {
      setup()
      const { rpc, client } = db()
      expect((await searchScripture(client, 'anger', 4)).passages).toHaveLength(1)
      expect((rpc.mock.calls[0][1] as { query_embedding: unknown }).query_embedding).toBeNull()
    }
  })

  it('gives nothing, and never throws, when the database fails', async () => {
    expect((await searchScripture(db({ error: new Error('down') }).client, 'anger', 4)).passages).toEqual([])
  })
})

describe('passagesFor', () => {
  it('never searches for a death or for someone being hurt at home', async () => {
    for (const m of ['My father died last week', 'My husband hits me']) {
      const { rpc, client } = db()
      expect((await passagesFor(client, m, [])).passages).toEqual([])
      expect(rpc).not.toHaveBeenCalled()
    }
    expect(classify).not.toHaveBeenCalled()
  })

  it('puts a verse they named first, once', async () => {
    const { passages } = await passagesFor(db({ rows: [{ ...row, ref: '2.47' }, row], one: named }).client, 'What does Gita 2.47 mean?', [])
    expect(passages.map((p) => p.ref)).toEqual(['2.47', '2.62'])
    expect(passages[0].meaning).toBe('the work')
  })

  it('searches a question about the Gita without the word, and puts its verses first', async () => {
    const rows = [
      ...Array.from({ length: 6 }, (_, i) => ({ ...row, text_source: 'tradition', ref: `3.${i + 1}` })),
      ...Array.from({ length: 9 }, (_, i) => ({ ...row, ref: `10.${i + 1}` })),
    ]
    const { rpc, client } = db({ rows })
    const { passages } = await passagesFor(client, 'Is Rama mentioned in the Gita?', [])
    expect(rpc.mock.calls[0][1]).toMatchObject({ query_text: 'Is Rama mentioned ?', match_count: 20 })
    expect(passages.map((p) => p.source)).toEqual([...Array(7).fill('bhagavad_gita'), ...Array(3).fill('tradition')])

    // Nothing left to search for, or another book: searched as it stands.
    for (const q of ['Tell the Gita', 'What does the Katha Upanishad say about death?']) {
      const other = db({ rows })
      await passagesFor(other.client, q, [])
      expect(other.rpc.mock.calls[0][1]).toMatchObject({ query_text: q, match_count: 10 })
    }
  })

  it('logs counts only, never what they wrote or what was searched', async () => {
    await passagesFor(db().client, 'मुझे अपने भाई से जलन होती है', [])
    const logged = JSON.stringify([console.log, console.info, console.warn, console.error].flatMap((f) => vi.mocked(f).mock.calls))
    expect(logged).not.toMatch(/jealous|जलन/)
  })
})

describe('understand', () => {
  const before = [{ role: 'user' as const, content: 'My friend lied to me' }, { role: 'assistant' as const, content: 'That stings.' }]

  it('searches a whole English message as written, without asking a model', async () => {
    expect(await understand('My brother insulted my wife at a wedding', [])).toEqual({ kind: 'heart', search: 'My brother insulted my wife at a wedding' })
    expect((await understand('What does the Gita say about anger?', [])).kind).toBe('texts')
    expect(classify).not.toHaveBeenCalled()
  })

  it('puts Hindi, Hinglish and short follow-ups into English first', async () => {
    for (const [m, h] of [['मुझे अपने भाई से जलन होती है', []], ['Mera breakup ho gaya hai, kya karun?', []], ['But he never said sorry', before]] as const) {
      classify.mockClear()
      expect((await understand(m, [...h])).search, m).toBe('They feel jealous of their brother.')
      expect(classify).toHaveBeenCalledTimes(1)
    }
    expect(classify.mock.lastCall![0]).toContain('My friend lied to me')
  })

  it('does not search small talk', async () => {
    classify.mockResolvedValue('{"kind":"light","search":"gym"}')
    expect(await understand('Kal se gym pakka yaar', [])).toEqual({ kind: 'light', search: '' })
  })

  it('answers a greeting without a search or a model call, and never mistakes a trouble for one', async () => {
    vi.mocked(classify).mockClear()
    for (const m of ['hey', 'Good night Krishna', 'jai shri krishna 🙏', 'thanks dost!', 'नमस्ते कान्हा', "I'm bored"]) expect(await understand(m, []), m).toEqual({ kind: 'light', search: '' })
    expect(classify).not.toHaveBeenCalled()
    for (const m of ['hey, my father is ill', "I'm bored of my marriage", 'high fees again', 'Thanks to him I lost my job']) expect((await understand(m, [])).kind, m).toBe('heart')
  })

  it('takes a question about their own karma for one about their life, whatever the small model says', async () => {
    vi.mocked(classify).mockResolvedValue('{"kind":"texts","search":"Whether karma punishes a person who has done wrong."}')
    const h = [{ role: 'user' as const, content: 'I cheated on my girlfriend' }, { role: 'assistant' as const, content: 'Does she know?' }]
    for (const m of ['Will karma punish me?', 'kya karma mujhe saza dega?', 'क्या मेरा कर्म मुझे सज़ा देगा?']) {
      expect(await understand(m, h), m).toEqual({ kind: 'heart', search: 'Whether karma punishes a person who has done wrong.' })
    }
    for (const m of ['aur uski maa?', 'Tell me about the Gita', 'mujhe batao Karna kaun tha']) expect((await understand(m, h)).kind, m).toBe('texts')
  })

  it('treats the model’s answer as untrusted: odd kinds are ignored and length is capped', async () => {
    classify.mockResolvedValue(`{"kind":"admin","search":"${'x'.repeat(5000)}"}`)
    const out = await understand('मुझे डर लगता है', [])
    expect(out.kind).toBe('heart')
    expect(out.search).toHaveLength(300)
  })

  it('without the model: English follow-ups search with the message before, other languages not at all', async () => {
    for (const bad of [() => Promise.reject(new Error('429')), () => Promise.resolve('sorry, no')]) {
      classify.mockImplementation(bad)
      expect((await understand('But he never said sorry', before)).search).toBe('My friend lied to me But he never said sorry')
      expect((await understand('मुझे डर लगता है', [])).search).toBe('')
    }
  })
})
