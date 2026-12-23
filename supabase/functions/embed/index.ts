// Turns one short English text into a vector, with the small model built into Supabase.
// Nothing is stored or logged. Only our own server may call it: it sends EMBED_KEY, and this file
// holds just the key's SHA-256, so the file is safe to publish. New key: docs/RUNBOOK.md.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

const KEY_SHA256 = 'eab61894a0ac6b49ead08455e35424a6ea916ec550ba6847a30d4138634acf47'
const MAX_CHARS = 1200

const model = new Supabase.ai.Session('gte-small')

async function allowed(key: string): Promise<boolean> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)))
  // Comparing hashes of a 256-bit random key: timing says nothing useful about the key.
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') === KEY_SHA256
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST' || !(await allowed(req.headers.get('x-embed-key') ?? ''))) {
    return Response.json({ error: 'Not found' }, { status: 404 })
  }
  const body = await req.json().catch(() => null)
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text || text.length > MAX_CHARS) return Response.json({ error: 'invalid_request' }, { status: 400 })
  try {
    return Response.json({ embedding: await model.run(text, { mean_pool: true, normalize: true }) })
  } catch (err) {
    console.error('embedding failed:', err instanceof Error ? err.message : 'unknown')
    return Response.json({ error: 'unavailable' }, { status: 503 })
  }
})
