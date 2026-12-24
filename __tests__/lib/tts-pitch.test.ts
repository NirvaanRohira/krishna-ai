import { afterEach, describe, expect, it, vi } from 'vitest'
import { googlePitchFor } from '@/lib/tts'

afterEach(() => vi.unstubAllEnvs())

describe('the spoken voice', () => {
  it('is lowered on WaveNet only: Google refuses a pitch on Chirp 3 HD', () => {
    expect(googlePitchFor('hi-IN-Wavenet-B')).toBe(-3)
    expect(googlePitchFor('en-IN-Chirp3-HD-Charon')).toBeUndefined()
  })
  it('can be set, and ignores nonsense', () => {
    for (const [v, want] of [['0', 0], ['-5', -5], ['-99', -20], ['low', -3], ['', -3]] as const) {
      vi.stubEnv('GOOGLE_TTS_PITCH', v)
      expect(googlePitchFor('en-IN-Wavenet-B'), v).toBe(want)
    }
  })
})
