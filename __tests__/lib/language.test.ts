import { describe, it, expect } from 'vitest'
import { detectLanguage, ttsLocale, conversationLanguage } from '@/lib/language'

describe('detectLanguage', () => {
  it.each([
    ['What does the Gita say about duty?', 'en'],
    ['मुझे अपने कर्तव्य के बारे में बताइए', 'hi'],
    ['Mujhe samajh nahi aa raha ki main kya karu, dil bahut pareshan hai', 'hinglish'],
    ['எனக்கு மன அமைதி வேண்டும்', 'ta'],
    ['నాకు శాంతి కావాలి', 'te'],
    ['আমি খুব চিন্তিত', 'bn'],
    ['મને શાંતિ જોઈએ છે', 'gu'],
  ])('%s → %s', (text, lang) => {
    expect(detectLanguage(text)).toBe(lang)
  })

  it('knows everyday Hinglish, however short, and does not see it in English', () => {
    for (const m of ['hum saath nahi rahe, 4 saal baad', 'Kal se gym pakka. Is baar sach mein.', 'kya karun', 'yaar thak gaya', 'office ka kaam zyada hai', 'maa se baat nahi hoti']) {
      expect(detectLanguage(m), m).toBe('hinglish')
    }
    for (const m of ['my main problem is my boss', 'hello there', 'My dost Rahul stopped talking to me last year', 'thank you', 'I am so tired', 'main character energy', 'What does the Gita say about karma?']) {
      expect(detectLanguage(m), m).toBe('en')
    }
  })

  it('knows a question about the stories in Hinglish from one in English', () => {
    for (const m of ['Kya Krishna ne kabhi jhooth bola?', 'Krishna ne shaadi ki thi?', 'Abhimanyu kaise mara?', 'Draupadi ke kitne pati the', 'Gita kisne likhi', 'Kansa ko kisne mara', 'Shakuni bura tha?', 'Gita ka saar batao', 'Moksha kaise milta hai', 'Bhishma kyun mare', 'Sudama ki kahani sunao', 'Neend nahi aati', 'Dost ne dhokha diya', 'Papa samajhte nahi', 'Job chali gayi', 'Exam mein fail ho gaya', 'Meri maa bimar hai']) {
      expect(detectLanguage(m), m).toBe('hinglish')
    }
    for (const m of ['Did Krishna ever lie?', 'I got the promotion!!', 'Tell me about Radha', 'The man who raised me died', 'Was Bhishma right to keep his vow', 'Mere words will not help', 'Is Kali a goddess', 'Are bhajans useful', 'Did Ravana love Sita', 'What does bhakti mean?', 'Is gyaan higher than bhakti?', 'He never even said sorry', 'Who was Mara the demon?']) {
      expect(detectLanguage(m), m).toBe('en')
    }
  })

  it('treats Sanskrit terms inside English as English', () => {
    expect(detectLanguage('What is dharma and karma in the Gita?')).toBe('en')
    for (const m of ['Who was Karna?', 'Did Karna know his mother?', 'Was Karna the main hero?']) expect(detectLanguage(m), m).toBe('en')
    expect(detectLanguage('mujhe kya karna chahiye')).toBe('hinglish')
  })
})

describe('ttsLocale', () => {
  it('maps languages to Indian locales', () => {
    expect(ttsLocale('hi')).toBe('hi-IN')
    expect(ttsLocale('hinglish')).toBe('en-IN')
    expect(ttsLocale('en')).toBe('en-IN')
  })
})

describe('conversationLanguage', () => {
  it('goes by what they wrote before when a message is only a few words', () => {
    expect(conversationLanguage('ICU mein', ['mummy hospital mein hai'])).toBe('hinglish')
    expect(conversationLanguage('ok', ['मुझे डर लग रहा है'])).toBe('hi')
    expect(conversationLanguage('ok', [])).toBe('en')
    expect(conversationLanguage('In English please', ['मुझे डर लग रहा है'])).toBe('en')
    expect(conversationLanguage('Can we talk about my job now?', ['मुझे डर लग रहा है'])).toBe('en')
    expect(conversationLanguage('मुझे डर लग रहा है', ['hello there my friend'])).toBe('hi')
  })
})
