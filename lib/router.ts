import type { Lang } from '@/lib/language'
import type { Kind } from '@/lib/scripture/understand'

// Which model writes which reply, best first; the rest are tried in order when one is busy or down.
//
// The idea is Microsoft's BEST-Route (github.com/microsoft/best-route-llm, MIT): judge the message,
// then send it to the cheapest model that answers that kind well. Their code trains a router on
// scored samples and needs a server of its own to run it, so here the judging is what we already
// know for free (language, and the kind from lib/scripture/understand.ts) and the ranking comes
// from our own blind trial (docs/REPLY_STYLE.md).
//
// Every model listed must run at a host the privacy notice already names: today that is Groq.

const GPT_OSS = 'openai/gpt-oss-120b'
// "Preview" at Groq: it can disappear at short notice, so it must never stand alone.
const QWEN = 'qwen/qwen3.8-27b'

// 23 Dec 2026, 15 made-up messages: the order is the same for every kind of message, because at Groq
// nothing beats GPT-OSS at any of them. Qwen is no better in English, writes broken Hindi and
// Hinglish, and costs about three times as much, so it only steps in when GPT-OSS is busy or down.
// DeepSeek V4.1 Flash wrote best and cheapest in the trial; it needs a host and a privacy decision first.

export type Route = { lang: Lang; kind: Kind }

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function modelsFor(route: Route): string[] {
  return [GPT_OSS, QWEN]
}
