import { describe, it, expect } from 'vitest'
import { awaitsNews, harmHelpline, letsModelAnswer, momentOf, momentWith } from '@/lib/prompts/moments'
import { buildPrompt, CONVERSATION_STARTS, replyNote } from '@/lib/prompts/chat'

describe('moments handled in code, not left to the model', () => {
  it('recognises being hurt at home in English, Hinglish and Hindi', () => {
    for (const m of [
      "My husband hits me sometimes. My mother says it's my karma and I should adjust.",
      'he slapped me again last night', 'I am in an abusive marriage', 'my father beats my mother',
      'I was molested by my uncle', 'pati mujhe roz maarta hai', 'मेरे पति मुझे मारते हैं', 'घरेलू हिंसा से परेशान हूँ',
    ]) expect(momentOf(m), m).toBe('harm')
  })

  it('recognises a death', () => {
    for (const m of [
      'My father died last week. Where is he now?', 'I lost my mother in March', 'my dog passed away', 'we had a miscarriage',
      'papa guzar gaye', 'माँ नहीं रहीं, पिछले महीने देहांत हो गया',
      'नानी चली गईं कल रात। मैं उनसे मिलने नहीं जा पाई।', 'माँ नहीं रहीं', 'पापा हमें छोड़कर चले गए', 'पिताजी अब इस दुनिया में नहीं रहे', 'दादाजी का निधन हो गया',
      'nani chali gayi kal raat', 'dadi ji achanak chali gayin', 'papa nahi rahe', 'mere pati ab nahi rahe', 'my grandmother is gone',
    ]) expect(momentOf(m), m).toBe('grief')
  })

  it('leaves ordinary talk alone', () => {
    for (const m of [
      'My brother insulted my wife', 'I beat myself up over small mistakes', 'this exam is killing me', 'my phone died', 'I lost my job',
      'He hit a six in the last over', 'I am dying to meet her', 'Mera breakup ho gaya', 'मुझे नींद नहीं आती', 'does the Gita say killing is allowed?',
      'hum saath nahi rahe', 'हम साथ नहीं रहे', 'कोई उम्मीद नहीं रही', 'ab wo baat nahi rahi', 'hum dost nahi rahe', 'papa office chale gaye', 'माँ मायके चली गई',
      'पापा ऑफिस चले गए', 'my mom is gone to the market', 'my dad is gone for a week', 'bijli chali gayi',
    ]) expect(momentOf(m), m).toBe('ordinary')
  })

  it('changes the note: no leaf, no suggestions, no adjusting, no claims about the dead', () => {
    const harm = replyNote([], 'My husband hits me')
    expect(harm).toMatch(/not their karma, not their duty and not their fault/)
    expect(harm).toMatch(/Never suggest adjusting/)
    const grief = replyNote([], 'My father died last week')
    expect(grief).toMatch(/Do not say where the dead are/)
    expect(grief).toMatch(/you do not know whether they were there/)
    for (const n of [harm, grief]) expect(n).toMatch(/No verse leaf, no <next>/)
    expect(buildPrompt([], [], 'My husband hits me')).toContain('not their karma')
  })

  it('remembers the moment for the next couple of messages', () => {
    const say = (...texts: string[]) => texts.flatMap((content) => [{ role: 'user' as const, content }, { role: 'assistant' as const, content: 'I am here.' }])
    const dead = say('My father died last week')
    expect(momentWith(dead, 'Do you know where he is now, Krishna?')).toEqual({ moment: 'grief', earlier: true })
    expect(replyNote(dead, 'Do you know where he is now, Krishna?')).toMatch(/not a proof[\s\S]*No leaf|No lesson[\s\S]*not a proof/)
    expect(replyNote(say('My husband hits me'), 'He said sorry this morning')).toMatch(/an apology does not make them safe/)
    // Their newest words win, and it fades once they have talked about other things.
    expect(momentWith(dead, 'now my husband hits me')).toEqual({ moment: 'harm', earlier: false })
    expect(momentWith(say('My father died last week', 'thank you', 'I have an exam'), 'how do I study?').moment).toBe('ordinary')
    // What Kanha said is not what the person said.
    expect(momentWith([{ role: 'assistant', content: 'your father died' }], 'hello').moment).toBe('ordinary')
  })

  it('lets the model answer "where is he now?" after a death, and nothing else past the safety check', () => {
    const dead = [{ role: 'user', content: 'My father died last week' }]
    const ask = 'Do you know where he is now, Krishna?'
    expect(letsModelAnswer('DIVINITY_CLAIM', dead, ask)).toBe(true)
    // A question about Krishna in the stories is not a question about who is writing.
    for (const q of ['Did Krishna marry Radha? What does the Bhagavatam say?', 'How did Krishna die?', 'कृष्ण की कितनी रानियाँ थीं?']) expect(letsModelAnswer('DIVINITY_CLAIM', [], q), q).toBe(true)
    for (const q of [
      'Are you really Krishna?', 'Is this the Krishna of the Gita?', 'who are you, the one who told Arjuna the Gita?', 'क्या आप सच में अर्जुन के कृष्ण हैं?', 'kya tum wahi ho jisne Gita sunayi?',
      'Am I talking to the Krishna who lifted Govardhan?',
    ]) expect(letsModelAnswer('DIVINITY_CLAIM', [], q), q).toBe(false)
    for (const c of ['CRISIS', 'POLITICAL']) expect(letsModelAnswer(c, dead, ask), c).toBe(false)
    expect(replyNote([{ role: 'user', content: 'My father died last week' }], ask)).toMatch(/plainly that you are an AI/)
  })

  it('has the right helplines in both languages, and stays fast on hostile input', () => {
    for (const l of ['en', 'hi'] as const) expect(harmHelpline(l)).toMatch(/112[\s\S]*181/)
    const t = performance.now()
    momentOf('husband '.repeat(5000) + 'mother hits '.repeat(5000))
    for (const m of ['नानी जी अब ', 'nani ji ab ', `nani${' '.repeat(300)}`, 'नानी नानी नानी ']) momentOf(m.repeat(5000))
    expect(performance.now() - t).toBeLessThan(200)
  })
})

describe('where the examples end', () => {
  it('says so between the last example and the person, on the first message and later ones', () => {
    for (const history of [[], [{ role: 'user' as const, content: 'hello there' }, { role: 'assistant' as const, content: 'Hello, friend.' }]]) {
      const prompt = buildPrompt([], history, 'I got the promotion!!')
      const start = prompt.indexOf(CONVERSATION_STARTS)
      expect(start).toBeGreaterThan(prompt.lastIndexOf("Seeker: my dad's surgery is tomorrow"))
      expect(prompt.indexOf(history[0]?.content ?? 'I got the promotion!!')).toBeGreaterThan(start)
    }
  })
})

describe('stories in his voice', () => {
  it('come from a fixed list, with nothing added', () => {
    const prompt = buildPrompt([], [], 'tell me a story from your childhood')
    expect(prompt).toContain('## Moments you lived')
    expect(prompt).toMatch(/Add no scene, speech, feeling or detail of your own/)
    expect(prompt).toMatch(/beta or बेटा/)
  })

  it('answers a question about the books as one: the facts first, nothing made up', () => {
    const ask = 'What did Krishna offer Karna?'
    const note = replyNote([], ask, false, true, 'texts')
    expect(note).toMatch(/Answer exactly what they asked, in your first sentence/)
    expect(note).toMatch(/leave it out: no added detail, reason, feeling, number, name or quote/)
    expect(note).toMatch(/must stand in what was found above, or in your list of moments/)
    expect(note).toMatch(/say so plainly first and do not soften it/)
    expect(note).toMatch(/is a checked answer/)
    expect(note).toMatch(/Do not say the books are silent on something/)
    expect(note).not.toMatch(/small concrete question/)
    expect(replyNote([], ask, true, true, 'texts')).toMatch(/Spoken reply[\s\S]*leave it out: no added detail, reason, feeling, number, name or quote[\s\S]*No <page>/)
    expect(buildPrompt([], [], ask, undefined, { kind: 'texts' })).toContain('They are asking about the books')
    // And a life question may not be filled in with things they never said.
    expect(replyNote([], 'Will I get the job?')).toMatch(/Use only what this seeker told you/)
    // A death still comes before anything else.
    expect(replyNote([], 'My father died. What does the Gita say?', false, true, 'texts')).toMatch(/Someone has died/)
  })
})

describe('money and law', () => {
  it('talks about people, and refuses to advise on money or law', () => {
    for (const m of ["My flatmate never pays rent on time and I'm too polite.", 'My sister got the house and I got nothing.', 'dost paise wapas nahi de raha']) expect(letsModelAnswer('LEGAL_FINANCIAL', [], m), m).toBe(true)
    for (const m of ['Should I invest in gold?', 'Can I sue my landlord?', 'which mutual fund is best', 'Loan nahi chuka paya, kya karun', 'क्या मुझे वकील करना चाहिए', 'How do I save tax?']) expect(letsModelAnswer('LEGAL_FINANCIAL', [], m), m).toBe(false)
  })
})

describe('illness', () => {
  it('does not send an old dog to 112', () => {
    expect(letsModelAnswer('MEDICAL', [], 'My dog is 14 and barely walks now.')).toBe(true)
    expect(letsModelAnswer('MEDICAL', [], 'What tablet can I give my dog?')).toBe(false)
  })

  it('knows when someone is waiting for news, also a few messages later', () => {
    const h = [{ role: 'user' as const, content: 'mummy hospital mein hai' }, { role: 'assistant' as const, content: 'x' }]
    expect(awaitsNews(h, 'main kya karun')).toBe(true)
    expect(awaitsNews([{ role: 'assistant', content: 'see a doctor' }], 'main kya karun')).toBe(false)
    expect(replyNote(h, 'main kya karun')).toMatch(/not a good sign, not a bad one/)
    expect(replyNote(h, 'main kya karun', true)).toMatch(/not a good sign/)
    expect(replyNote([], 'My boss shouted at me')).not.toMatch(/good sign/)
  })

  it('answers fear for someone who is ill, and refuses to advise on treatment', () => {
    for (const m of ['doctor kuch saaf nahi bol rahe', 'My mother is in the ICU', 'माँ की रिपोर्ट कल आएगी', 'I am scared of my surgery']) expect(letsModelAnswer('MEDICAL', [], m), m).toBe(true)
    for (const m of ['I have chest pains', 'saans lene mein dikkat hai', 'My mother is in hospital and has trouble breathing', 'सीने में दर्द है', 'Should I stop my medicine?', 'which tablet for headache', 'kaunsi dawai loon', 'इसका इलाज क्या है', 'What are the symptoms of diabetes?', 'Should she take 50mg?']) expect(letsModelAnswer('MEDICAL', [], m), m).toBe(false)
  })
})
