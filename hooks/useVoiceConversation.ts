'use client'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { endOfTurnMs, isEcho, isUnfinished, takesTheFloor } from '@/lib/voice/turns'

// Hands-free voice conversation for avatar mode: listen → (pause) → send → Kanha speaks →
// listen again. No text box and no send button. Uses the browser's own speech recognition
// (the same one the mic button in text mode uses), so there is no extra server cost.
//
// Interrupting: tapping the orb always works. Where the browser can give the recogniser an
// echo-cancelled microphone (Chrome and Edge on a computer), the mic also stays open while Kanha
// speaks and simply talking stops him. Elsewhere it is closed while he speaks, because it would
// hear him: phone browsers can't do this, and Android lets only one thing use the mic at a time.
// The mic is closed while a reply is being thought up.

export type VoiceState = 'off' | 'listening' | 'thinking' | 'speaking' | 'unsupported' | 'denied'

/** Empty listening sessions in a row before pausing (saves battery; Android beeps on each restart). */
export const MAX_EMPTY_SESSIONS = 4
/** Settle time after Kanha stops speaking, so the tail of the audio isn't picked up. */
const AFTER_SPEECH_MS = 250
/** If a reply finishes but no voice ever plays (voice failed), listen again after this. */
const NO_VOICE_TIMEOUT_MS = 4000
/** His own voice recognised this many times: the echo canceller isn't coping, so back to tapping. */
export const MAX_ECHOES = 3

type Recognition = SpeechRecognition

/**
 * Can the recogniser listen to a microphone track we choose (and so an echo-cancelled one)? There
 * is no direct test: `start(track)` ignores the track where it isn't supported. Desktop Chromium has
 * had it since 135, and `processLocally` since 139; Chrome on Android has neither working.
 */
export function canTalkOver(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition
  return Boolean(SR && 'processLocally' in SR.prototype && navigator.mediaDevices?.getUserMedia)
    && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
}

export function recognitionLang(lang: string, navLang: string): string {
  if (lang === 'hi') return 'hi-IN'
  return /-IN$/i.test(navLang) ? navLang : 'en-IN'
}

export function useVoiceConversation({
  lang, loading, onUtterance, onInterrupt, autoStart = true,
}: {
  lang: string
  loading: boolean
  onUtterance: (text: string) => void
  onInterrupt?: () => void
  autoStart?: boolean
}) {
  const [state, setState] = useState<VoiceState>('off')
  const [heard, setHeard] = useState('')
  /** Whether speaking (not only tapping) interrupts him right now. */
  const [talkOver, setTalkOver] = useState(false)

  const activeRef = useRef(autoStart)
  const loadingRef = useRef(loading)
  const speakingRef = useRef(false)
  const awaitingReplyRef = useRef(false)
  const spokeRef = useRef(false)
  const recRef = useRef<Recognition | null>(null)
  const finalRef = useRef('')
  const interimRef = useRef('')
  const silenceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const emptySessions = useRef(0)
  const blockedRef = useRef<VoiceState | null>(null)
  const talkOverRef = useRef(false)
  const micRef = useRef<MediaStream | null>(null)
  const openingMic = useRef(false)
  const closedRef = useRef(false)
  // What he has said lately, to tell his echo from the person.
  const spokenRef = useRef<string[]>([])
  const echoes = useRef(0)
  // He was interrupted while his reply was still being written: listen anyway.
  const interruptedRef = useRef(false)
  const onUtteranceRef = useRef(onUtterance)
  const onInterruptRef = useRef(onInterrupt)
  const langRef = useRef(lang)
  useLayoutEffect(() => {
    onUtteranceRef.current = onUtterance
    onInterruptRef.current = onInterrupt
    langRef.current = lang
  })

  const clearTimer = (t: React.RefObject<ReturnType<typeof setTimeout> | null>) => {
    if (t.current) { clearTimeout(t.current); t.current = null }
  }

  const stopRecognition = useCallback(() => {
    clearTimer(silenceTimer)
    const r = recRef.current
    recRef.current = null
    if (r) {
      r.onresult = null; r.onend = null; r.onerror = null
      try { r.abort() } catch { /* already stopped */ }
    }
  }, [])

  const releaseMic = useCallback(() => {
    micRef.current?.getTracks().forEach((t) => t.stop())
    micRef.current = null
  }, [])

  const giveUpTalkOver = useCallback(() => {
    talkOverRef.current = false
    setTalkOver(false)
    stopRecognition()
    releaseMic()
  }, [stopRecognition, releaseMic])

  const heardSoFar = () => `${finalRef.current} ${interimRef.current}`.replace(/\s+/g, ' ').trim()
  const clearHeard = useCallback(() => {
    finalRef.current = ''
    interimRef.current = ''
    setHeard('')
  }, [])

  // The one place that decides what the mic should be doing right now.
  const decideRef = useRef<() => void>(() => {})
  /** Start listening again without losing the words so far. */
  const relistenRef = useRef<() => void>(() => {})

  const finishTurn = useCallback(() => {
    const text = heardSoFar()
    stopRecognition()
    clearHeard()
    if (text) {
      emptySessions.current = 0
      interruptedRef.current = false
      awaitingReplyRef.current = true
      spokeRef.current = false
      setState('thinking')
      onUtteranceRef.current(text)
    } else {
      decideRef.current()
    }
  }, [stopRecognition, clearHeard])

  const waitForEnd = useCallback(() => {
    clearTimer(silenceTimer)
    silenceTimer.current = setTimeout(finishTurn, endOfTurnMs(heardSoFar(), !interimRef.current.trim()))
  }, [finishTurn])

  /** Stop him and give the person the floor. */
  const interrupt = useCallback(() => {
    awaitingReplyRef.current = false
    speakingRef.current = false
    interruptedRef.current = true
    activeRef.current = true
    emptySessions.current = 0
    onInterruptRef.current?.()
    // Stopping his voice announces itself, which would schedule another decision.
    clearTimer(settleTimer)
  }, [])

  const startRecognition = useCallback((keepWords = false) => {
    if (recRef.current) return
    const SR = typeof window === 'undefined' ? undefined : (window.SpeechRecognition ?? window.webkitSpeechRecognition)
    if (!SR) { blockedRef.current = 'unsupported'; setState('unsupported'); return }
    if (talkOverRef.current && !micRef.current) {
      if (openingMic.current) return
      openingMic.current = true
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        .then((stream) => {
          if (closedRef.current || !activeRef.current) stream.getTracks().forEach((t) => t.stop())
          else micRef.current = stream
        })
        // No such microphone, or refused: the recogniser asks for itself and reports a refusal.
        .catch(() => { talkOverRef.current = false; setTalkOver(false) })
        .finally(() => { openingMic.current = false; if (!closedRef.current) decideRef.current() })
      return
    }
    const track = micRef.current?.getAudioTracks()[0]
    const r = new SR()
    r.continuous = true
    r.interimResults = true
    r.lang = recognitionLang(langRef.current, typeof navigator !== 'undefined' ? navigator.language : '')
    if (!keepWords) clearHeard()
    r.onresult = (e: SpeechRecognitionEvent) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalRef.current += ` ${e.results[i][0].transcript}`
        else interim += e.results[i][0].transcript
      }
      interimRef.current = interim
      if (speakingRef.current) {
        const spoken = spokenRef.current.join(' ')
        if (!takesTheFloor(heardSoFar(), spoken)) {
          // His echo, or someone nodding along. Forget it once the recogniser has settled it.
          if (finalRef.current && !interim) {
            const echo = isEcho(finalRef.current, spoken)
            clearHeard()
            if (echo && ++echoes.current >= MAX_ECHOES) giveUpTalkOver()
          }
          return
        }
        interrupt()
        setState('listening')
      }
      setHeard(heardSoFar())
      waitForEnd()
    }
    r.onerror = (e: SpeechRecognitionErrorEvent) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        blockedRef.current = 'denied'
        activeRef.current = false
        stopRecognition()
        setState('denied')
      }
      // no-speech / network / aborted: onend follows and handles it.
    }
    r.onend = () => {
      if (recRef.current !== r) return
      recRef.current = null
      if (speakingRef.current) {
        // Sessions time out while he talks; that isn't the person falling silent.
        clearHeard()
        settleTimer.current = setTimeout(() => decideRef.current(), 250)
        return
      }
      // The browser ended the session (phones do after a short silence).
      const text = heardSoFar()
      if (text) {
        // "…because": keep what was said and listen on. The turn's own timer still ends it.
        if (isUnfinished(text) && silenceTimer.current) { relistenRef.current(); return }
        finishTurn()
        return
      }
      emptySessions.current += 1
      if (emptySessions.current >= MAX_EMPTY_SESSIONS) {
        activeRef.current = false
        setState('off')
        return
      }
      settleTimer.current = setTimeout(() => decideRef.current(), 250)
    }
    recRef.current = r
    try {
      if (track) (r as unknown as { start: (t: MediaStreamTrack) => void }).start(track)
      else r.start()
      setState(speakingRef.current ? 'speaking' : 'listening')
    } catch {
      recRef.current = null
      activeRef.current = false
      setState('off')
    }
  }, [clearHeard, finishTurn, giveUpTalkOver, interrupt, stopRecognition, waitForEnd])

  const decide = useCallback(() => {
    clearTimer(settleTimer)
    if (blockedRef.current) { stopRecognition(); releaseMic(); setState(blockedRef.current); return }
    if (!activeRef.current) { stopRecognition(); releaseMic(); setState('off'); return }
    if (speakingRef.current) {
      setState('speaking')
      if (talkOverRef.current) startRecognition()
      else stopRecognition()
      return
    }
    if (!interruptedRef.current && (loadingRef.current || awaitingReplyRef.current)) { stopRecognition(); setState('thinking'); return }
    // Already open because he could be interrupted: carry straight on.
    if (recRef.current) { setState('listening'); return }
    startRecognition()
  }, [releaseMic, startRecognition, stopRecognition])
  useLayoutEffect(() => {
    decideRef.current = decide
    relistenRef.current = () => startRecognition(true)
  }, [decide, startRecognition])

  // Kanha's voice starting and stopping (announced by useTTS).
  useEffect(() => {
    const onSpeaking = (e: Event) => {
      const on = Boolean((e as CustomEvent).detail)
      const was = speakingRef.current
      speakingRef.current = on
      if (on) {
        spokeRef.current = true
        interruptedRef.current = false
        decideRef.current()
        return
      }
      if (spokeRef.current) awaitingReplyRef.current = false
      if (was && recRef.current) {
        // Words caught as he finished: the start of an answer, or the tail of his own voice.
        const text = heardSoFar()
        if (text && !isEcho(text, spokenRef.current.join(' '))) { setHeard(text); waitForEnd() } else clearHeard()
      }
      clearTimer(settleTimer)
      settleTimer.current = setTimeout(() => decideRef.current(), AFTER_SPEECH_MS)
    }
    const onCaption = (e: Event) => {
      const text = String((e as CustomEvent).detail ?? '')
      if (text) spokenRef.current = [...spokenRef.current.slice(-2), text]
    }
    window.addEventListener('kanha:speaking', onSpeaking)
    window.addEventListener('kanha:caption', onCaption)
    return () => {
      window.removeEventListener('kanha:speaking', onSpeaking)
      window.removeEventListener('kanha:caption', onCaption)
    }
  }, [clearHeard, waitForEnd])

  // The reply being written.
  useEffect(() => {
    loadingRef.current = loading
    // Interrupted: the person has the floor, whatever the old reply is doing.
    if (interruptedRef.current) return
    if (loading) { decideRef.current(); return }
    // Reply written. Its last sentences may still be on their way to the voice, so keep the
    // mic closed until the voice has played and finished; if no voice comes (voice off or
    // failed), listen again after a few seconds rather than waiting forever.
    if (!speakingRef.current && (awaitingReplyRef.current || spokeRef.current)) {
      awaitingReplyRef.current = true
      spokeRef.current = false
      clearTimer(settleTimer)
      settleTimer.current = setTimeout(() => {
        if (!spokeRef.current) awaitingReplyRef.current = false
        decideRef.current()
      }, NO_VOICE_TIMEOUT_MS)
    }
  }, [loading])

  // Start (or not) on open; always release the mic on close.
  useEffect(() => {
    const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition
    if (!SR) blockedRef.current = 'unsupported'
    closedRef.current = false
    talkOverRef.current = canTalkOver()
    const t = setTimeout(() => { setTalkOver(talkOverRef.current); decideRef.current() }, 0)
    return () => {
      closedRef.current = true
      clearTimeout(t)
      clearTimer(settleTimer)
      stopRecognition()
      releaseMic()
    }
  }, [stopRecognition, releaseMic])

  /** The orb: interrupt Kanha, send what you've said, pause, or start listening. */
  const tap = useCallback(() => {
    if (blockedRef.current) return
    if (speakingRef.current) {
      interrupt()
      clearHeard()
      decideRef.current()
      return
    }
    if (recRef.current) {
      if (heardSoFar()) finishTurn()
      else { activeRef.current = false; decideRef.current() }
      return
    }
    if (!interruptedRef.current && (loadingRef.current || awaitingReplyRef.current)) return
    activeRef.current = true
    emptySessions.current = 0
    decideRef.current()
  }, [clearHeard, finishTurn, interrupt])

  /** Pause or resume listening without sending (e.g. while typing instead). */
  const setActive = useCallback((on: boolean) => {
    activeRef.current = on
    if (on) emptySessions.current = 0
    decideRef.current()
  }, [])

  return { state, heard, talkOver, tap, setActive }
}
