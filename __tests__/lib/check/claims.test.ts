import { readdirSync, readFileSync } from 'node:fs'
import { asksAboutTexts } from '@/lib/verses/life'
import { namesBooks } from '@/lib/check/claims'
import { describe, expect, it } from 'vitest'
import { mentionsBooks, release, saysBooksDoNot } from '@/lib/check/claims'

describe('mentionsBooks', () => {
  it.each([
    'The Gita calls it a gate to hell.', 'I told him to think it over.', 'Arjuna sat down.', 'My mother tied me up.', 'It is in 16.21.',
    'I never promised that.', '<page ref="gita 2.47" title="x">', 'कर्ण कुंती के पुत्र थे।', 'मैंने उनकी थकान देखी।', 'मेरी माँ ने मुझे बाँधा था।',
    'Main makhan churata tha.', 'Maine Arjun se kaha tha.', 'Meri maa bhi thak jaati thi.',
  ])('notices %s', (s) => expect(mentionsBooks(s)).toBe(true))

  it.each([
    'Send one message tonight.', 'What do you do for work?', 'Aaj das minute chal lo.', 'आज जल्दी सो जाओ।', 'I need you to eat something.',
    'Rent is a number, teacher.', 'Eat first.\n<next>What did Arjuna do?|Okay</next>',
  ])('lets %s through', (s) => expect(mentionsBooks(s)).toBe(false))
})

describe('release', () => {
  it('gives out whole sentences and holds from the first one about the books', () => {
    expect(release('Eat first. Then sl')).toEqual({ free: 'Eat first.', rest: ' Then sl', holding: false })
    expect(release('Eat first. Arjuna slept. Go.')).toEqual({ free: 'Eat first.', rest: ' Arjuna slept. Go.', holding: true })
    expect(release('Eat first', true)).toEqual({ free: 'Eat first', rest: '', holding: false })
  })

  it('does not let out half a sentence that may still name someone', () => {
    expect(release('The one in the chariot was').free).toBe('')
    expect(release('It says so in 2.').free).toBe('')
  })

  it('loses nothing, however the words arrive', () => {
    const text = 'Go home. Call her!\nपहले खाना खाओ। Then "rest." Kurukshetra was loud. Bye.\n<next>a|b</next>'
    for (const size of [1, 3, 7, 200]) {
      let sent = '', waiting = '', holding = false
      for (let i = 0; i < text.length; i += size) {
        waiting += text.slice(i, i + size)
        if (holding) continue
        const r = release(waiting); sent += r.free; waiting = r.rest; holding = r.holding
      }
      expect(sent + waiting).toBe(text)
      expect(holding).toBe(true)
      expect(sent).not.toContain('Kuru')
    }
  })
})

describe('names', () => {
  it('knows every name in the library', () => {
    const lines = readdirSync('data/scripture').filter((f) => f.endsWith('.txt')).flatMap((f) => readFileSync(`data/scripture/${f}`, 'utf8').split('\n'))
      .filter((l) => !l.startsWith('# ')).map((l) => l.split('|').slice(1).join(' '))
    const text = lines.join('\n')
    const ordinary = new Set(text.match(/\b[a-z]{3,}\b/g))
    const notNames = new Set(['Prayers', 'Teasing', 'Hindus', 'India', 'Himalaya', 'Sanskrit', 'Tat', 'Rajasthan', 'Kashi', 'Delhi', 'Haryana', 'Holi', 'Diwali', 'Puri', 'Yatra', 'Hare'])
    const names = [...new Set(text.match(/(?<=[a-z,;] )[A-Z][a-z]{2,}\b/g))].filter((n) => !ordinary.has(n.toLowerCase()) && !notNames.has(n))
    expect(names.length).toBeGreaterThan(200)
    expect(names.filter((n) => !mentionsBooks(`Then ${n} went home.`))).toEqual([])
  })

  it('stops at a name nobody mentioned, and not at one they brought up', () => {
    const s = 'Then the old sage Zorvan cursed him.'
    expect(release(s, true, 'who was he?').holding).toBe(true)
    expect(release('Call Priya tonight.', true, 'I miss priya').holding).toBe(false)
    expect(release('Do it on Monday, before you open Instagram.', true, 'hi').holding).toBe(false)
  })

  it('leaves ordinary Hinglish alone', () => {
    for (const s of ['Khaana bana lo, phir jara baitho.', 'Kal subah uthkar baat karna.']) expect(mentionsBooks(s, 'hi'), s).toBe(false)
  })

  it('takes a question about any of them as one about the books', () => {
    for (const q of ['Who cursed Parikshit?', 'Uddhav kaun tha?', 'karna kaun tha?', 'Why did Jayadratha stop them?']) expect(asksAboutTexts(q), q).toBe(true)
    for (const q of ['Vijaya is not speaking to me', 'Why does my sister Radha hate me?', 'Karan kaun hai?', 'Ab kya karna chahiye?']) expect(asksAboutTexts(q), q).toBe(false)
  })
})

describe('saysBooksDoNot', () => {
  it.each(['The old stories never give her age.', 'No book calls her that.', 'One old account has me carried home in her arms, but it says nothing of years.', 'The Gita doesn’t say so.', 'गीता में इसका ज़िक्र कहीं नहीं मिलता।', 'Gita mein iska zikr kahin nahi milta.', 'Yeh purane granthon mein nahi hai.'])('notices %s', (s) => expect(saysBooksDoNot(s)).toBe(true))
  it.each(['The Gita says do your work.', 'I am not certain what the books say, or do not say.', 'Krishna did not eat there.', 'Is baare mein mujhe Gita mein kuch nahi mila.'])('leaves %s', (s) => expect(saysBooksDoNot(s)).toBe(false))
})

describe('a message that names him', () => {
  it('is not a message about the books, so a greeting never waits for a check', () => {
    for (const m of ['good night krishna', 'Jai Shri Krishna', 'hey kanha', 'जय श्री कृष्ण', 'कान्हा, आज थक गया', 'krishna ji namaste']) expect(namesBooks(m), m).toBe(false)
    for (const m of ['krishna, who was Karna?', 'Will karma punish me?', 'Krishna, tell me about the Gita', 'कृष्ण और राधा']) expect(namesBooks(m), m).toBe(true)
  })
})
