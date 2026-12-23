import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MessageBubble } from '@/components/MessageBubble'

describe('MessageBubble', () => {
  it('renders the message content', () => {
    render(<MessageBubble role="user" content="I feel lost in life" />)
    expect(screen.getByText('I feel lost in life')).toBeTruthy()
  })

  it('applies a distinct style for user messages', () => {
    const { container } = render(<MessageBubble role="user" content="user message" />)
    expect(container.firstChild).toBeTruthy()
    expect((container.firstChild as HTMLElement).className).toMatch(/user/)
  })

  it('applies a distinct style for assistant messages', () => {
    const { container } = render(<MessageBubble role="assistant" content="assistant message" />)
    expect(container.firstChild).toBeTruthy()
    expect((container.firstChild as HTMLElement).className).toMatch(/assistant/)
  })

  it('user and assistant bubbles have different class names', () => {
    const { container: userContainer } = render(<MessageBubble role="user" content="msg" />)
    const { container: assistantContainer } = render(<MessageBubble role="assistant" content="msg" />)
    const userClass = (userContainer.firstChild as HTMLElement).className
    const assistantClass = (assistantContainer.firstChild as HTMLElement).className
    expect(userClass).not.toBe(assistantClass)
  })

  it('shows a thinking indicator when streaming with no content yet', () => {
    const { container } = render(<MessageBubble role="assistant" content="" streaming={true} />)
    const bubble = container.firstChild as HTMLElement
    // Bubble should have a thinking class or contain a thinking indicator element
    const hasThinkingClass = bubble.className.includes('thinking')
    const hasThinkingChild = bubble.querySelector('[data-thinking]') !== null
    expect(hasThinkingClass || hasThinkingChild).toBe(true)
  })

  it('does not show thinking indicator when content has arrived', () => {
    const { container } = render(<MessageBubble role="assistant" content="The Gita teaches..." streaming={true} />)
    const bubble = container.firstChild as HTMLElement
    expect(bubble.className).not.toContain('thinking')
    expect(bubble.querySelector('[data-thinking]')).toBeNull()
  })
})

describe('MessageBubble sources', () => {
  const sources = [{ text_source: 'bhagavad_gita', book_chapter: 2, verse: 47, text: 'You have a right to action alone.' }]

  const REPLY = 'Act, and leave the fruit alone.\n<page ref="bhagavad_gita chapter 2 verse 47" title="The work, not the fruit"><teaching>You own the work, not the result.</teaching><practice>Send the form today.</practice></page>\n<next>But what if I fail?|Okay</next>'

  it('shows Kanha\'s words, then the verse as a closed leaf that opens on tap', () => {
    const { container } = render(<MessageBubble role="assistant" content={REPLY} sources={sources} />)
    expect(container.querySelector('.reply-text')?.textContent).toBe('Act, and leave the fruit alone.')
    const head = screen.getByRole('button', { name: /Bhagavad Gita 2\.47.*The work, not the fruit/ })
    expect(head.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(head)
    expect(head.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('You own the work, not the result.')).toBeTruthy()
    // Suggestions belong to the conversation, not inside the reply.
    expect(container.textContent).not.toMatch(/what if I fail|<next>/)
  })

  it('hides chapter and verse when the reference was not among the passages retrieved', () => {
    render(<MessageBubble role="assistant" content={REPLY.replace('verse 47', 'verse 99')} sources={sources} />)
    expect(screen.queryByText(/2\.99/)).toBeNull()
    expect(screen.getByText('From the teachings')).toBeTruthy()
  })

  it('still shows older replies in full: the moment and the "in your life" parts, and the question after', () => {
    const old = 'Lead.\n<page ref="bhagavad_gita chapter 2 verse 47" title="T"><moment>A chariot.</moment><teaching>t</teaching><life>Your shop.</life><practice>p</practice></page>\nWhat next?'
    render(<MessageBubble role="assistant" content={old} />)
    for (const x of ['Lead.', 'A chariot.', 'Your shop.', 'What next?']) expect(screen.getByText(x)).toBeTruthy()
  })

  it('a reply without a page of scripture (e.g. a question) shows no citations', () => {
    render(<MessageBubble role="assistant" content="What weighs on you most?" sources={sources} />)
    expect(screen.queryByText(/Drawn from/)).toBeNull()
  })

  it('hides sources while the answer is still streaming', () => {
    render(<MessageBubble role="assistant" content="Act without" sources={sources} streaming />)
    expect(screen.queryByText(/Drawn from/)).toBeNull()
  })
})
