export const maxDuration = 60

import { NextResponse, after } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { checkRateLimit, rateLimitKey } from '@/lib/rateLimit'
import { classifyComplexity } from '@/lib/retrieval/complexityRouter'
import { classifyMessage } from '@/lib/guardrails/classifier'
import { getGuardrailResponse } from '@/lib/guardrails/responses'
import { parallelRetrieve } from '@/lib/retrieval/parallelRetrieval'
import { runCRAG } from '@/lib/crag/loop'
import { buildPrompt } from '@/lib/prompts/chat'
import { harmHelpline, momentOf } from '@/lib/prompts/moments'
import { asksAboutTexts } from '@/lib/verses/life'
import { ReplyGate } from '@/lib/reply-gate'
import { leafSource } from '@/lib/verses/source'
import { generateTextStream, errorCode } from '@/lib/llm'
import { startSession, saveExchange, endSession, resumeSession } from '@/lib/session'
import { loadAndInjectProfile } from '@/lib/memory/profileInjector'
import { queryStructuralLookup } from '@/lib/retrieval/structuralLookup'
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

const STOP_WORDS = new Set(['the','a','an','is','it','in','on','of','to','and','or','but','for','with','my','i','am','me','do','be','have','that','this','are','was','at','by','as','so','if','not','can','you','we','he','she','they','what','why','how','who','when','where','will','would','could','should','did','has','had','its'])

function extractKeywords(message: string): string[] {
  return message
    .toLowerCase()
    .split(/\W+/)
    .filter(w => w.length >= 3 && !STOP_WORDS.has(w))
}

// For short follow-up messages, enrich the retrieval query with recent history
// so "yeah that didn't work" retrieves the same topic as the previous turn.
function buildRetrievalQuery(message: string, history: Message[]): string {
  if (message.length > 60 || history.length === 0) return message
  const lastUser = history.filter(m => m.role === 'user').slice(-1)[0]?.content ?? ''
  const lastAssistant = history.filter(m => m.role === 'assistant').slice(-1)[0]?.content?.slice(0, 300) ?? ''
  return [lastUser, message, lastAssistant].filter(Boolean).join(' ')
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
  const turnCount = resumed?.turnCount ?? 0

  const stream = new TransformStream<Uint8Array, Uint8Array>()
  const writer = stream.writable.getWriter()

  // Spend metering: estimated tokens for this turn, recorded once the reply is done.
  let usagePromptChars = 0
  let usageResponse = ''
  let said = ''
  const say = async (v: string) => { if (v) { said += v; await writer.write(sseChunk({ t: 'c', v })) } }

  ;(async () => {
    try {
      const t0 = Date.now()

      // ── Greeting fast path: skip all LLM pre-processing ──────────
      if (isGreetingMessage(message)) {
        const systemPrompt = withVoiceMode(await loadAndInjectProfile(user.id, supabase), voice)
        const prompt = buildPrompt([], recentHistory, message, systemPrompt, [], { voice })
        usagePromptChars = prompt.length
        await writer.write(sseChunk({ t: 's', id: sessionId, src: [] }))
        const gate = new ReplyGate([], voice)
        for await (const chunk of generateTextStream(prompt)) {
          usageResponse += chunk
          await say(gate.push(chunk))
        }
        await say(gate.end())
        const fullResponse = gate.text
        console.log(`[timing] greeting response: ${Date.now()-t0}ms`)
        await saveExchange(supabase, sessionId, message, fullResponse, [])
        await writer.write(sseChunk('[DONE]'))
        return
      }

      // ── All independent pre-retrieval work fires at once ──────────
      const retrievalQuery = buildRetrievalQuery(message, recentHistory)
      const keywords = extractKeywords(message)
      // The corpus is bare Sanskrit: searching it with someone's worries returns noise (and costs a
      // second). Kanha's own verses are in the prompt; we search only for questions about the texts.
      const search = asksAboutTexts(message)

      const [
        category,
        complexity,
        profilePrompt,
        anchors,
        retrievedSources,
      ] = await Promise.all([
        classifyMessage(message).then(r => { console.log(`[timing] guardrail: ${Date.now()-t0}ms`); return r }),
        (search ? classifyComplexity(message) : Promise.resolve('SIMPLE' as const)).then(r => { console.log(`[timing] complexity: ${Date.now()-t0}ms`); return r }),
        loadAndInjectProfile(user.id, supabase).then(r => { console.log(`[timing] profile: ${Date.now()-t0}ms`); return r }),
        (search ? queryStructuralLookup(keywords, { supabaseClient: supabase }) : Promise.resolve([])).then(r => { console.log(`[timing] lookup: ${Date.now()-t0}ms`); return r }),
        (search ? parallelRetrieve(retrievalQuery, { supabaseClient: supabase }) : Promise.resolve([])).then(r => { console.log(`[timing] retrieve: ${Date.now()-t0}ms`); return r }),
      ])
      console.log(`[timing] fan-out done: ${Date.now()-t0}ms, complexity=${complexity}`)
      const systemPrompt = withVoiceMode(profilePrompt, voice)

      // ── Guardrail gate (checked after parallel fan-out) ────────
      const msgLang = detectLanguage(message)
      const replyLang: 'en' | 'hi' = msgLang === 'hi' || (uiLang === 'hi' && msgLang !== 'en') ? 'hi' : 'en'
      const fixedResponse = getGuardrailResponse(category, replyLang, momentOf(message) === 'harm')

      if (fixedResponse !== undefined) {
        await writer.write(sseChunk({ t: 's', id: sessionId, src: [] }))
        const tokens = fixedResponse.match(/\S+\s*/g) ?? [fixedResponse]
        for (const token of tokens) {
          await writer.write(sseChunk({ t: 'c', v: token }))
        }
        await saveExchange(supabase, sessionId, message, fixedResponse, [], false)
        if (category === 'CRISIS') {
          await endSession(supabase, sessionId)
        }
        await writer.write(sseChunk('[DONE]'))
        return
      }

      // Someone being hurt at home always gets the helplines, whatever the model wrote.
      const addHelpline = async (): Promise<string> => {
        if (momentOf(message) !== 'harm') return ''
        const line = `\n\n${harmHelpline(replyLang)}`
        await say(line)
        return line
      }
      const plain = voice || momentOf(message) !== 'ordinary'
      // Finish a reply: helplines if needed, the verse it carries, and one atomic save.
      const finish = async (gate: ReplyGate, sources: typeof retrievedSources) => {
        await say(gate.end())
        const text = gate.text + (await addHelpline())
        const verse = gate.leaf ? await leafSource(supabase, gate.leaf) : null
        const all = verse ? [verse, ...sources.filter((s) => s.id !== verse.id)] : sources
        await writer.write(sseChunk({ t: 's', id: sessionId, src: publicSources(all) }))
        await saveExchange(supabase, sessionId, message, text, all)
      }

      if (turnCount >= 15) {
        console.log('[persona-drift-check] turn', turnCount, '— injecting drift reminder')
      }

      if (complexity === 'SIMPLE') {
        const sources = retrievedSources
        await writer.write(sseChunk({ t: 's', id: sessionId, src: publicSources(sources) }))

        const prompt = buildPrompt(sources, recentHistory, message, systemPrompt, anchors, { voice })
        usagePromptChars = prompt.length
        const gate = new ReplyGate(sources, plain)
        let firstChunk = true
        for await (const chunk of generateTextStream(prompt)) {
          if (firstChunk) { console.log(`[timing] SIMPLE first token: ${Date.now()-t0}ms`); firstChunk = false }
          usageResponse += chunk
          await say(gate.push(chunk))
        }
        await finish(gate, sources)

      } else {
        // Emit session ID before CRAG starts so the client can track the session even when
        // CRAG takes several seconds, with the passages retrieved so far, so the verse
        // leaf can show its verse while the reply is still being written. CRAG's final
        // choice of sources replaces these when it finishes.
        await writer.write(sseChunk({ t: 's', id: sessionId, src: publicSources(retrievedSources ?? []) }))
        let chunksEmitted = false
        const gate = new ReplyGate(retrievedSources ?? [], plain)
        const { response, sources } = await runCRAG(
          retrievalQuery,
          recentHistory,
          {
            supabaseClient: supabase,
            systemPrompt,
            anchors,
            prefetchedSources: retrievedSources,
            originalMessage: message,
            voice,
            onChunk: async (chunk) => {
              if (!chunksEmitted) console.log(`[timing] CRAG first token: ${Date.now()-t0}ms`)
              chunksEmitted = true
              await say(gate.push(chunk))
            },
          }
        )

        if (!chunksEmitted) await say(gate.push(response))
        usagePromptChars = buildPrompt(sources, recentHistory, message, systemPrompt, anchors, { voice }).length
        usageResponse = response
        await finish(gate, sources)
      }

      await writer.write(sseChunk('[DONE]'))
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
        await writer.write(sseChunk('[DONE]'))
        return
      }
      const busy = code === 'ai_quota' || code === 'ai_timeout' || code === 'ai_unavailable'
      const msg = busy
        ? (hi ? 'कान्हा अभी जवाब नहीं दे पा रहे। कृपया एक मिनट बाद फिर से कोशिश करें।' : 'Kanha can’t answer just now. Please try again in a minute.')
        : (hi ? 'कुछ गड़बड़ हो गई। कृपया फिर से कोशिश करें।' : 'Something went wrong. Please try again.')
      await writer.write(sseChunk({ t: 'e', msg, code }))
    } finally {
      // After [DONE] has been sent, so it never delays the reply.
      if (usagePromptChars > 0) {
        await recordLlmUsage(supabase, Math.ceil(usagePromptChars / 3.5), estimateTokens(usageResponse))
      }
      await writer.close()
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
