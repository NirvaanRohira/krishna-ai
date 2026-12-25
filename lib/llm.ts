import OpenAI from 'openai'
import { noteRefusal } from '@/lib/credit'
import { geminiForUsers } from '@/lib/gemini-users'

type ProviderConfig = {
  baseURL: string
  apiKey: () => string
  generationModel: string
  classifyModel: string
  headers?: Record<string, string>
  /** Give up on this provider, and ask the next, if it has not begun to answer by then. */
  firstWordMs?: number
  /** Extra request-body fields this provider understands (e.g. OpenRouter routing). */
  extraBody?: (model: string) => Record<string, unknown>
}

// Model names are retired regularly (Groq retired llama-3.3-70b-versatile and
// llama-3.1-8b-instant on 16 Aug 2026 and production chat broke). Prefer "-latest" aliases
// where a provider offers them, keep every name overridable by env, and fall back to a
// second provider automatically (see FALLBACK_PROVIDER).

/** The US-only version of each host, cheapest first (openrouter.ai/api/v1/endpoints/zdr, 23 Dec 2026). */
const DEEPSEEK_US_HOSTS = ['fireworks/us', 'baseten/us', 'together/us']

const PROVIDERS: Record<string, ProviderConfig> = {
  groq: {
    baseURL: 'https://api.groq.com/openai/v1',
    apiKey: () => process.env.GROQ_API_KEY!,
    // Groq's recommended replacements for the retired Llama 3.x models.
    generationModel: 'openai/gpt-oss-120b',
    classifyModel: 'openai/gpt-oss-20b',
    // gpt-oss models reason before answering; keep that short so replies stay fast.
    // Qwen can answer without that step, and does here.
    extraBody: (model) => (model.startsWith('openai/gpt-oss') ? { reasoning_effort: process.env.LLM_REASONING_EFFORT || 'low' }
      : model.startsWith('qwen/') ? { reasoning_effort: 'none' } : {}),
  },
  nvidia: {
    baseURL: 'https://integrate.api.nvidia.com/v1',
    apiKey: () => process.env.NVIDIA_API_KEY!,
    generationModel: 'mistralai/mistral-large-3-675b-instruct-2512',
    classifyModel: 'meta/llama-3.1-8b-instruct',
  },
  deepseek: {
    baseURL: 'https://api.deepseek.com/v1',
    apiKey: () => process.env.DEEPSEEK_API_KEY!,
    generationModel: 'deepseek-v4-flash',
    classifyModel: 'deepseek-v4-flash',
  },
  // One key, many open models (Kimi, GLM, Qwen, DeepSeek, Llama, gpt-oss…). Model slugs:
  // https://openrouter.ai/models — pick with LLM_GENERATION_MODEL, compare with
  // `npm run eval:models`.
  openrouter: {
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: () => process.env.OPENROUTER_API_KEY!,
    generationModel: 'deepseek/deepseek-v4-flash',
    classifyModel: 'meta-llama/llama-3.1-8b-instruct',
    headers: { 'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'https://kanha.app', 'X-Title': 'Kanha' },
    // Conversations are sensitive: only route to hosts that neither store nor train on
    // prompts. Optionally pin hosts (e.g. US/EU/India) with OPENROUTER_PROVIDERS=a,b.
    extraBody: () => ({
      provider: {
        data_collection: 'deny',
        ...(process.env.OPENROUTER_PROVIDERS
          ? { order: process.env.OPENROUTER_PROVIDERS.split(',').map((x) => x.trim()), allow_fallbacks: false }
          : {}),
      },
    }),
  },
  // DeepSeek V4.1 Flash for people's own messages. DeepSeek's own service keeps data in China and may
  // train on it, so this asks OpenRouter for these US hosts only, and only where they keep nothing
  // ("zdr"). The privacy notice names all of them: change both together. Off until the key is set.
  'deepseek-us': {
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: () => process.env.OPENROUTER_API_KEY!,
    generationModel: 'deepseek/deepseek-v4.1-flash-1214',
    classifyModel: 'deepseek/deepseek-v4.1-flash-1214',
    firstWordMs: 6_000,
    extraBody: () => ({
      reasoning: { enabled: false },
      // At its default of 1 it made up small facts: a stolen "bottle of nail polish" nobody had mentioned.
      temperature: 0.7,
      provider: { only: DEEPSEEK_US_HOSTS, order: DEEPSEEK_US_HOSTS, zdr: true, data_collection: 'deny' },
    }),
  },
  // Reads replies about the books before they are shown (lib/check). Another maker's model than the writer,
  // at one of the same US hosts, on the same terms.
  'gpt-oss-us': {
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: () => process.env.OPENROUTER_API_KEY!,
    generationModel: 'openai/gpt-oss-120b',
    classifyModel: 'openai/gpt-oss-120b',
    extraBody: () => ({ provider: { only: ['baseten/fp4/us'], zdr: true, data_collection: 'deny' } }),
  },
  // The same model on Cerebras chips, several times faster. A US company; it too keeps nothing here.
  'gpt-oss-fast': {
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: () => process.env.OPENROUTER_API_KEY!,
    generationModel: 'openai/gpt-oss-120b',
    classifyModel: 'openai/gpt-oss-120b',
    extraBody: () => ({ provider: { only: ['cerebras/fp16'], zdr: true, data_collection: 'deny' } }),
  },
  // Only for racing models on made-up messages (lib/trial.ts): the host is named with each model.
  race: {
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: () => process.env.OPENROUTER_API_KEY!,
    generationModel: 'openai/gpt-oss-120b',
    classifyModel: 'openai/gpt-oss-120b',
  },
  gemini: {
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    apiKey: () => process.env.GEMINI_API_KEY!,
    // "-latest" aliases always point at a current model, so a retirement can't break us.
    generationModel: 'gemini-flash-latest',
    classifyModel: 'gemini-flash-lite-latest',
  },
}

/** Whatever the settings name, people's messages reach Gemini only when that is allowed. */
const allowed = (name: string | undefined) => (name === 'gemini' && !geminiForUsers() ? undefined : name)

export const ACTIVE_PROVIDER = allowed(process.env.LLM_PROVIDER) || 'groq'
// A second provider, tried when the first rejects a request. Defaults to Gemini whenever a
// Gemini key exists and GEMINI_USER_DATA=on. LLM_FALLBACK=none disables it.
const FALLBACK_PROVIDER = process.env.LLM_FALLBACK === 'none'
  ? undefined
  : allowed(process.env.LLM_FALLBACK || (process.env.GEMINI_API_KEY && ACTIVE_PROVIDER !== 'gemini' ? 'gemini' : undefined))

const primary = PROVIDERS[ACTIVE_PROVIDER] ?? PROVIDERS.groq
const fallbackCfg = FALLBACK_PROVIDER ? PROVIDERS[FALLBACK_PROVIDER] : undefined

export const GENERATION_MODEL = process.env.LLM_GENERATION_MODEL || primary.generationModel

// Classify is pinned to Groq by default (a small fast model, regardless of generation provider).
// Override both provider and model via LLM_CLASSIFY_PROVIDER / LLM_CLASSIFY_MODEL.
export const CLASSIFY_PROVIDER = allowed(process.env.LLM_CLASSIFY_PROVIDER) || 'groq'
const classifyProviderCfg = PROVIDERS[CLASSIFY_PROVIDER] ?? PROVIDERS.groq
export const CLASSIFY_MODEL = process.env.LLM_CLASSIFY_MODEL || classifyProviderCfg.classifyModel
const classifyFallbackCfg = FALLBACK_PROVIDER && FALLBACK_PROVIDER !== CLASSIFY_PROVIDER ? PROVIDERS[FALLBACK_PROVIDER] : undefined
// Once per server start: names only, so the logs can prove who receives people's messages.
console.log(`[llm] main=${ACTIVE_PROVIDER} deepseek-us=${process.env.OPENROUTER_API_KEY ? 'on' : 'off'} safety=${CLASSIFY_PROVIDER} backup=${FALLBACK_PROVIDER ?? 'none'}`)

// Hard cap on every generated reply (cost DoS guard). A full reply with a scripture page is
// ~450 tokens; reasoning models spend some of the budget thinking first.
const MAX_OUTPUT_TOKENS = Number(process.env.LLM_MAX_OUTPUT_TOKENS) || 1400

const DEFAULT_TIMEOUT_GEN = 15_000
const DEFAULT_TIMEOUT_CLASSIFY = 5_000
const DEFAULT_STREAM_IDLE = 20_000

export type LLMOptions = { timeoutMs?: number; streamIdleMs?: number }

/** Out of credit: whoever runs the site hears of it at once, and the next model is asked meanwhile. */
const watched = (send: typeof fetch): typeof fetch => async (url, init) => {
  const res = await send(url, init)
  if (!res.ok) void noteRefusal(res).catch(() => {})
  return res
}

function makeClient(cfg: ProviderConfig, fetchWith?: typeof fetch): OpenAI {
  if (cfg.baseURL.startsWith('https://openrouter.ai/')) fetchWith = watched(fetchWith ?? ((url, init) => fetch(url, init)))
  return new OpenAI({ apiKey: cfg.apiKey(), baseURL: cfg.baseURL, defaultHeaders: cfg.headers, ...(fetchWith ? { fetch: fetchWith } : {}) })
}

/** Provider-specific body fields, typed loosely because they extend the OpenAI schema. */
function extra(cfg: ProviderConfig | undefined, model: string): Record<string, unknown> {
  return cfg?.extraBody?.(model) ?? {}
}

let _client: OpenAI | undefined
let _fallbackClient: OpenAI | undefined
let _classifyClient: OpenAI | undefined

function getClient() {
  if (!_client) _client = makeClient(primary)
  return _client
}

function getFallbackClient() {
  if (!_fallbackClient && fallbackCfg) _fallbackClient = makeClient(fallbackCfg)
  return _fallbackClient
}

function getClassifyClient() {
  if (!_classifyClient) _classifyClient = makeClient(classifyProviderCfg)
  return _classifyClient
}

function raceTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  // Capture the timer id and clear it once the race settles. Without this the timeout
  // stays live (up to `ms`) after the underlying promise wins, keeping a serverless
  // instance awake and leaking a timer per call.
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = Object.assign(new Error(`LLM timeout after ${ms}ms`), { isTimeout: true })
      reject(err)
    }, ms)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

/**
 * Wrap a chunk stream with an inactivity watchdog. Only stream CREATION is guarded by
 * raceTimeout; a provider that opens the stream then stalls mid-generation would hang
 * indefinitely. This races each pull against an idle timer and throws a timeout error
 * if no chunk arrives within `idleMs`, which is asked again before every chunk.
 */
async function* withStreamIdleTimeout<T>(
  stream: AsyncIterable<T>,
  idleFor: () => number
): AsyncGenerator<T> {
  const iterator = stream[Symbol.asyncIterator]()
  try {
    while (true) {
      let timer: ReturnType<typeof setTimeout> | undefined
      const idleMs = idleFor()
      const idle = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const err = Object.assign(
            new Error(`LLM stream inactivity timeout after ${idleMs}ms`),
            { isTimeout: true }
          )
          reject(err)
        }, idleMs)
      })
      let result: IteratorResult<T>
      try {
        result = await Promise.race([iterator.next(), idle])
      } finally {
        if (timer) clearTimeout(timer)
      }
      if (result.done) return
      yield result.value
    }
  } finally {
    // Best-effort: release the underlying stream. Do NOT await — if the provider stalled
    // mid-chunk, its pending next() blocks return() from ever settling, which would hang
    // the request forever instead of surfacing the idle-timeout error.
    iterator.return?.()?.catch(() => {})
  }
}

function shouldFallback(err: unknown): boolean {
  if (err instanceof Error) {
    // Never fall back on self-imposed timeouts — the fallback would also time out
    if ((err as { isTimeout?: boolean }).isTimeout) return false
    // Provider refused the request: retired/unknown model (400/404), bad or expired key
    // (401/403), no balance (402), rate limit (429), or an outage (5xx). Another
    // provider can still answer.
    const status = (err as { status?: number }).status
    if (typeof status === 'number' && [400, 401, 402, 403, 404, 408, 409, 429].concat([500, 502, 503, 504]).includes(status)) return true
    const msg = err.message.toLowerCase()
    return (
      msg.includes('429') ||
      msg.includes('rate limit') ||
      msg.includes('quota') ||
      msg.includes('timeout') ||
      msg.includes('econnreset') ||
      msg.includes('econnrefused') ||
      msg.includes('network') ||
      msg.includes('fetch failed') ||
      msg.includes('connect') ||
      msg.includes('model') ||
      msg.includes('api key') ||
      msg.includes('missing')
    )
  }
  return false
}

async function withFallback<T>(fn: (c: OpenAI, model: string, cfg: ProviderConfig) => Promise<T>): Promise<T> {
  try {
    return await fn(getClient(), GENERATION_MODEL, primary)
  } catch (err) {
    const fb = getFallbackClient()
    if (fb && fallbackCfg && shouldFallback(err)) {
      console.warn('[llm]', ACTIVE_PROVIDER, 'failed (', errorCode(err), ') — falling back to', FALLBACK_PROVIDER)
      return fn(fb, fallbackCfg.generationModel, fallbackCfg)
    }
    throw err
  }
}

export async function generateText(prompt: string, opts: LLMOptions = {}): Promise<string> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_GEN
  return withFallback(async (c, model, cfg) => {
    const completion = await raceTimeout(
      c.chat.completions.create({ model, messages: [{ role: 'user', content: prompt }], max_tokens: MAX_OUTPUT_TOKENS, ...extra(cfg, model) } as OpenAI.ChatCompletionCreateParamsNonStreaming),
      timeoutMs
    )
    return completion.choices[0]?.message?.content ?? ''
  })
}

export type Choice = { provider: string; model: string }
type Attempt = Choice & { cfg: ProviderConfig; client: () => OpenAI }

const routed = new Map<string, OpenAI>()
function clientFor(name: string): OpenAI {
  if (name === ACTIVE_PROVIDER) return getClient()
  if (!routed.has(name)) routed.set(name, makeClient(PROVIDERS[name]))
  return routed.get(name)!
}

/** Who to ask, in order: the router's list, then the backup provider. */
function attempts(models: Choice[] | undefined): Attempt[] {
  // The router's list is written for Groq, and a model set by hand in the environment wins over it.
  const own = models?.length && ACTIVE_PROVIDER === 'groq' && !process.env.LLM_GENERATION_MODEL ? models : [{ provider: ACTIVE_PROVIDER, model: GENERATION_MODEL }]
  return [
    ...own.map(({ provider, model }) => ({ provider, model, cfg: PROVIDERS[provider] ?? primary, client: () => clientFor(provider) })),
    ...(fallbackCfg ? [{ provider: FALLBACK_PROVIDER!, cfg: fallbackCfg, client: () => getFallbackClient()!, model: fallbackCfg.generationModel }] : []),
  ]
}

export async function* generateTextStream(prompt: string, opts: LLMOptions & { models?: Choice[] } = {}): AsyncGenerator<string> {
  const messages = [{ role: 'user' as const, content: prompt }]
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_GEN
  const idleMs = opts.streamIdleMs ?? DEFAULT_STREAM_IDLE
  const list = attempts(opts.models)

  for (const [i, { provider, cfg, client, model }] of list.entries()) {
    const last = i === list.length - 1
    let yieldedAny = false
    const hurryMs = last ? undefined : cfg.firstWordMs
    const firstWordBy = Date.now() + (hurryMs ?? 0)
    const giveUp = new AbortController()
    try {
      const stream = await raceTimeout(
        client().chat.completions.create(
          { model, messages, stream: true, max_tokens: MAX_OUTPUT_TOKENS, ...extra(cfg, model) } as OpenAI.ChatCompletionCreateParamsStreaming,
          // With another model waiting, don't sit out a rate limit: move on at once.
          { signal: giveUp.signal, ...(last ? {} : { maxRetries: 0 }) },
        ),
        hurryMs ?? timeoutMs
      )
      // Watchdog the consumption too: a stream that opens then stalls mid-generation
      // would otherwise hang forever. The idle-timeout error is tagged isTimeout, so
      // shouldFallback() returns false for it: a stall surfaces rather than re-racing, except
      // where the provider has a deadline for its first word.
      const idleFor = () => (hurryMs && !yieldedAny ? Math.max(1, firstWordBy - Date.now()) : idleMs)
      for await (const chunk of withStreamIdleTimeout(stream, idleFor)) {
        const text = chunk.choices[0]?.delta?.content ?? ''
        if (text) { yieldedAny = true; yield text }
      }
      if (!yieldedAny && !last) throw Object.assign(new Error('the model answered with nothing'), { status: 502 })
      return
    } catch (err) {
      giveUp.abort() // stop paying for an answer nobody will read
      if (yieldedAny || last || !(hurryMs || shouldFallback(err))) throw err
      console.warn('[llm] stream failed on', provider, model, '(', errorCode(err), ') — trying', list[i + 1].model)
    }
  }
}

export type OneReply = { text: string; ms: number; tokensIn: number; tokensCached: number; tokensOut: number }

/**
 * Ask one named model, with no fallback, and measure it. For comparing models (lib/trial.ts):
 * a silent fallback would credit one model with the other's answer.
 * An error carries `quotaId` when Google names the quota that ran out (the SDK drops that detail).
 */
export async function askModel(provider: string, model: string, prompt: string, timeoutMs = 30_000, body: Record<string, unknown> = {}): Promise<OneReply> {
  const cfg = PROVIDERS[provider]
  if (!cfg) throw new Error(`Unknown provider ${provider}`)
  const started = Date.now()
  let quotaId: string | undefined
  const client = makeClient(cfg, async (url, init) => {
    const res = await fetch(url, init)
    if (res.status === 429) quotaId = (await res.clone().text()).match(/"quotaId":\s*"([\w-]{1,120})"/)?.[1]
    return res
  })
  const c = await raceTimeout(
    client.chat.completions.create({
      model,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: MAX_OUTPUT_TOKENS,
      ...extra(cfg, model),
      ...body,
    } as OpenAI.ChatCompletionCreateParamsNonStreaming, { maxRetries: 0 }),
    timeoutMs,
  ).catch((err) => { throw quotaId ? Object.assign(err, { quotaId }) : err })
  const u = c.usage
  // total - prompt, not completion_tokens: some providers leave thinking out of the latter, and bill it.
  const tokensIn = u?.prompt_tokens ?? 0
  return {
    text: c.choices[0]?.message?.content ?? '',
    ms: Date.now() - started,
    tokensIn,
    tokensCached: u?.prompt_tokens_details?.cached_tokens ?? 0,
    tokensOut: Math.max(u?.completion_tokens ?? 0, (u?.total_tokens ?? 0) - tokensIn),
  }
}

async function classifyWith(c: OpenAI, cfg: ProviderConfig, model: string, prompt: string, timeoutMs: number, last: boolean): Promise<string> {
  const completion = await raceTimeout(
    c.chat.completions.create({
      model,
      messages: [{ role: 'user', content: prompt }],
      // The answer is one word, but reasoning models think first and that counts against
      // this cap. 10 tokens left them with an empty answer; this still caps cost tightly.
      max_tokens: 300,
      ...extra(cfg, model),
    } as OpenAI.ChatCompletionCreateParamsNonStreaming, last ? {} : { maxRetries: 0 }),
    timeoutMs
  )
  return (completion.choices[0]?.message?.content ?? '').trim()
}

/** With a backup waiting, the first model gets this long at most. */
const CLASSIFY_HURRY = 2_500

/**
 * A short answer from a small model: the safety check on every message, and reading a message for the
 * scripture search. Without an answer the safety check is down to a list of words, so any failure
 * (a used-up daily limit, a timeout, an empty reply) goes on to the next model that may see messages.
 */
export async function classify(prompt: string, opts: LLMOptions = {}): Promise<string> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_CLASSIFY
  const list: Attempt[] = [
    { provider: CLASSIFY_PROVIDER, model: CLASSIFY_MODEL, cfg: classifyProviderCfg, client: getClassifyClient },
    ...(process.env.OPENROUTER_API_KEY ? [{ provider: 'deepseek-us', model: PROVIDERS['deepseek-us'].classifyModel, cfg: PROVIDERS['deepseek-us'], client: () => clientFor('deepseek-us') }] : []),
    ...(classifyFallbackCfg ? [{ provider: FALLBACK_PROVIDER!, model: classifyFallbackCfg.classifyModel, cfg: classifyFallbackCfg, client: () => clientFor(FALLBACK_PROVIDER!) }] : []),
  ]
  for (const [i, { provider, model, cfg, client }] of list.entries()) {
    const last = i === list.length - 1
    try {
      const answer = await classifyWith(client(), cfg, model, prompt, last ? timeoutMs : Math.min(timeoutMs, CLASSIFY_HURRY), last)
      if (answer || last) return answer
      console.warn('[llm] classify got an empty answer from', provider, '— trying', list[i + 1].provider)
    } catch (err) {
      if (last) throw err
      console.warn('[llm] classify failed on', provider, '(', errorCode(err), ') — trying', list[i + 1].provider)
    }
  }
  return ''
}

export type LLMErrorCode = 'ai_model' | 'ai_auth' | 'ai_quota' | 'ai_timeout' | 'ai_unavailable' | 'internal'

/**
 * A short, non-sensitive category for an error, safe to show users and to log, so
 * "something went wrong" can be diagnosed without exposing provider messages or keys.
 */
export function errorCode(err: unknown): LLMErrorCode {
  const e = err as { status?: number; isTimeout?: boolean; message?: string }
  if (e?.isTimeout) return 'ai_timeout'
  const s = e?.status
  if (s === 400 || s === 404) return 'ai_model'
  // OpenRouter answers 403, not 402, once the key's own spending limit is used up.
  if (s === 403 && /limit|budget/i.test(e?.message ?? '')) return 'ai_quota'
  if (s === 401 || s === 403) return 'ai_auth'
  if (s === 402 || s === 429) return 'ai_quota'
  if (typeof s === 'number' && s >= 500) return 'ai_unavailable'
  const m = (e?.message ?? '').toLowerCase()
  if (m.includes('api key') || m.includes('apikey') || m.includes('unauthorized')) return 'ai_auth'
  if (m.includes('model')) return 'ai_model'
  if (m.includes('fetch failed') || m.includes('network') || m.includes('econn')) return 'ai_unavailable'
  return 'internal'
}
