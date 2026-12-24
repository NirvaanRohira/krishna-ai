import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/llm', () => ({ askModel: vi.fn(), classify: vi.fn(), errorCode: () => 'internal' }))
vi.mock('@/lib/scripture/search', () => ({ searchScripture: vi.fn(), gitaVerses: vi.fn() }))

import { checkedReply, notCertain, type Turn } from '@/lib/check/settle'
import { checkPrompt, parseCheck, verify } from '@/lib/check/verify'
import { mentionsBooks } from '@/lib/check/claims'
import { askModel, classify } from '@/lib/llm'
import { gitaVerses, searchScripture } from '@/lib/scripture/search'
import type { Passage } from '@/lib/scripture/passages'

const passage = (ref: string, meaning: string): Passage => ({ source: 'bhagavad_gita', ref, meaning, book: 'Bhagavad Gita', title: 't', context: 'c', chapter: 1, verse: 1 })
const FOUND = passage('2.62', 'What the mind dwells on, it grows tied to.')
const GATES = passage('16.21', 'Desire, anger and greed are the three gates to hell; give them up.')
const answer = (o: object) => ({ text: JSON.stringify(o), ms: 1, tokensIn: 1, tokensCached: 0, tokensOut: 1 })
const FINE = answer({ claims: [{ says: 'x', by: 1, verdict: 'backed', fix: '' }], answers: 'yes', why: '' })
const BAD = answer({ claims: [{ says: 'the Gita never forbids anger', by: 4, verdict: 'against', fix: 'give up anger' }], answers: 'yes', why: '' })

const write = vi.fn<(p: string) => Promise<string>>()
const turn = (over: Partial<Turn> = {}): Turn => ({ supabase: {} as never, message: 'What about anger?', history: [], passages: [FOUND], opts: { kind: 'texts' }, write, ...over })
async function* stream(...parts: string[]) { yield* parts }
async function run(t: Turn, ...parts: string[]) { const out: string[] = []; for await (const p of checkedReply(t, stream(...parts))) out.push(p); return out }

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('OPENROUTER_API_KEY', 'k')
  vi.mocked(classify).mockResolvedValue('["The Gita never forbids anger"]')
  vi.mocked(searchScripture).mockResolvedValue({ passages: [GATES], byMeaning: true })
  vi.mocked(gitaVerses).mockResolvedValue([])
  vi.mocked(askModel).mockResolvedValue(FINE)
})

describe('the check', () => {
  it('looks up what the reply itself says, not only the question', async () => {
    await verify({} as never, 'q', 'The Gita never forbids anger.', 'texts', [FOUND])
    expect(vi.mocked(searchScripture).mock.calls[0][1]).toBe('The Gita never forbids anger')
    expect(vi.mocked(askModel).mock.calls[0][2]).toContain('gita 16.21: Desire, anger and greed')
  })

  it('asks two different models, and one objection is enough', async () => {
    vi.mocked(askModel).mockImplementation(async (_p, model) => (model.includes('deepseek') ? BAD : FINE))
    const v = await verify({} as never, 'q', 'The Gita never forbids anger.', 'texts', [FOUND])
    expect(new Set(vi.mocked(askModel).mock.calls.map((c) => c[1])).size).toBe(2)
    expect(v).toMatchObject({ ok: false, checked: true })
    expect(v.problems[0]).toContain('give up anger')
  })

  it('does not take "backed" on trust, and treats a broken answer as no answer', () => {
    const says = (by: unknown, verdict = 'backed') => JSON.stringify({ claims: [{ says: 'x', by, verdict }], answers: 'yes' })
    expect(parseCheck(says(3), 5)).toEqual([])
    for (const by of [0, 6, -1, 1.5, null, 'x']) expect(parseCheck(says(by), 5), String(by)).toHaveLength(1)
    expect(parseCheck(says(3, 'probably'), 5)).toHaveLength(1)
    expect(parseCheck(JSON.stringify({ claims: [], answers: 'no', why: 'softened' }), 5)![0]).toContain('softened')
    for (const raw of ['', 'fine!', '{"claims":[', '{"answers":"yes"}', '{"claims":[],"answers":"maybe"}']) expect(parseCheck(raw, 5), raw).toBeNull()
  })

  it('knows the scenes the writer is allowed to tell', () => {
    expect(checkPrompt('q', 'r', 'heart', []).prompt).toContain('Some still call you the one who ran from battle')
  })
})

describe('checkedReply', () => {
  it('sends ordinary words at once and never asks for a check', async () => {
    expect(await run(turn({ opts: { kind: 'heart' } }), 'Eat first. ', 'Then sleep.')).toEqual(['Eat first.', ' Then sleep.'])
    expect(askModel).not.toHaveBeenCalled()
  })

  it('shows nothing of a reply about the books until it is checked', async () => {
    expect(await run(turn(), 'The Gita ', 'says let go.')).toEqual(['The Gita says let go.'])
    expect(askModel).toHaveBeenCalled()
  })

  it('writes it again with the reason and the right verse, and checks that too', async () => {
    vi.mocked(askModel).mockResolvedValueOnce(BAD).mockResolvedValue(FINE)
    write.mockResolvedValue('It asks you to give it up.')
    expect(await run(turn(), 'The Gita never forbids anger.')).toEqual(['It asks you to give it up.'])
    expect(write.mock.calls[0][0]).toContain('The library says: give up anger')
    expect(write.mock.calls[0][0]).toContain('gita 16.21 | Desire, anger and greed')
    expect(askModel).toHaveBeenCalledTimes(4)
  })

  it('says it is not certain when it stays wrong', async () => {
    vi.mocked(askModel).mockResolvedValue(BAD)
    write.mockResolvedValue('The Gita never forbids anger!')
    expect(await run(turn(), 'The Gita never forbids anger.')).toEqual([notCertain('What about anger?')])
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('in an ordinary reply, finishes without the books, or stops where it was', async () => {
    vi.mocked(askModel).mockResolvedValue(BAD)
    write.mockResolvedValue('Call him tonight.')
    const parts = ['He owes you a real apology, and you are owed the truth. ', 'I told Arjuna the same.']
    expect((await run(turn({ opts: { kind: 'heart' } }), ...parts)).at(-1)).toBe('Call him tonight.')
    write.mockResolvedValue('I told Arjuna the same.')
    expect((await run(turn({ opts: { kind: 'heart' } }), ...parts)).join('')).toBe('He owes you a real apology, and you are owed the truth.')
  })

  it('never guesses when every checker is down or the rewrite fails', async () => {
    vi.mocked(askModel).mockRejectedValue(new Error('down'))
    expect(await run(turn(), 'Karna was the eldest.')).toEqual([notCertain('What about anger?')])
    vi.mocked(askModel).mockResolvedValue(BAD)
    write.mockRejectedValue(new Error('down'))
    expect(await run(turn(), 'Karna was the eldest.')).toEqual([notCertain('What about anger?')])
  })

  it('says so in the language they wrote in, without claiming anything', () => {
    expect(notCertain('कर्ण कौन था?')).toMatch(/पक्का उत्तर/)
    expect(notCertain('Karna kaun tha, batao na')).toMatch(/pakka jawab/)
    for (const m of ['Who was Karna?', 'कर्ण कौन था?']) expect(mentionsBooks(notCertain(m)), m).toBe(false)
  })
})
