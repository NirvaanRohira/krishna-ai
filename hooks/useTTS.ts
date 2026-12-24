'use client'
import { useState, useCallback, useLayoutEffect, useRef, useEffect } from 'react'

// Short phrases ("Hmm...", "Let me reflect on this...", greetings) repeat constantly.
// Cache their audio in memory so each is synthesised once per page load, not once per
// message — the thinking phrase alone used to cost a TTS call on almost every turn.
const PHRASE_CACHE_MAX_CHARS = 120
const PHRASE_CACHE_MAX_ENTRIES = 40

/** Lets other audio (the ambient drone) step back while Kanha speaks. */
function announceSpeaking(on: boolean) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('kanha:speaking', { detail: on }))
}

/** The sentence being spoken right now, for live captions in avatar mode ('' when he stops). */
function announceCaption(text: string) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('kanha:caption', { detail: text }))
}

/** A sentence to say. Its audio is fetched while the one before it plays, so there is no gap. */
type Line = { text: string; audio?: Promise<Blob | null> }

export function useTTS({ defaultEnabled = true }: { defaultEnabled?: boolean } = {}) {
  const [enabled, setEnabled] = useState(defaultEnabled)
  const enabledRef = useRef(defaultEnabled)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const queueRef = useRef<Line[]>([])
  // Cancels audio still being fetched when he is stopped.
  const fetchingRef = useRef<AbortController | null>(null)
  const processingRef = useRef(false)
  // Bumped on every stop(). Any in-flight processNext whose captured generation no longer
  // matches must bail before constructing/playing audio — otherwise a stale sentence plays
  // over the new response, and a second processNext chain overlaps the first (bug 3).
  const generationRef = useRef(0)
  // The object URL currently owned by audioRef. stop() sets audio.src = '' which suppresses
  // onended/onerror, so their revoke never runs — we revoke this directly instead (bug 5).
  const currentUrlRef = useRef<string | null>(null)
  const phraseCacheRef = useRef(new Map<string, Blob>())

  // One AudioContext for the page's lifetime (browsers cap how many can exist, and the
  // old code created a fresh one on every send). It is unlocked on a user gesture and,
  // when analysis is on, playback is routed through an AnalyserNode that drives the
  // avatar's lip-sync.
  const ctxRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const analyseRef = useRef(false)

  const toggle = useCallback(() => {
    setEnabled(e => { enabledRef.current = !e; return !e })
  }, [])

  const setEnabledExplicit = useCallback((on: boolean) => {
    enabledRef.current = on
    setEnabled(on)
  }, [])

  const stop = useCallback(() => {
    announceSpeaking(false)
    announceCaption('')
    generationRef.current++
    queueRef.current = []
    fetchingRef.current?.abort()
    fetchingRef.current = null
    processingRef.current = false
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ''
      audioRef.current = null
    }
    if (currentUrlRef.current) {
      URL.revokeObjectURL(currentUrlRef.current)
      currentUrlRef.current = null
    }
  }, [])

  // Leaving the chat (e.g. tapping Plans) must silence Kanha: client-side navigation
  // unmounts the page but would otherwise keep the audio element playing.
  useEffect(() => () => {
    stop()
    ctxRef.current?.close().catch(() => {})
    ctxRef.current = null
    analyserRef.current = null
  }, [stop])

  const getContext = useCallback((): AudioContext | null => {
    if (ctxRef.current) return ctxRef.current
    if (typeof window === 'undefined') return null
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    ctxRef.current = new AudioCtx()
    return ctxRef.current
  }, [])

  /** The analyser feeding lip-sync, or null when analysis is off / unsupported. */
  const getAnalyser = useCallback((): AnalyserNode | null => {
    if (!analyseRef.current) return null
    const ctx = getContext()
    if (!ctx) return null
    if (!analyserRef.current) {
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      analyser.smoothingTimeConstant = 0.5
      analyser.connect(ctx.destination)
      analyserRef.current = analyser
    }
    return analyserRef.current
  }, [getContext])

  /** Route TTS playback through the analyser (avatar mode) or play it directly. */
  const setAnalyse = useCallback((on: boolean) => {
    analyseRef.current = on
  }, [])

  const attachToAnalyser = useCallback((audio: HTMLAudioElement) => {
    const analyser = getAnalyser()
    const ctx = ctxRef.current
    if (!analyser || !ctx) return
    try {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      ctx.createMediaElementSource(audio).connect(analyser)
    } catch { /* element already attached / unsupported — plays without lip-sync */ }
  }, [getAnalyser])

  /** The audio for a sentence, or null if it can't be had (that sentence is then skipped). */
  const fetchAudio = useCallback(async (text: string): Promise<Blob | null> => {
    const cache = phraseCacheRef.current
    const cached = cache.get(text)
    if (cached) return cached
    const ctrl = (fetchingRef.current ??= new AbortController())
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, lang: document.documentElement.lang === 'hi' ? 'hi' : 'en' }),
        signal: ctrl.signal,
      })
      if (!res.ok) return null
      const blob = await res.blob()
      if (text.length <= PHRASE_CACHE_MAX_CHARS) {
        if (cache.size >= PHRASE_CACHE_MAX_ENTRIES) {
          const oldest = cache.keys().next().value
          if (oldest !== undefined) cache.delete(oldest)
        }
        cache.set(text, blob)
      }
      return blob
    } catch {
      return null
    }
  }, [])

  /** Fetch only the next sentence early: speech is paid for, and he may be interrupted. */
  const prefetchNext = useCallback(() => {
    const next = queueRef.current[0]
    if (next && enabledRef.current) next.audio ??= fetchAudio(next.text)
  }, [fetchAudio])

  // processNext re-schedules itself from audio callbacks. Recursion goes through a ref
  // (React 19 forbids a callback reading its own binding before declaration).
  const processNextRef = useRef<() => void>(() => {})

  const processNext = useCallback(async () => {
    if (!enabledRef.current || queueRef.current.length === 0) {
      processingRef.current = false
      announceSpeaking(false)
      return
    }
    processingRef.current = true
    const gen = generationRef.current
    const line = queueRef.current.shift()!
    const { text } = line
    try {
      const blob = await (line.audio ?? fetchAudio(text))
      // A stop() during the fetch invalidates this generation — drop the stale result.
      if (gen !== generationRef.current) return
      if (!blob || !enabledRef.current) { processNextRef.current(); return }
      const url = URL.createObjectURL(blob)
      currentUrlRef.current = url
      const audio = new Audio(url)
      audioRef.current = audio
      attachToAnalyser(audio)
      const release = () => {
        URL.revokeObjectURL(url)
        if (currentUrlRef.current === url) currentUrlRef.current = null
      }
      audio.onended = () => { release(); processNextRef.current() }
      audio.onerror = () => { release(); processNextRef.current() }
      // play() can reject (autoplay policy) — recover the queue instead of stalling (bug 4).
      audio.play().then(() => {
        if (gen !== generationRef.current) return
        announceSpeaking(true)
        announceCaption(text)
        prefetchNext()
      }).catch(() => {
        release()
        // Stopped before it began: whatever is queued now belongs to a newer reply.
        if (gen === generationRef.current) processNextRef.current()
      })
    } catch {
      if (gen !== generationRef.current) return
      processNextRef.current()
    }
  }, [attachToAnalyser, fetchAudio, prefetchNext])
  useLayoutEffect(() => { processNextRef.current = processNext }, [processNext])

  // Unlock audio (iOS Safari) — call during a user gesture (e.g. send button).
  const unlockAudio = useCallback(() => {
    const ctx = getContext()
    if (!ctx) return
    try {
      const buf = ctx.createBuffer(1, 1, 22050)
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.connect(ctx.destination)
      src.start(0)
    } catch { /* ignore */ }
    ctx.resume().catch(() => {})
  }, [getContext])

  // Enqueue a sentence — starts playing immediately if idle
  const enqueue = useCallback((text: string) => {
    if (!enabledRef.current || !text.trim()) return
    queueRef.current.push({ text: text.trim() })
    if (!processingRef.current) processNext()
    else prefetchNext()
  }, [processNext, prefetchNext])

  // speak: stop current, replace queue (used for non-streaming fallback)
  const speak = useCallback((text: string) => {
    stop()
    enqueue(text)
  }, [stop, enqueue])

  return {
    speak, enqueue, stop, toggle, enabled, unlockAudio,
    setEnabled: setEnabledExplicit, setAnalyse, getAnalyser,
  }
}
