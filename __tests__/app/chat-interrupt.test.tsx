import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import React from 'react'

// Interrupting Kanha by voice starts a new turn while his last reply is still being written.
const tts = { enqueue: vi.fn(), stop: vi.fn(), toggle: vi.fn(), enabled: true, unlockAudio: vi.fn(), speak: vi.fn() }
vi.mock('@/hooks/usePlan', () => ({ usePlan: () => ({ plan: 'free', validUntil: null, signedIn: true, loaded: true, refresh: () => {} }) }))
vi.mock('@/lib/supabase', () => ({
  createBrowserSupabaseClient: () => ({ auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'u1' } } }) } }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/hooks/useTTS', () => ({ useTTS: () => tts }))
vi.mock('@/components/ChatWindow', () => ({ ChatWindow: () => null }))
vi.mock('@/components/AvatarPanel', () => ({
  default: (p: { onSend: (m: string) => void; onInterrupt: () => void; loading: boolean; caption: string }) => (
    <div>
      <button onClick={() => p.onSend('first')}>first</button>
      <button onClick={() => { p.onInterrupt(); p.onSend('second') }}>second</button>
      <output data-testid="caption">{p.caption}</output>
      <output data-testid="loading">{String(p.loading)}</output>
    </div>
  ),
}))

type Stream = { say: (v: string) => void; end: () => void; signal: AbortSignal }
let streams: Stream[]
beforeEach(() => {
  vi.clearAllMocks()
  streams = []
  global.fetch = vi.fn(async (_url: string, init: RequestInit) => {
    let ctrl!: ReadableStreamDefaultController<Uint8Array>
    const body = new ReadableStream<Uint8Array>({ start: (c) => { ctrl = c } })
    const signal = init.signal!
    signal.addEventListener('abort', () => ctrl.error(new DOMException('aborted', 'AbortError')))
    const line = (o: object) => ctrl.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(o)}\n`))
    streams.push({ signal, say: (v) => line({ t: 'c', v }), end: () => ctrl.close() })
    return new Response(body)
  }) as never
})
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 5)) })

describe('interrupting a reply that is still being written', () => {
  it('drops the old reply and shows and speaks only the new one', async () => {
    const { default: ChatPage } = await import('@/app/chat/page')
    await act(async () => { render(<ChatPage />) })
    fireEvent.click(screen.getByRole('button', { name: /avatar/i }))
    fireEvent.click(screen.getByText('first'))
    await settle()
    streams[0].say('Old words. And')
    await settle()
    expect(tts.enqueue).toHaveBeenCalledWith('Old words.')

    tts.enqueue.mockClear()
    fireEvent.click(screen.getByText('second'))
    await settle()
    expect(streams[0].signal.aborted).toBe(true)
    expect(screen.getByTestId('loading').textContent).toBe('true') // the old turn ending doesn't end the new one
    streams[1].say('New words. ')
    streams[1].end()
    await settle()
    expect(screen.getByTestId('caption').textContent).toContain('New words.')
    expect(screen.getByTestId('loading').textContent).toBe('false')
    expect(tts.enqueue.mock.calls.flat()).toEqual(['New words.'])
  })
})
