import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useVoiceConversation, canTalkOver, MAX_ECHOES, MAX_EMPTY_SESSIONS, recognitionLang } from '@/hooks/useVoiceConversation'
import { SETTLED_MS, UNFINISHED_MS, UNSETTLED_MS } from '@/lib/voice/turns'

// A stand-in for the browser's speech recogniser that the test drives by hand.
class FakeRecognition {
  static instances: FakeRecognition[] = []
  continuous = false
  interimResults = false
  lang = ''
  onresult: ((e: unknown) => void) | null = null
  onend: (() => void) | null = null
  onerror: ((e: unknown) => void) | null = null
  started = false
  aborted = false
  constructor() { FakeRecognition.instances.push(this) }
  track: unknown = undefined
  start(track?: unknown) { this.started = true; this.track = track }
  stop() { this.onend?.() }
  abort() { this.aborted = true }
  say(text: string, isFinal: boolean) {
    const result = Object.assign([{ transcript: text, confidence: 1 }], { isFinal })
    this.onresult?.({ resultIndex: 0, results: [result] })
  }
  end() { this.onend?.() }
}
const live = () => FakeRecognition.instances.filter((r) => r.started && !r.aborted).at(-1)
const speaking = (on: boolean) => act(() => { window.dispatchEvent(new CustomEvent('kanha:speaking', { detail: on })) })

beforeEach(() => {
  vi.useFakeTimers()
  FakeRecognition.instances = []
  ;(window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRecognition
})
afterEach(() => {
  vi.useRealTimers()
  delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
})

function setup(loading = false) {
  const onUtterance = vi.fn()
  const onInterrupt = vi.fn()
  const hook = renderHook((p: { loading: boolean }) => useVoiceConversation({ lang: 'en', loading: p.loading, onUtterance, onInterrupt }), { initialProps: { loading } })
  act(() => { vi.advanceTimersByTime(1) })
  return { ...hook, onUtterance, onInterrupt }
}

describe('voice conversation', () => {
  it('listens as soon as it opens, and sends the turn after a pause, with no button', () => {
    const { result, onUtterance } = setup()
    expect(result.current.state).toBe('listening')
    act(() => { live()!.say('I feel lost', true) })
    act(() => { live()!.say(' at work', false) })
    expect(result.current.heard).toBe('I feel lost at work')
    act(() => { vi.advanceTimersByTime(UNSETTLED_MS - 100) })
    expect(onUtterance).not.toHaveBeenCalled() // a reflective pause isn't the end yet
    act(() => { vi.advanceTimersByTime(200) })
    expect(onUtterance).toHaveBeenCalledWith('I feel lost at work')
    expect(result.current.state).toBe('thinking')
    expect(live()).toBeUndefined() // the mic is closed while he answers
  })

  it('keeps the mic closed while Kanha speaks, then listens again', () => {
    const { result, rerender } = setup()
    act(() => { live()!.say('hello', true) })
    act(() => { vi.advanceTimersByTime(SETTLED_MS + 10) })
    rerender({ loading: true })
    speaking(true)
    expect(result.current.state).toBe('speaking')
    expect(live()).toBeUndefined()
    rerender({ loading: false })
    speaking(false)
    act(() => { vi.advanceTimersByTime(700) })
    expect(result.current.state).toBe('listening')
    expect(live()).toBeDefined()
  })

  it('tapping while he speaks interrupts him and listens', () => {
    const { result, onInterrupt } = setup()
    speaking(true)
    act(() => { result.current.tap() })
    expect(onInterrupt).toHaveBeenCalled()
    expect(result.current.state).toBe('listening')
  })

  it('tapping while listening sends what was said, or pauses if nothing was', () => {
    const { result, onUtterance } = setup()
    act(() => { result.current.tap() })
    expect(result.current.state).toBe('off')
    act(() => { result.current.tap() })
    expect(result.current.state).toBe('listening')
    act(() => { live()!.say('one thing', false) })
    act(() => { result.current.tap() })
    expect(onUtterance).toHaveBeenCalledWith('one thing')
  })

  it('pauses after several silent sessions instead of listening forever', () => {
    const { result } = setup()
    for (let i = 0; i < MAX_EMPTY_SESSIONS; i++) {
      act(() => { live()!.end() })
      act(() => { vi.advanceTimersByTime(300) })
    }
    expect(result.current.state).toBe('off')
  })

  it('falls back to typing where voice is unavailable or the mic is refused', () => {
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    const a = setup()
    expect(a.result.current.state).toBe('unsupported')
    a.unmount()
    ;(window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRecognition
    const b = setup()
    act(() => { live()!.onerror?.({ error: 'not-allowed' }) })
    expect(b.result.current.state).toBe('denied')
  })

  it('a reply with no voice (voice failed) still hands the turn back', () => {
    const { result, rerender } = setup()
    act(() => { live()!.say('hello', true) })
    act(() => { vi.advanceTimersByTime(SETTLED_MS + 10) })
    rerender({ loading: true })
    rerender({ loading: false })
    expect(result.current.state).toBe('thinking')
    act(() => { vi.advanceTimersByTime(4100) })
    expect(result.current.state).toBe('listening')
  })

  it('recognises Hindi when the interface is Hindi, Indian English otherwise', () => {
    expect(recognitionLang('hi', 'en-US')).toBe('hi-IN')
    expect(recognitionLang('en', 'en-US')).toBe('en-IN')
    expect(recognitionLang('en', 'ta-IN')).toBe('ta-IN')
  })

  it('waits for the rest of "…because", even when the phone ends the session there', () => {
    const { result, onUtterance } = setup()
    act(() => { live()!.say('I cannot sleep because', true) })
    act(() => { live()!.end() }) // phones close the session after a short silence
    expect(onUtterance).not.toHaveBeenCalled()
    act(() => { live()!.say('of him', true) })
    expect(result.current.heard).toBe('I cannot sleep because of him')
    act(() => { vi.advanceTimersByTime(SETTLED_MS + 10) })
    expect(onUtterance).toHaveBeenCalledWith('I cannot sleep because of him')
  })

  it('answers anyway if nothing follows "…because"', () => {
    const { onUtterance } = setup()
    act(() => { live()!.say('because', true) })
    act(() => { vi.advanceTimersByTime(UNFINISHED_MS + 10) })
    expect(onUtterance).toHaveBeenCalledWith('because')
  })
})

describe('talking over Kanha (an echo-cancelled mic for the recogniser)', () => {
  const stop = vi.fn()
  const track = { stop }
  let getUserMedia: ReturnType<typeof vi.fn>
  const caption = (text: string) => act(() => { window.dispatchEvent(new CustomEvent('kanha:caption', { detail: text })) })

  beforeEach(() => {
    stop.mockClear()
    getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [track], getAudioTracks: () => [track] })
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
    ;(FakeRecognition.prototype as unknown as { processLocally: boolean }).processLocally = false
  })
  afterEach(() => {
    delete (FakeRecognition.prototype as unknown as { processLocally?: boolean }).processLocally
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
    vi.restoreAllMocks()
  })

  async function open() {
    const h = setup()
    await act(async () => { await vi.advanceTimersByTimeAsync(1) })
    return h
  }
  /** He is speaking, with the mic open. */
  async function whileHeSpeaks() {
    const h = await open()
    act(() => { live()!.say('hello there', true) })
    act(() => { vi.advanceTimersByTime(SETTLED_MS + 10) })
    h.rerender({ loading: true })
    speaking(true)
    caption('You carried your father for months.')
    h.onUtterance.mockClear()
    return h
  }

  it('listens through an echo-cancelled microphone, and lets it go on closing', async () => {
    const h = await open()
    expect(h.result.current.talkOver).toBe(true)
    expect(getUserMedia.mock.calls[0][0].audio.echoCancellation).toBe(true)
    expect(live()!.track).toBe(track)
    h.unmount()
    expect(stop).toHaveBeenCalled()
  })

  it('stops him when someone talks, keeps those words, and sends them though the old reply is still being written', async () => {
    const { result, onInterrupt, onUtterance } = await whileHeSpeaks()
    expect(result.current.state).toBe('speaking')
    act(() => { live()!.say('but he never', false) })
    expect(onInterrupt).toHaveBeenCalledTimes(1)
    expect(result.current.state).toBe('listening')
    speaking(false) // his voice stopping, as useTTS announces it
    act(() => { vi.advanceTimersByTime(300) })
    expect(result.current.state).toBe('listening')
    act(() => { live()!.say('but he never said sorry', true) })
    act(() => { vi.advanceTimersByTime(SETTLED_MS + 10) })
    expect(onUtterance).toHaveBeenCalledWith('but he never said sorry')
    expect(result.current.state).toBe('thinking')
  })

  it('is not stopped by his own echo or by "haan", and gives up on talking over if the echo keeps coming', async () => {
    const { result, onInterrupt, onUtterance } = await whileHeSpeaks()
    act(() => { live()!.say('haan', true) })
    for (let i = 0; i < MAX_ECHOES; i++) act(() => { live()!.say('carried your father', true) })
    expect(onInterrupt).not.toHaveBeenCalled()
    expect(result.current.state).toBe('speaking')
    expect(result.current.talkOver).toBe(false)
    expect(live()).toBeUndefined()
    expect(stop).toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(5000) })
    expect(onUtterance).not.toHaveBeenCalled()
  })

  it('carries straight on listening when he finishes, without his last words', async () => {
    const { result, rerender, onUtterance } = await whileHeSpeaks()
    rerender({ loading: false })
    act(() => { live()!.say('for months', false) })
    speaking(false)
    act(() => { vi.advanceTimersByTime(300) })
    expect(result.current.state).toBe('listening')
    expect(result.current.heard).toBe('')
    act(() => { live()!.say('thank you', true) })
    act(() => { vi.advanceTimersByTime(SETTLED_MS + 10) })
    expect(onUtterance).toHaveBeenCalledWith('thank you')
  })

  it('a session that times out while he talks is reopened, not counted as silence', async () => {
    const { result } = await whileHeSpeaks()
    for (let i = 0; i < MAX_EMPTY_SESSIONS + 1; i++) {
      act(() => { live()!.end() })
      act(() => { vi.advanceTimersByTime(300) })
    }
    expect(result.current.state).toBe('speaking')
    expect(live()).toBeDefined()
  })

  it('falls back to tapping when that microphone cannot be had', async () => {
    getUserMedia.mockRejectedValue(new Error('NotFoundError'))
    const { result } = await open()
    expect(result.current.talkOver).toBe(false)
    expect(result.current.state).toBe('listening')
    speaking(true)
    expect(live()).toBeUndefined()
  })

  it('pausing lets go of the microphone', async () => {
    const { result } = await open()
    act(() => { result.current.tap() })
    expect(result.current.state).toBe('off')
    expect(stop).toHaveBeenCalled()
  })

  it('is not offered on phones', () => {
    expect(canTalkOver()).toBe(true)
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 16) Chrome/143 Mobile Safari/537.36')
    expect(canTalkOver()).toBe(false)
  })
})
