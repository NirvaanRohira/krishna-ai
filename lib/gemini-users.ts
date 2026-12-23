/**
 * May people's own words (messages, voice recordings, searches) go to the Gemini API?
 * Off unless GEMINI_USER_DATA=on. Our Google project is on the unpaid tier, where Google may use
 * what it receives and its staff may read it, and the privacy notice promises otherwise. Set it
 * only once billing is on for that project. The reply trial is separate: made-up messages only.
 */
export const geminiForUsers = (): boolean => process.env.GEMINI_USER_DATA === 'on'

export class GeminiPausedError extends Error {
  constructor() { super('Gemini is paused for user data') }
}
