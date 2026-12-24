/**
 * One line to whoever runs the site: a Slack, Google Chat or Discord incoming webhook (ALERT_WEBHOOK_URL).
 * Never put anything a person wrote, or who they are, in it. True only when the message was taken.
 */
export async function alertOwner(text: string): Promise<boolean> {
  const url = process.env.ALERT_WEBHOOK_URL
  if (!url) return false
  const chat = url.startsWith('https://chat.googleapis.com/') // refuses fields it doesn't know
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(chat ? { text } : { text, content: text }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null)
  return Boolean(res?.ok)
}
