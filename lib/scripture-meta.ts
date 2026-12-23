import type { RefBook } from '@/lib/scripture-page'

// Names shown on the book's cover and chapter headings. Public, traditional titles.

export const GITA_CHAPTERS: [iast: string, english: string][] = [
  ['Arjunaviṣādayoga', "Arjuna's Despair"],
  ['Sāṅkhyayoga', 'The Path of Knowledge'],
  ['Karmayoga', 'The Path of Action'],
  ['Jñānakarmasaṃnyāsayoga', 'Knowledge and Renunciation of Action'],
  ['Karmasaṃnyāsayoga', 'Renunciation of Action'],
  ['Dhyānayoga', 'The Path of Meditation'],
  ['Jñānavijñānayoga', 'Knowledge and Realisation'],
  ['Akṣarabrahmayoga', 'The Imperishable'],
  ['Rājavidyārājaguhyayoga', 'The Royal Secret'],
  ['Vibhūtiyoga', 'The Divine Glories'],
  ['Viśvarūpadarśanayoga', 'The Vision of the Universal Form'],
  ['Bhaktiyoga', 'The Path of Devotion'],
  ['Kṣetrakṣetrajñavibhāgayoga', 'The Field and its Knower'],
  ['Guṇatrayavibhāgayoga', 'The Three Qualities'],
  ['Puruṣottamayoga', 'The Supreme Person'],
  ['Daivāsurasaṃpadvibhāgayoga', 'The Divine and the Demonic'],
  ['Śraddhātrayavibhāgayoga', 'The Three Kinds of Faith'],
  ['Mokṣasaṃnyāsayoga', 'Liberation through Renunciation'],
]

export type BookKind = RefBook

export const BOOK_TITLES: Record<BookKind, { devanagari: string; latin: string }> = {
  gita: { devanagari: 'श्रीमद्भगवद्गीता', latin: 'Bhagavad Gita' },
  bhagavatam: { devanagari: 'श्रीमद्भागवतम्', latin: 'Srimad Bhagavatam' },
  yoga: { devanagari: 'योगसूत्र', latin: 'Yoga Sutras' },
  katha: { devanagari: 'कठोपनिषद्', latin: 'Katha Upanishad' },
  isha: { devanagari: 'ईशोपनिषद्', latin: 'Isha Upanishad' },
  kena: { devanagari: 'केनोपनिषद्', latin: 'Kena Upanishad' },
  mundaka: { devanagari: 'मुण्डकोपनिषद्', latin: 'Mundaka Upanishad' },
  prashna: { devanagari: 'प्रश्नोपनिषद्', latin: 'Prashna Upanishad' },
  mandukya: { devanagari: 'माण्डूक्योपनिषद्', latin: 'Mandukya Upanishad' },
  taittiriya: { devanagari: 'तैत्तिरीयोपनिषद्', latin: 'Taittiriya Upanishad' },
  aitareya: { devanagari: 'ऐतरेयोपनिषद्', latin: 'Aitareya Upanishad' },
  other: { devanagari: 'शास्त्र', latin: 'The Teachings' },
}
