import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const synthesize = vi.fn()
vi.mock('@/lib/tts', () => ({ synthesize: (...a: unknown[]) => synthesize(...a) }))

import { POST } from '@/app/api/trial/voice/route'
import { __resetRateLimitStore } from '@/lib/rateLimit'
import { TRIAL_LINES } from '@/lib/trial-voices'

const KEY = 'k'.repeat(43)
const post = (body: unknown, key = KEY) => POST(new Request('http://localhost/api/trial/voice', { method: 'POST', body: JSON.stringify(body), headers: { 'x-trial-key': key } }))

beforeEach(() => {
  __resetRateLimitStore()
  vi.stubEnv('TRIAL_KEY', KEY)
  vi.stubEnv('TRIAL_ENDS', new Date(Date.now() + 86_400_000).toISOString())
  synthesize.mockReset().mockResolvedValue({ audio: Buffer.from('mp3'), contentType: 'audio/mpeg' })
})
afterEach(() => vi.unstubAllEnvs())

describe('/api/trial/voice', () => {
  it('does not exist without the right key', async () => {
    expect((await post({ voice: 'now', lang: 'en' }, 'wrong')).status).toBe(404)
    expect(synthesize).not.toHaveBeenCalled()
  })

  it('speaks only the fixed lines in the listed voices', async () => {
    const res = await post({ voice: 'deep', lang: 'hi', text: 'read this instead' })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('audio/mpeg')
    expect(synthesize).toHaveBeenCalledWith(TRIAL_LINES.hi, { voice: { name: 'hi-IN-Wavenet-B', rate: 0.88, pitch: -3 } })
    for (const bad of [{ voice: 'nope', lang: 'en' }, { voice: 'now', lang: 'fr' }, { voice: 'now' }, null]) expect((await post(bad)).status).toBe(400)
    expect(synthesize).toHaveBeenCalledTimes(1)
  })

  it('stops after 80 an hour, and never shows the provider’s error', async () => {
    synthesize.mockRejectedValueOnce(new Error('secret detail'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const failed = await post({ voice: 'now', lang: 'en' })
    expect(failed.status).toBe(502)
    expect(await failed.text()).not.toContain('secret')
    for (let i = 0; i < 79; i++) await post({ voice: 'now', lang: 'en' })
    expect((await post({ voice: 'now', lang: 'en' })).status).toBe(429)
  })
})
