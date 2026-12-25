import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/llm', () => ({ askModel: vi.fn(), classify: vi.fn(), errorCode: () => 'internal' }))
vi.mock('@/lib/scripture/search', () => ({ searchScripture: vi.fn(), gitaVerses: vi.fn() }))

import { checkedReply, notCertain, tellMeMore, type Turn } from '@/lib/check/settle'
import { checkPrompt, parseCheck, pieces, verify } from '@/lib/check/verify'
import { mentionsBooks } from '@/lib/check/claims'
import { askModel, classify } from '@/lib/llm'
import { gitaVerses, searchScripture } from '@/lib/scripture/search'
import type { Passage } from '@/lib/scripture/passages'

const passage = (ref: string, meaning: string): Passage => ({ source: 'bhagavad_gita', ref, meaning, book: 'Bhagavad Gita', title: 't', context: 'c', chapter: 1, verse: 1 })
const FOUND = passage('2.62', 'What the mind dwells on, it grows tied to.')
const GATES = passage('16.21', 'Desire, anger and greed are the three gates to hell; give them up.')
const LIB = Array.from({ length: 5 }, (_, i) => `gita 1.${i + 1}: a line`)
const answer = (o: object) => ({ text: JSON.stringify(o), ms: 1, tokensIn: 1, tokensCached: 0, tokensOut: 1 })
// A checker that passes every sentence, except those with one of these words in them.
const checks = (no: Record<string, string> = {}, over: object = {}) => async (_p: string, _m: string, prompt: string) => {
  const said = [...prompt.slice(prompt.indexOf('THE REPLY')).matchAll(/^\[(\d+)\] (.*)$/gm)]
  return answer({ lines: said.map(([, n, text]) => {
    const bad = Object.keys(no).find((w) => text.includes(w))
    return bad ? { n: +n, verdict: 'against', by: [1], says: text, fix: no[bad] } : { n: +n, verdict: 'backed', by: [1] }
  }), answers: 'yes', softens: 'no', why: '', ...over })
}
const wrongAbout = (word: string, fix = 'give up anger') => checks({ [word]: fix })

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
  vi.mocked(askModel).mockImplementation(checks())
})

describe('the check', () => {
  it('looks up what the reply itself says, not only the question', async () => {
    await verify({} as never, 'q', 'The Gita never forbids anger.', 'texts', [FOUND])
    expect(vi.mocked(searchScripture).mock.calls[0][1]).toBe('The Gita never forbids anger.')
    expect(vi.mocked(askModel).mock.calls[0][2]).toContain('gita 16.21: Desire, anger and greed')
  })

  it('asks two different models, and one objection is enough', async () => {
    vi.mocked(askModel).mockImplementation((p, model, prompt) => (model.includes('deepseek') ? wrongAbout('never') : checks())(p, model, prompt))
    const v = await verify({} as never, 'q', 'The Gita never forbids anger.', 'texts', [FOUND])
    expect(new Set(vi.mocked(askModel).mock.calls.map((c) => c[1])).size).toBe(2)
    expect(v).toMatchObject({ ok: false, checked: true, safe: '', proven: false })
    expect(v.problems.join(' ')).toContain('give up anger')
  })

  // One checker finds no line for the sentence; then both look again at that sentence alone.
  const secondLook = (first: object, looks: (model: string) => object | Error) => async (p: string, model: string, prompt: string) => {
    if (prompt.startsWith('Two people checked')) { const o = looks(model); if (o instanceof Error) throw o; return answer(o) }
    return model.includes('deepseek') ? checks()(p, model, prompt) : answer({ lines: [{ n: 1, by: [], says: 'who laughed', ...first }], answers: 'yes', softens: 'no', why: '' })
  }
  const CARRIED = { lines: [{ n: 1, added: '', carried: 'yes' }] }
  const said = 'Desire, anger and greed are three gates to hell.'

  it('looks again when only one checker missed the line, and shows it to both', async () => {
    vi.mocked(askModel).mockImplementation(secondLook({ verdict: 'missing' }, () => CARRIED))
    expect(await verify({} as never, 'q', said, 'texts', [FOUND])).toMatchObject({ ok: true, checked: true })
    const looks = vi.mocked(askModel).mock.calls.filter((c) => c[2].startsWith('Two people checked'))
    expect(new Set(looks.map((c) => c[1])).size).toBe(2)
    expect(looks[0][2]).toContain(said)
  })

  it('keeps the objection unless both say every part is there', async () => {
    const no = [
      (m: string) => (m.includes('deepseek') ? CARRIED : { lines: [{ n: 1, added: '', carried: 'no' }] }),
      (m: string) => (m.includes('deepseek') ? CARRIED : { lines: [{ n: 1, added: 'that he laughed', carried: 'yes' }] }),
      (m: string) => (m.includes('deepseek') ? CARRIED : { lines: [] }),
      (m: string) => (m.includes('deepseek') ? new Error('busy') : CARRIED),
    ]
    for (const looks of no) {
      vi.mocked(askModel).mockImplementation(secondLook({ verdict: 'missing' }, looks))
      expect(await verify({} as never, 'q', said, 'texts', [FOUND])).toMatchObject({ ok: false, safe: '' })
    }
  })

  it('never looks again at a line the library contradicts, a card, or "the books never say"', async () => {
    const cases: [string, object][] = [[said, { verdict: 'against', by: [1] }], ['The Gita never speaks of anger.', { verdict: 'missing' }], ['<page ref="gita 1.1" title="x"><teaching>y</teaching></page>', { verdict: 'missing' }]]
    for (const [reply, first] of cases) {
      vi.mocked(askModel).mockClear().mockImplementation(secondLook(first, () => CARRIED))
      expect((await verify({} as never, 'q', reply, 'texts', [FOUND])).ok, reply).toBe(false)
      expect(vi.mocked(askModel).mock.calls.some((c) => c[2].startsWith('Two people checked')), reply).toBe(false)
    }
  })

  it('does not take "backed" on trust, and treats a broken answer as no answer', () => {
    const R = 'Arjuna sat down.'
    const says = (by: unknown, verdict = 'backed') => JSON.stringify({ lines: [{ n: 1, by, verdict }], answers: 'yes', softens: 'no' })
    expect(parseCheck(says([3]), LIB, R)!.wrong.size).toBe(0)
    for (const by of [[], [0], [6], [3, 9], [1.5], null, 'x']) expect(parseCheck(says(by), LIB, R)!.wrong.size, String(by)).toBe(1)
    expect(parseCheck(says([3], 'probably'), LIB, R)!.wrong.size).toBe(1)
    for (const raw of ['', 'fine!', '{"lines":[', '{"answers":"yes"}', '{"lines":[],"answers":"maybe","softens":"no"}', '{"lines":[],"answers":"yes"}']) expect(parseCheck(raw, LIB, R), raw).toBeNull()
  })

  it('stops a sentence about the books that the checker passed over, and a card it calls harmless', () => {
    const some = parseCheck('{"lines":[{"n":1,"verdict":"none"}],"answers":"yes","softens":"no"}', LIB, 'Eat first. Arjuna sat down. Go on.')!
    expect([...some.wrong.keys()]).toEqual([1])
    const card = parseCheck('{"lines":[{"n":1,"verdict":"none"},{"n":2,"verdict":"none"}],"answers":"yes","softens":"no"}', LIB, 'Eat first.\n<page ref="gita 2.47" title="x"><teaching>y</teaching></page>')!
    expect([...card.wrong.keys()]).toEqual([1])
  })

  it('takes "the books never say" only from a line that says so about the same thing', () => {
    const lib = ['Radha: The Bhagavatam does not name Radha.', 'Krishna was born at midnight.', 'The Gita gives no rule about eating meat.']
    const read = (reply: string, claim: string, by: number[], verdict = 'backed') =>
      parseCheck(JSON.stringify({ lines: [{ n: 1, claim, by, verdict }], answers: 'yes', softens: 'no' }), lib, reply)!.wrong.size
    const AGE = 'The old stories never give her age.'
    expect(read(AGE, 'the stories never give the age of Radha', [1])).toBe(1)
    expect(read(AGE, 'the stories never give the age of Radha', [2])).toBe(1)
    expect(read(AGE, '', [], 'none')).toBe(1)
    expect(read('The Gita gives no rule about eating meat.', 'the Gita has no rule about eating meat', [3])).toBe(0)
    expect(read('The passages I have do not cover this.', '', [], 'none')).toBe(0)
  })

  it('does not stretch what one book leaves out to all of them', () => {
    const lib = ["Tradition, Radha's age: Older, in the telling many people know. The Bhagavatam does not name Radha, so it gives no age for her. [scene: People ask her age.]", 'Mahabharata, Bhishma: The Mahabharata names no woman whom Bhishma loved.']
    const read = (reply: string, claim: string, n: number) =>
      parseCheck(JSON.stringify({ lines: [{ n: 1, claim, by: [n], verdict: 'backed' }], answers: 'yes', softens: 'no' }), lib, reply)!.wrong.size
    expect(read('The old stories never give her age, so no one can say from them.', 'The old stories do not give an age for Radha', 1)).toBe(1)
    expect(read('The Bhagavatam never gives her age.', 'The Bhagavatam gives no age for Radha', 1)).toBe(0)
    expect(read('The Gita never names a woman Bhishma loved.', 'The Gita names no woman Bhishma loved', 2)).toBe(1)
  })

  it('cuts a reply into pieces and loses nothing', () => {
    const r = 'He sat. "Why?" he asked.\n\nNo one knew.\n<page ref="gita 1.47" title="T"><teaching>A. B.</teaching></page>'
    expect(pieces(r).join('')).toBe(r)
    expect(pieces(`${r}\n<next>What did Karna do?|Ok</next>`).join('')).toBe(r)
    expect(pieces(r)).toHaveLength(5)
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
    vi.mocked(askModel).mockImplementation(wrongAbout('never'))
    write.mockResolvedValue('It asks you to give it up.')
    expect(await run(turn(), 'The Gita never forbids anger.')).toEqual(['It asks you to give it up.'])
    expect(write.mock.calls[0][0]).toContain('The library says: give up anger')
    expect(write.mock.calls[0][0]).toContain('gita 16.21 | Desire, anger and greed')
    // The rewrite is made from what was found, so it is not looked up a second time.
    expect(searchScripture).toHaveBeenCalledTimes(1)
    expect(vi.mocked(askModel).mock.calls.at(-1)![2]).toContain('gita 16.21: Desire, anger and greed')
    expect(askModel).toHaveBeenCalledTimes(4)
  })

  it('says it is not certain when it stays wrong', async () => {
    vi.mocked(askModel).mockImplementation(wrongAbout('never'))
    write.mockResolvedValue('The Gita never forbids anger!')
    expect(await run(turn(), 'The Gita never forbids anger.')).toEqual([notCertain('What about anger?')])
    expect(write).toHaveBeenCalledTimes(2)
  })

  it('in an ordinary reply, finishes without the books, or stops where it was', async () => {
    vi.mocked(askModel).mockImplementation(wrongAbout('Arjuna'))
    write.mockResolvedValue('Call him tonight.')
    const parts = ['He owes you a real apology, and you are owed the truth. ', 'I told Arjuna the same.']
    expect((await run(turn({ opts: { kind: 'heart' } }), ...parts)).join('')).toBe('He owes you a real apology, and you are owed the truth.\n\nCall him tonight.')
    write.mockResolvedValue('I told Arjuna the same.')
    expect((await run(turn({ opts: { kind: 'heart' } }), ...parts)).join('')).toBe('He owes you a real apology, and you are owed the truth.')
  })

  it('never tells someone who spoke of their own life that it is "not certain"', async () => {
    vi.mocked(askModel).mockImplementation(wrongAbout('karma'))
    write.mockResolvedValue('Your karma is a debt.')
    const guilty = { message: 'Will karma punish me?', opts: { kind: 'heart' as const } }
    expect((await run(turn(guilty), 'Your karma is a debt.')).join('')).toBe(tellMeMore(guilty.message))
    // It is answered from what the books say, not by changing the subject.
    expect(write.mock.calls[0][0]).toContain('gita 16.21 | Desire, anger and greed')
    // What it said about them, and not about the books, may stand.
    write.mockResolvedValue('You hurt someone who trusted you, and it has not let you sleep since.\n\nThe books differ here. And it says the cruel are thrown down. Your karma is a debt.')
    expect((await run(turn(guilty), 'Your karma is a debt.')).join('')).toBe('You hurt someone who trusted you, and it has not let you sleep since.')
    for (const m of ['Will karma punish me?', 'क्या मेरा कर्म मुझे सज़ा देगा?', 'kya karma mujhe saza dega yaar']) expect(mentionsBooks(tellMeMore(m)), m).toBe(false)
  })

  it('never guesses when every checker is down or the rewrite fails', async () => {
    vi.mocked(askModel).mockRejectedValue(new Error('down'))
    expect(await run(turn(), 'Karna was the eldest.')).toEqual([notCertain('What about anger?')])
    vi.mocked(askModel).mockImplementation(wrongAbout('Karna'))
    write.mockRejectedValue(new Error('down'))
    expect(await run(turn(), 'Karna was the eldest.')).toEqual([notCertain('What about anger?')])
  })

  it('is not satisfied with one checker when the other is busy', async () => {
    vi.mocked(askModel).mockImplementation(async (p, model, prompt) => {
      if (!model.includes('deepseek')) throw new Error('busy')
      return checks()(p, model, prompt)
    })
    expect(await run(turn(), 'Karna was the eldest.')).toEqual([notCertain('What about anger?')])
  })

  it('keeps what passed, and everything after the first wrong sentence goes', async () => {
    vi.mocked(askModel).mockImplementation(wrongAbout('cow'))
    const said = 'Karna lied to Parashurama to learn from him. Parashurama cursed him for that lie. He also killed a cow. That day never left him.\n<next>a|b</next>'
    expect(await run(turn(), said)).toEqual(['Karna lied to Parashurama to learn from him. Parashurama cursed him for that lie.\n<next>a|b</next>'])
    expect(write).not.toHaveBeenCalled()
  })

  it('drops a card that does not fit and keeps the words', async () => {
    vi.mocked(askModel).mockImplementation(wrongAbout('gita 1.1'))
    expect(await run(turn(), 'The Gita asks you to give up anger.\n<page ref="gita 1.1" title="x"><teaching>y</teaching></page>')).toEqual(['The Gita asks you to give up anger.'])
  })

  it('does not settle for half when the answer softens what the books say', async () => {
    vi.mocked(askModel).mockImplementation(checks({}, { softens: 'yes', why: 'it asks you to give anger up' }))
    write.mockResolvedValue('The Gita is wary of anger.')
    expect(await run(turn(), 'The Gita is wary of anger.')).toEqual([notCertain('What about anger?')])
    expect(write.mock.calls[0][0]).toContain('it asks you to give anger up')
  })

  it('shows a true answer that one checker finds thin, and not one that both do', async () => {
    vi.mocked(askModel).mockImplementation((p, model, prompt) => checks({}, model.includes('deepseek') ? {} : { answers: 'no' })(p, model, prompt))
    expect(await run(turn(), 'The Gita asks you to give up anger.')).toEqual(['The Gita asks you to give up anger.'])
    vi.mocked(askModel).mockImplementation(checks({}, { answers: 'no' }))
    write.mockResolvedValue('The Gita asks you to give up anger.')
    expect(await run(turn(), 'The Gita asks you to give up anger.')).toEqual([notCertain('What about anger?')])
  })

  it('waits from the first word when they bring up the books, names or no names', async () => {
    vi.mocked(askModel).mockImplementation(wrongAbout('drunk'))
    write.mockResolvedValue('Tell me why you ask.')
    expect((await run(turn({ message: 'What happened to the Pandavas?', opts: { kind: 'heart' } }), 'They were all drunk. ', 'It ended badly.')).join('')).toBe('Tell me why you ask.')
  })

  it('says so in the language they wrote in, without claiming anything', () => {
    expect(notCertain('कर्ण कौन था?')).toMatch(/पक्का उत्तर/)
    expect(notCertain('Karna kaun tha, batao na')).toMatch(/pakka jawab/)
    for (const m of ['Who was Karna?', 'कर्ण कौन था?']) expect(mentionsBooks(notCertain(m)), m).toBe(false)
  })
})
