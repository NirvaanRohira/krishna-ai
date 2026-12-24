export const maxDuration = 60

import { NextResponse, after } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { checkRateLimit, rateLimitKey } from '@/lib/rateLimit'
import { classifyMessage } from '@/lib/guardrails/classifier'
import { getGuardrailResponse } from '@/lib/guardrails/responses'
import { buildPrompt } from '@/lib/prompts/chat'
import { harmHelpline, letsModelAnswer, momentOf, momentWith } from '@/lib/prompts/moments'
import { ReplyGate } from '@/lib/reply-gate'
import { namesBooks } from '@/lib/check/claims'
import { checkedReply } from '@/lib/check/settle'
import { watchCredit } from '@/lib/credit'
import { passagesFor } from '@/lib/scripture/search'
import { modelsFor } from '@/lib/router'
import type { Passage } from '@/lib/scripture/passages'
import type { Kind } from '@/lib/scripture/understand'
import { leafSource } from '@/lib/verses/source'
import { generateTextStream, errorCode } from '@/lib/llm'
import { startSession, saveExchange, endSession, resumeSession } from '@/lib/session'
import { loadAndInjectProfile } from '@/lib/memory/profileInjector'
import { withVoiceMode } from '@/lib/prompts/voice'
import { closeStaleSessions } from '@/lib/memory/postSession'
import { log } from '@/lib/log'
import { detectLanguage } from '@/lib/language'
import { publicSources } from '@/lib/sources-server'
import { consumeQuota, quotaMessage, recordLlmUsage, estimateTokens } from '@/lib/quota'

type Message = { role: 'user' | 'assistant'; content: string }

// How much raw conversation goes into every prompt. History is re-sent (and re-billed)
// on every turn, so 40 messages meant a long session's input tokens grew without bound.
// Long-term context is already carried by the memory profile; 12 messages = the last
// 6 exchanges, which is plenty for conversational continuity.
const HISTORY_MESSAGES = Number(process.env.CHAT_HISTORY_MESSAGES) || 12

// Hard cap on a single message. Prevents one request from burning thousands of input
// tokens (cost DoS) and bounds what we store. ~2,000 chars ≈ a long, heartfelt paragraph.
const MAX_MESSAGE_CHARS = 2000

const encoder = new TextEncoder()

function sseChunk(data: object | '[DONE]'): Uint8Array {
  const line = data === '[DONE]' ? 'data: [DONE]\n\n' : `data: ${JSON.stringify(data)}\n\n`
  return encoder.encode(line)
}

const GREETING_RE = /^(hi|hey|hello|how are you|good morning|namaste|hare krishna)/i

function isGreetingMessage(message: string): boolean {
  const words = message.trim().split(/\s+/)
  return words.length <= 4 && GREETING_RE.test(message.trim())
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  // `history` from the client is deliberately ignored — see resumeSession().
  const { message, sessionId: existingSessionId, mode } = body
  // Interface language (validated): decides the wording of limits and errors. Fixed safety
  // replies follow the message itself when it is written in Hindi.
  const uiLang: 'en' | 'hi' = body.lang === 'hi' ? 'hi' : 'en'
  // 'voice' = reply will be spoken by the avatar → shorter, conversational answers.
  const voice = mode === 'voice'

  if (!message || typeof message !== 'string' || !message.trim()) {
    return NextResponse.json({ error: 'message is required' }, { status: 400 })
  }
  if (message.length > MAX_MESSAGE_CHARS) {
    return NextResponse.json({ error: `Message is too long (max ${MAX_MESSAGE_CHARS} characters)` }, { status: 413 })
  }

  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { allowed, retryAfterSec } = checkRateLimit(rateLimitKey(req, user.id), { limit: 30, windowMs: 60_000 })
  if (!allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': String(retryAfterSec) } })
  }

  // Plan quota + durable per-minute limit (Postgres), checked alongside loading the session.
  const [resumed, quota] = await Promise.all([
    resumeSession(supabase, existingSessionId, HISTORY_MESSAGES),
    consumeQuota(supabase, 'message'),
  ])
  if (!quota.allowed) {
    return NextResponse.json(
      { error: quotaMessage(quota, 'message', uiLang), code: quota.reason, plan: quota.plan },
      { status: 429, headers: quota.reason === 'rate' ? { 'Retry-After': '60' } : {} }
    )
  }
  const sessionId: string = resumed?.id ?? await startSession(supabase, user.id)
  if (!resumed) {
    // New conversation: once the response has been sent, fold any earlier conversations
    // whose end-beacon never arrived into the user's profile (see closeStaleSessions).
    after(() => closeStaleSessions(supabase, user.id, sessionId))
  }
  const recentHistory: Message[] = resumed?.history ?? []
  after(() => watchCredit())

  const stream = new TransformStream<Uint8Array, Uint8Array>()
  const writer = stream.writable.getWriter()

  // Spend metering: estimated tokens for this turn, recorded once the reply is done.
  let usagePromptChars = 0
  let usageResponse = ''
  let said = ''
  // The person may have gone, or interrupted him: the reply is still finished and saved, so the
  // conversation he remembers has no hole in it.
  const send = (bytes: Uint8Array) => writer.write(bytes).catch(() => {})
  const say = async (v: string) => { if (v) { said += v; await send(sseChunk({ t: 'c', v })) } }

  ;(async () => {
    try {
      const t0 = Date.now()

      // What language and kind of message this is decides which model writes (lib/router.ts).
      const msgLang = detectLanguage(message)
      const spent = (promptChars: number, answer: string) => { usagePromptChars += promptChars; usageResponse += answer }
      // Whatever it says about the books is checked against the library before it is sent (lib/check).
      const write = async (gate: ReplyGate, systemPrompt: string, kind: Kind, passages: Passage[]) => {
        const models = modelsFor({ lang: msgLang, kind })
        async function* ask(prompt: string) {
          usagePromptChars += prompt.length
          for await (const chunk of generateTextStream(prompt, { models })) {
            if (!usageResponse) console.log(`[timing] first word: ${Date.now() - t0}ms`)
            usageResponse += chunk
            yield chunk
          }
        }
        const whole = async (prompt: string) => { let out = ''; for await (const c of ask(prompt)) out += c; return out }
        const turn = { supabase, message, history: recentHistory, passages, systemPrompt, opts: { voice, kind }, write: whole, spent }
        for await (const piece of checkedReply(turn, ask(buildPrompt(passages, recentHistory, message, systemPrompt, { voice, kind })))) await say(gate.push(piece))
      }

      // ── Greeting fast path: nothing to check or look up ──────────
      if (isGreetingMessage(message)) {
        const systemPrompt = withVoiceMode(await loadAndInjectProfile(user.id, supabase), voice)
        await send(sseChunk({ t: 's', id: sessionId, src: [] }))
        const gate = new ReplyGate([], voice)
        await write(gate, systemPrompt, 'light', [])
        await say(gate.end())
        await saveExchange(supabase, sessionId, message, gate.text, [])
        await send(sseChunk('[DONE]'))
        return
      }

      // ── Safety check, profile and the search for verses, all at once ──────────
      const searching = passagesFor(supabase, message, recentHistory)
      const [category, profilePrompt] = await Promise.all([
        classifyMessage(message),
        loadAndInjectProfile(user.id, supabase),
      ])
      const systemPrompt = withVoiceMode(profilePrompt, voice)

      // ── Guardrail gate (checked after parallel fan-out) ────────
      const replyLang: 'en' | 'hi' = msgLang === 'hi' || (uiLang === 'hi' && msgLang !== 'en') ? 'hi' : 'en'
      const fixedResponse = letsModelAnswer(category, recentHistory, message) ? undefined : getGuardrailResponse(category, replyLang, momentOf(message) === 'harm')

      if (fixedResponse !== undefined) {
        await send(sseChunk({ t: 's', id: sessionId, src: [] }))
        const tokens = fixedResponse.match(/\S+\s*/g) ?? [fixedResponse]
        for (const token of tokens) {
          await send(sseChunk({ t: 'c', v: token }))
        }
        await saveExchange(supabase, sessionId, message, fixedResponse, [], false)
        if (category === 'CRISIS') {
          await endSession(supabase, sessionId)
        }
        await send(sseChunk('[DONE]'))
        return
      }

      // Waited for only here, so a crisis reply never waits for a search.
      const { kind, passages } = await searching
      console.log(`[timing] checks and search: ${Date.now() - t0}ms`)

      // Someone being hurt at home always gets the helplines, whatever the model wrote.
      const addHelpline = async (): Promise<string> => {
        if (momentOf(message) !== 'harm') return ''
        const line = `\n\n${harmHelpline(replyLang)}`
        await say(line)
        return line
      }
      await send(sseChunk({ t: 's', id: sessionId, src: [] }))
      // The whole answer is held until it is checked, which takes some seconds: say what the wait is for.
      if (kind === 'texts' || namesBooks(message)) await send(sseChunk({ t: 'w', v: 'books' }))
      const gate = new ReplyGate(passages, voice || momentWith(recentHistory, message).moment !== 'ordinary')
      await write(gate, systemPrompt, kind, passages)
      await say(gate.end())

      // Finish: helplines if needed, the verse it carries, and one atomic save. Only the verse shown
      // is sent and stored, not everything the search turned up.
      const text = gate.text + (await addHelpline())
      const sources = gate.leaf ? [await leafSource(supabase, gate.leaf)] : []
      await send(sseChunk({ t: 's', id: sessionId, src: publicSources(sources) }))
      await saveExchange(supabase, sessionId, message, text, sources)

      await send(sseChunk('[DONE]'))
    } catch (err) {
      // Log the real error server-side; never send provider/DB internals to the browser.
      // A short category (ai_model, ai_auth, ai_quota…) is safe to show and makes
      // "something went wrong" diagnosable; the full error stays in the server logs.
      const code = errorCode(err)
      log.error('chat', 'stream failed', { sessionId, userId: user.id, code }, err)
      const hi = uiLang === 'hi'
      if (momentOf(message) === 'harm') {
        // Someone being hurt at home must never be met with only an error: the helplines need no model.
        const lang = hi || detectLanguage(message) === 'hi' ? 'hi' : 'en'
        await say(said ? `\n\n${harmHelpline(lang)}` : getGuardrailResponse('CRISIS', lang, true)!)
        await saveExchange(supabase, sessionId, message, said, [], false).catch((e) => log.error('chat', 'save failed', { sessionId }, e))
        await send(sseChunk('[DONE]'))
        return
      }
      const busy = code === 'ai_quota' || code === 'ai_timeout' || code === 'ai_unavailable'
      const msg = busy
        ? (hi ? 'कान्हा अभी जवाब नहीं दे पा रहे। कृपया एक मिनट बाद फिर से कोशिश करें।' : 'Kanha can’t answer just now. Please try again in a minute.')
        : (hi ? 'कुछ गड़बड़ हो गई। कृपया फिर से कोशिश करें।' : 'Something went wrong. Please try again.')
      await send(sseChunk({ t: 'e', msg, code }))
    } finally {
      // After [DONE] has been sent, so it never delays the reply.
      if (usagePromptChars > 0) {
        await recordLlmUsage(supabase, Math.ceil(usagePromptChars / 3.5), estimateTokens(usageResponse))
      }
      await writer.close().catch(() => {})
    }
  })()

  return new Response(stream.readable, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    },
  })
}
