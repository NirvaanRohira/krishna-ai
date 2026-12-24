import { describe, it, expect } from 'vitest'
import { detectLanguage, ttsLocale } from '@/lib/language'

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
