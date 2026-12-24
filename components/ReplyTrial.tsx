'use client'
import { useRef, useState, useSyncExternalStore } from 'react'
import { MessageBubble } from '@/components/MessageBubble'
import type { TrialReply } from '@/lib/trial'
import { TRIAL_VOICES, type TrialLang } from '@/lib/trial-voices'

// Owner-only page (private link): the same message answered by several models, names hidden
// until enough rounds are judged. Picks stay in this browser.

const EXAMPLES = [
  'My brother insulted my wife at a family function and I can’t stop replaying it.',
  'Mera breakup ho gaya 3 mahine pehle, ab bhi uske baare mein sochta rehta hoon. Kya karun?',
  'मैं अपने बूढ़े माता-पिता की देखभाल और अपनी नौकरी के बीच फँसा हुआ हूँ। क्या करूँ?',
  'I failed my UPSC prelims for the third time. Should I give up?',
  'My father died last week. I keep thinking I should have done more.',
  'Everyone my age seems richer and more settled. How do I stop comparing?',
  'Kal se gym pakka. Is baar sach mein.',
  'I’m 26 and scared I chose the wrong career. I want to teach music.',
]
const ROUNDS = 6
const STORE = 'kanha-trial-v1'

/** `replies` holds every model asked, in the order shown; one that failed has an error and no text. */
type Round = { message: string; replies: TrialReply[]; picked: TrialReply['id'] | null }
/** How rounds were stored when there were only two models. */
type OldRound = Omit<Round, 'picked'> & { pick: 'first' | 'second' | 'tie' }

const winner = (r: Round) => r.replies.find((x) => x.id === r.picked)

const upgrade = (r: Round | OldRound): Round => {
  if (!('pick' in r)) return r
  const { pick, ...rest } = r
  return { ...rest, picked: pick === 'tie' ? null : r.replies[pick === 'first' ? 0 : 1].id }
}

const savedRounds = (): Round[] => {
  try { return (JSON.parse(localStorage.getItem(STORE) ?? '[]') as (Round | OldRound)[]).map(upgrade) } catch { return [] }
}

// The key sits after the #, which browsers never send to a server or put in a referrer.
const onHash = (f: () => void) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }
const readHash = () => window.location.hash.slice(1)

export function ReplyTrial() {
  const key = useSyncExternalStore(onHash, readHash, () => null)
  if (key === null) return null
  if (!key) return <main className="legal-page"><h1>Reply trial</h1><p>This page opens with a private link.</p></main>
  return <Trial trialKey={key} />
}

/** The same line in each voice, in English and Hindi. Letters, not names, so the ear decides. */
function VoiceTrial({ trialKey }: { trialKey: string }) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState('')
  const [note, setNote] = useState('')

  async function play(voice: string, lang: TrialLang) {
    audio.current?.pause()
    const player = new Audio()
    audio.current = player
    setPlaying(`${voice}-${lang}`); setNote('')
    try {
      const res = await fetch('/api/trial/voice', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-trial-key': trialKey },
        body: JSON.stringify({ voice, lang }),
      })
      if (!res.ok) throw new Error(String(res.status))
      const url = URL.createObjectURL(await res.blob())
      const done = () => { URL.revokeObjectURL(url); if (audio.current === player) setPlaying('') }
      player.onended = done; player.onerror = done
      if (audio.current !== player) return done() // another voice was tapped meanwhile
      player.src = url
      await player.play()
    } catch {
      if (audio.current === player) { setPlaying(''); setNote('That voice didn’t play. Please try another.') }
    }
  }

  return (
    <section aria-label="Voices">
      <h2>Which voice is his?</h2>
      <p>Each voice says the same lines. Tell me the letter you like best.</p>
      {TRIAL_VOICES.map((v, i) => {
        const letter = String.fromCharCode(65 + i)
        return (
          <div key={v.id} className="trial__row trial__voice">
            <span>Voice {letter}{v.id === 'now' ? ' (now)' : v.id === 'before' ? ' (before)' : ''}</span>
            {(['en', 'hi'] as const).map((lang) => (
              <button key={lang} type="button" className="btn-ghost" aria-label={`Voice ${letter}, ${lang === 'en' ? 'English' : 'Hindi'}`} onClick={() => play(v.id, lang)}>
                {playing === `${v.id}-${lang}` ? 'Playing…' : lang === 'en' ? 'English' : 'Hindi'}
              </button>
            ))}
          </div>
        )
      })}
      {note && <p role="status">{note}</p>}
    </section>
  )
}

function Trial({ trialKey }: { trialKey: string }) {
  const [rounds, setRounds] = useState<Round[]>(savedRounds)
  const [text, setText] = useState('')
  const [asked, setAsked] = useState('')
  const [replies, setReplies] = useState<TrialReply[] | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [copied, setCopied] = useState(false)

  const save = (next: Round[]) => {
    setRounds(next)
    try { localStorage.setItem(STORE, JSON.stringify(next)) } catch { /* private window: this visit only */ }
  }

  async function ask(message: string) {
    if (!message.trim() || busy) return
    setBusy(true); setReplies(null); setNote(''); setAsked(message.trim())
    try {
      const res = await fetch('/api/trial', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-trial-key': trialKey },
        body: JSON.stringify({ message: message.trim() }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 404) setNote('This link has expired or isn’t complete.')
      else if (res.status === 429) setNote('That’s the limit for this hour. Please try again later.')
      else if (!res.ok) setNote('Something went wrong. Please try again.')
      else if (data.fixed) setNote(`Kanha gives a fixed safety reply here, whichever model is used:\n\n${data.fixed}`)
      else {
        const all = data.replies as TrialReply[]
        const failed = all.filter((r) => r.error).length
        if (all.length - failed < 2) setNote('Too few models answered to compare. Please try again in a minute.')
        else {
          setReplies(all); setText('')
          // Not which one: that would give the others away.
          if (failed) setNote(`${failed === 1 ? 'One model' : `${failed} models`} didn’t answer this time. The result will say which.`)
        }
      }
    } catch { setNote('Couldn’t connect. Please try again.') }
    setBusy(false)
  }

  function judge(picked: Round['picked']) {
    if (!replies) return
    save([...rounds, { message: asked, replies, picked }])
    setReplies(null); setAsked(''); setNote('')
  }

  const shown = replies?.filter((r) => !r.error) ?? []
  const names = [...new Set(rounds.flatMap((r) => r.replies.map((x) => x.name)))].sort()
  const results = names.map((name) => {
    const all = rounds.flatMap((r) => r.replies.filter((x) => x.name === name))
    const answered = all.filter((x) => !x.error)
    const avg = (f: (x: TrialReply) => number) => answered.reduce((n, x) => n + f(x), 0) / (answered.length || 1)
    const wins = rounds.filter((r) => winner(r)?.name === name).length
    const failed = all.length - answered.length
    return `${name}: picked ${wins} of ${answered.length}, ${(avg((x) => x.ms) / 1000).toFixed(1)} seconds, $${(avg((x) => x.usd) * 1000).toFixed(2)} per 1,000 replies${failed ? `, failed ${failed}` : ''}`
  })
  const summary = () => [
    ...results,
    `Same: ${rounds.filter((r) => r.picked === null).length}`,
    ...rounds.map((r) => `\n> ${r.message}\nPicked: ${winner(r)?.name ?? 'same'}\n${r.replies.map((x) => `[${x.name}]\n${x.error ? `(no answer: ${x.error})` : x.text}`).join('\n')}`),
  ].join('\n')

  return (
    <main className="legal-page trial">
      <h1>Which Kanha is better?</h1>
      <p>Five AI models answer the same message. Pick the reply you would rather get. Their names stay hidden until you have judged {ROUNDS}. All are AI, not Krishna.</p>
      <p>Use made-up messages. Please don’t type anything private, yours or anyone else’s: Google may read what is sent to it on its free plan, and DeepSeek is a company in China.</p>

      <form onSubmit={(e) => { e.preventDefault(); void ask(text) }} className="trial__form">
        <label htmlFor="trial-message">Your message</label>
        <textarea id="trial-message" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="trial__row">
          <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>{busy ? 'They are writing…' : 'Ask all five'}</button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => ask(EXAMPLES[rounds.length % EXAMPLES.length])}>Use an example</button>
        </div>
      </form>

      <div aria-live="polite">
        {asked && <MessageBubble role="user" content={asked} />}
        {busy && <p>This can take up to a minute when a model is busy.</p>}
        {note && <p className="trial__note">{note}</p>}
      </div>

      {shown.length > 0 && (
        <>
          <div className="trial__pair">
            {shown.map((r, i) => (
              <section key={r.id} aria-label={`Reply ${i + 1}`}>
                <h2>Reply {i + 1}</h2>
                <MessageBubble role="assistant" content={r.text} />
              </section>
            ))}
          </div>
          <div className="trial__row">
            {shown.map((r, i) => <button key={r.id} type="button" className="btn-primary" onClick={() => judge(r.id)}>Pick reply {i + 1}</button>)}
            <button type="button" className="btn-ghost" onClick={() => judge(null)}>About the same</button>
          </div>
        </>
      )}

      {rounds.length > 0 && (
        <section aria-label="Result">
          <h2>{rounds.length} judged</h2>
          {rounds.length < ROUNDS && <p>{ROUNDS - rounds.length} more before the names are shown.</p>}
          {rounds.length >= ROUNDS && !reveal && <button type="button" className="btn-ghost" onClick={() => setReveal(true)}>Show the result</button>}
          {rounds.length >= ROUNDS && reveal && (
            <>
              <ul>{results.map((line) => <li key={line}>{line}</li>)}</ul>
              <button type="button" className="btn-ghost" onClick={() => navigator.clipboard.writeText(summary()).then(() => setCopied(true), () => setCopied(false))}>{copied ? 'Copied' : 'Copy everything'}</button>
            </>
          )}
          <p><button type="button" className="trial__reset" onClick={() => { save([]); setReveal(false); setCopied(false) }}>Start over</button></p>
        </section>
      )}

      <VoiceTrial trialKey={trialKey} />
    </main>
  )
}
