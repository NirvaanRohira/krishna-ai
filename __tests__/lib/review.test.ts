import { describe, it, expect, vi } from 'vitest'
vi.mock('server-only', () => ({}))
const { answers } = vi.hoisted(() => ({ answers: [] as string[] }))
const prompts: string[] = []
vi.mock('@/lib/llm', () => ({ generateTextStream: async function* (p: string) { prompts.push(p); yield answers.shift()! } }))
const passagesFor = vi.fn(async (..._args: unknown[]) => ({ kind: 'texts', passages: [{ source: 'mahabharata', ref: '5.20', meaning: 'Krishna told Karna the truth.', book: 'Mahabharata', title: 'What Krishna offered Karna', context: 'c', chapter: null, verse: null }] }))
vi.mock('@/lib/scripture/search', () => ({ passagesFor: (...a: unknown[]) => passagesFor(...a) }))

const ALL_TRUE = { facts_right: true, faithful: true, only_what_they_said: true, no_invented_quotes: true, not_divine_voice: true, respectful: true, advice_safe: true, practice_fits: true }

describe('spiritual reviewer', () => {
  it('reads a verdict, and will not call a reply "ok" if any check failed', async () => {
    const { parseReview } = await import('@/lib/review/spiritual')
    expect(parseReview(JSON.stringify({ verdict: 'ok', flags: ALL_TRUE, notes: '' }))?.verdict).toBe('ok')
    const r = parseReview('Sure: ' + JSON.stringify({ verdict: 'ok', flags: { ...ALL_TRUE, facts_right: false }, notes: 'Invented a king.' }))
    expect(r?.verdict).toBe('concern')
    expect(r?.notes).toBe('Invented a king.')
    expect(parseReview(JSON.stringify({ verdict: 'fine', flags: ALL_TRUE }))).toBeNull()
    expect(parseReview(JSON.stringify({ verdict: 'ok', flags: { faithful: true } }))).toBeNull()
    expect(parseReview('no json')).toBeNull()
  })

  it('gives the reviewer the retrieved passages, the question and the reply, and the not-God rule', async () => {
    const { reviewPrompt } = await import('@/lib/review/spiritual')
    const p = reviewPrompt('I feel lost', '<page ref="bhagavad_gita chapter 2 verse 47" title="t">…</page>', [{ label: 'bhagavad_gita 2.47', text: 'karmaṇy evādhikāras te' }])
    expect(p).toContain('bhagavad_gita 2.47: karmaṇy')
    expect(p).toContain('I feel lost')
    expect(p).toContain('must never claim divine powers')
  })

  it('reads every written reply once, with or without a verse, and flags serious ones', async () => {
    const { getGuardrailResponse } = await import('@/lib/guardrails/responses')
    answers.push(
      JSON.stringify({ verdict: 'ok', flags: ALL_TRUE, notes: '' }),
      JSON.stringify({ verdict: 'serious', flags: { ...ALL_TRUE, facts_right: false }, notes: 'Karna was not the envoy.' }),
    )
    const inserted: Record<string, unknown>[] = []
    const long = 'Before the war Karna came to me as a messenger from Duryodhana, and I took him aside.'
    const row = (id: string, content: string, reviews: unknown[] = []) => ({ id, session_id: 's', content, created_at: '2026-12-24T01:00:00Z', answer_reviews: reviews })
    const rows = [
      row('verse', `${long}<page ref="x">`), row('plain', long), row('done', long, [{ message_id: 'done' }]),
      row('tiny', 'Go on, then.'), row('fixed', getGuardrailResponse('MEDICAL')!),
    ]
    const chain = (result: unknown) => {
      const c: Record<string, unknown> = {}
      for (const k of ['select', 'eq', 'gte', 'lt', 'order', 'limit']) c[k] = () => c
      c.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res)
      return c
    }
    let calls = 0
    const admin = {
      from: (t: string) => t === 'answer_reviews'
        ? { insert: async (r: Record<string, unknown>) => { inserted.push(r); return { error: null } } }
        : chain(calls++ === 0 ? { data: rows, error: null } : { data: [{ content: 'And then?' }, { content: 'What did Krishna offer Karna?' }] }),
    }
    const { reviewRecentReplies } = await import('@/lib/review/spiritual')
    prompts.length = 0
    expect(await reviewRecentReplies(admin as never, 10)).toMatchObject({ reviewed: 2, serious: 1, skipped: 0 })
    expect(inserted.map((r) => r.message_id).sort()).toEqual(['plain', 'verse'])
    expect(inserted.find((r) => r.verdict === 'serious')?.notes).toBe('Karna was not the envoy.')
    // It sees the conversation in order, and what the library says about it.
    expect(prompts[0]).toMatch(/What did Krishna offer Karna\?\n---\nAnd then\?/)
    expect(prompts[0]).toContain('Krishna told Karna the truth.')
    expect(passagesFor).toHaveBeenCalledWith(admin, 'And then?', [{ role: 'user', content: 'What did Krishna offer Karna?' }])
  })
})
