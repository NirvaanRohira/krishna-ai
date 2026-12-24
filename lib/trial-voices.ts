// The voices the owner can compare on the private trial page (/trial), saying the same lines.
// WaveNet costs about $4 per million characters and Chirp 3 HD about $30 (see lib/tts).
// Pitch can be lowered on WaveNet only; Google refuses it on Chirp 3 HD.

export type TrialVoice = { id: string; name: string; tier: 'standard' | 'hd'; rate: number; pitch?: number }

export const TRIAL_VOICES: TrialVoice[] = [
  { id: 'now', name: 'Wavenet-B', tier: 'standard', rate: 0.9, pitch: -3 },
  { id: 'before', name: 'Wavenet-B', tier: 'standard', rate: 0.9 },
  { id: 'wave-c', name: 'Wavenet-C', tier: 'standard', rate: 0.88 },
  { id: 'charon', name: 'Chirp3-HD-Charon', tier: 'hd', rate: 0.9 },
  { id: 'algieba', name: 'Chirp3-HD-Algieba', tier: 'hd', rate: 0.9 },
  { id: 'enceladus', name: 'Chirp3-HD-Enceladus', tier: 'hd', rate: 0.9 },
  { id: 'iapetus', name: 'Chirp3-HD-Iapetus', tier: 'hd', rate: 0.9 },
  { id: 'schedar', name: 'Chirp3-HD-Schedar', tier: 'hd', rate: 0.9 },
  { id: 'umbriel', name: 'Chirp3-HD-Umbriel', tier: 'hd', rate: 0.9 },
  { id: 'achird', name: 'Chirp3-HD-Achird', tier: 'hd', rate: 0.9 },
]

/** Fixed lines, so the route can't be used to speak anything else. */
export const TRIAL_LINES = {
  en: 'Tell me, when you plant a seed, do you dig it up each morning to see if it has grown? You water it, and you wait. Your work is the watering, my friend. The growing was never in your hands.',
  hi: 'एक बात बताओ। जब तुम बीज बोते हो, तो क्या रोज़ सुबह मिट्टी खोदकर देखते हो कि वह उगा या नहीं? तुम पानी देते हो, और रुकते हो। पानी देना तुम्हारा काम है, मित्र। उगना कभी तुम्हारे हाथ में था ही नहीं।',
} as const

export type TrialLang = keyof typeof TRIAL_LINES
