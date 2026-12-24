// The one account Google Play's reviewers sign in with (docs/PLAY_STORE.md). They can't receive an
// emailed code, so the app checks a fixed code for this address, which is the account's password in
// Supabase. The address isn't a secret (it is in /api/app/config); the code is, and is stored only there.
// Unset APP_REVIEW_EMAIL and the app treats the address like any other.

const EMAIL = /^[a-z0-9._+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/

export function reviewEmail(): string | null {
  const email = process.env.APP_REVIEW_EMAIL?.trim().toLowerCase() ?? ''
  return email.length <= 254 && EMAIL.test(email) ? email : null
}

export function isReviewAccount(user: { email?: string | null }): boolean {
  const email = reviewEmail()
  return email !== null && user.email?.toLowerCase() === email
}
