// Lightweight language detection for choosing a TTS voice. Script ranges are unambiguous;
// Hinglish (Hindi in Latin letters) is detected from common function words.
// Devanagari defaults to Hindi (Marathi shares the script; the LLM still replies correctly,
// the voice will just be Hindi-accented — acceptable until we track a user preference).

export type Lang = 'en' | 'hi' | 'bn' | 'ta' | 'te' | 'kn' | 'ml' | 'gu' | 'pa' | 'or' | 'hinglish'

const SCRIPTS: [RegExp, Lang][] = [
  [/[ऀ-ॿ]/g, 'hi'],
  [/[ঀ-৿]/g, 'bn'],
  [/[਀-੿]/g, 'pa'],
  [/[઀-૿]/g, 'gu'],
  [/[଀-୿]/g, 'or'],
  [/[஀-௿]/g, 'ta'],
  [/[ఀ-౿]/g, 'te'],
  [/[ಀ-೿]/g, 'kn'],
  [/[ഀ-ൿ]/g, 'ml'],
]

const HINGLISH_WORDS = new Set([
  'hai', 'hain', 'nahi', 'nahin', 'kya', 'kyun', 'kyu', 'mein', 'main', 'mera', 'meri', 'mere', 'tum', 'aap',
  'kaise', 'kaisa', 'kuch', 'bahut', 'bhi', 'toh', 'aur', 'lekin', 'kar', 'karna', 'karo', 'raha', 'rahi',
  'hoon', 'hu', 'ho', 'tha', 'thi', 'ki', 'ka', 'ke', 'ko', 'se', 'yeh', 'woh', 'ab', 'jab', 'kab', 'dil', 'zindagi',
  'hum', 'humein', 'hume', 'mujhe', 'mujhko', 'tumhe', 'tera', 'teri', 'tere', 'apna', 'apni', 'apne', 'uska', 'uski', 'uske', 'unka', 'unki', 'wo', 'mai', 'nhi',
  'saath', 'rahe', 'rha', 'rhi', 'gaya', 'gayi', 'gaye', 'karta', 'karti', 'karte', 'karu', 'karun', 'sakta', 'sakti', 'chahiye', 'lagta', 'lagti', 'liye',
  'aaj', 'kal', 'abhi', 'phir', 'baad', 'saal', 'roz', 'sab', 'koi', 'agar', 'kyunki', 'jaise', 'kahan', 'kaun', 'matlab', 'zyada', 'accha', 'acha', 'theek',
  'ghar', 'maa', 'bhai', 'behen', 'dost', 'yaar', 'pyaar', 'shaadi', 'paise', 'paisa', 'naukri', 'kaam', 'baat', 'gussa', 'dukh', 'thak', 'akela', 'akeli', 'pareshan',
])

export function detectLanguage(text: string): Lang {
  let best: Lang = 'en'
  let bestCount = 0
  for (const [re, lang] of SCRIPTS) {
    const n = text.match(re)?.length ?? 0
    if (n > bestCount) { best = lang; bestCount = n }
  }
  const letters = text.replace(/[\s\d.,!?;:'"()\-–—।॥]/g, '').length || 1
  if (bestCount / letters > 0.3) return best

  const words = text.toLowerCase().match(/[a-z]+/g) ?? []
  const found = words.filter((w) => HINGLISH_WORDS.has(w))
  // "main" and "hum" are English words too, and Karna is a person people ask about: alone they prove nothing.
  const hits = found.some((w) => w !== 'main' && w !== 'hum' && w !== 'karna') ? found.length : 0
  if (words.length >= 3 && hits / words.length >= 0.2) return 'hinglish'
  if (words.length === 2 && hits === 2) return 'hinglish'
  return 'en'
}

/** BCP-47 locale used by Indian TTS voices. Hinglish is read best by an en-IN voice. */
export function ttsLocale(lang: Lang): string {
  return lang === 'en' || lang === 'hinglish' ? 'en-IN' : `${lang}-IN`
}
