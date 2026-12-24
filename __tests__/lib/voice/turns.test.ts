import { describe, it, expect } from 'vitest'
import { SETTLED_MS, UNFINISHED_MS, UNSETTLED_MS, endOfTurnMs, isEcho, isUnfinished, takesTheFloor } from '@/lib/voice/turns'

const HE = 'You carried your father for months. Now let yourself be tired.'

describe('when a turn is over', () => {
  it('answers a finished sentence soon, and waits for someone who is mid-thought', () => {
    expect(endOfTurnMs('I had a fight with my brother', true)).toBe(SETTLED_MS)
    expect(endOfTurnMs('I had a fight with my', false)).toBe(UNFINISHED_MS)
    expect(endOfTurnMs('I had a fight', false)).toBe(UNSETTLED_MS)
    expect(SETTLED_MS).toBeLessThan(UNSETTLED_MS)
  })
  it.each(['I left because', 'main gaya tha lekin', 'मैं गया था लेकिन', 'I feel, um'])('%s … has more to come', (t) => {
    expect(isUnfinished(t)).toBe(true)
  })
  it.each(['I left.', 'main thak gaya hoon', 'मैं थक गया हूँ', ''])('"%s" is finished', (t) => {
    expect(isUnfinished(t)).toBe(false)
  })
})

describe('talking over him', () => {
  it('ignores his own voice, even when it is misheard a little', () => {
    expect(isEcho('carried your father for month', HE)).toBe(true)
    expect(takesTheFloor('carried your father for month', HE)).toBe(false)
    expect(takesTheFloor('', HE)).toBe(false)
  })
  it.each(['yes', 'haan ji', 'okay okay', 'हाँ जी', 'hmm'])('ignores someone nodding along: %s', (t) => {
    expect(takesTheFloor(t, HE)).toBe(false)
  })
  it.each(['stop', 'ruko', 'रुको', 'wait', 'but he never said sorry', 'nahi aisa nahi hua'])('gives way to: %s', (t) => {
    expect(takesTheFloor(t, HE)).toBe(true)
  })
  it('wants more words when his are in another script and an echo cannot be matched', () => {
    const hindi = 'तुमने बहुत सहा है। अब थोड़ा रुको मत, चलो।'
    expect(takesTheFloor('tumne bahut', hindi)).toBe(false)
    expect(takesTheFloor('I want to ask something', hindi)).toBe(true)
  })
})
