import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ChatWindow } from '@/components/ChatWindow'

const MESSAGES = [
  { role: 'user' as const, content: 'My brother wronged me' },
  { role: 'assistant' as const, content: 'The Gita speaks of this directly. What weighs heavier — the action or your response to it?' },
]

describe('ChatWindow', () => {
  it('renders all messages', () => {
    render(<ChatWindow messages={MESSAGES} onSend={vi.fn()} loading={false} />)
    expect(screen.getByText('My brother wronged me')).toBeTruthy()
    expect(screen.getByText(/The Gita speaks of this directly/)).toBeTruthy()
  })

  it('offers what they could say next under the last reply, and sends it when tapped', () => {
    const onSend = vi.fn()
    const msgs = [...MESSAGES, { role: 'assistant' as const, content: 'Leave the door on the latch.\n<next>But he never said sorry|How do I start?</next>' }]
    const { rerender } = render(<ChatWindow messages={msgs} onSend={onSend} loading={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'But he never said sorry' }))
    expect(onSend).toHaveBeenCalledWith('But he never said sorry')
    // Not while a reply is being written.
    rerender(<ChatWindow messages={msgs} onSend={onSend} loading />)
    expect(screen.queryByRole('button', { name: 'How do I start?' })).toBeNull()
  })

  it('renders an InputBar', () => {
    render(<ChatWindow messages={[]} onSend={vi.fn()} loading={false} />)
    expect(screen.getByRole('textbox')).toBeTruthy()
    expect(screen.getByLabelText('Send message')).toBeTruthy()
  })

  it('renders an empty state when there are no messages', () => {
    render(<ChatWindow messages={[]} onSend={vi.fn()} loading={false} />)
    expect(screen.queryByText(/My brother/)).toBeNull()
  })

  it('passes loading state to InputBar, disabling input while waiting', () => {
    render(<ChatWindow messages={[]} onSend={vi.fn()} loading={true} />)
    expect(screen.getByLabelText('Send message')).toHaveProperty('disabled', true)
  })
})
