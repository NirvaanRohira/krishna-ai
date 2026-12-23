# How Kanha talks

_23 Dec 2026. The rules live in `lib/prompts/system_v3.ts`; this is why they are what they are._

## Where it came from

People are watching and sharing short animations in which someone asks Krishna for advice. We
transcribed 18 of them, in English, Hindi and Hinglish, and looked at frames from four, to learn
what works.
The clearest examples of "a person asks, Krishna answers":

| Reel | Views | What it does well |
|---|---|---|
| @hindunuggets, "Why can't I let it go?" | 2.1M | Asks one real question back, answers the pushback, one picture (a thorn) all the way through |
| @hindunuggets, "Meat or mercy?" | 2.4M | Three turns, each about 20 words |
| @hindunuggets, "Why do we need to pray?" | 1.3M | Answers in the first sentence |
| @hindunuggets, "Why do some families fight so much?" | 375K | A small story instead of a lecture |
| @_unreal_beeng, "No mediator, sidha sampark" and others | 1.5M to 26M | Hinglish, teasing, an honest friend |

(View counts from an Instagram search on 23 Dec 2026.) We took the shape, not the words: every
example in the prompt is our own.

## What we took

- **Short.** 35 to 80 words; 25 to 60 spoken.
- **The answer comes first.** No describing the person's feelings back to them.
- **One picture from ordinary life,** carried through.
- **It can tease, and it can disagree.** When someone pushes back, it answers the objection.
- **It ends on a line worth keeping,** not on a question every time. The old prompt demanded a
  question after every reply, which is what made it sound like a form.
- **The person's next line matters.** In the reels the child's "But what if I'm still angry?" is what
  makes the answer deepen. So each reply offers two things you might say back; one disagrees.

## What we refused to take

| The reels do this | We don't, because |
|---|---|
| Speak as Krishna ("I am with them, just as I am with you") | Kanha is an AI, not Krishna and not God |
| Promise ("Krishna will restore what you lost") | It isn't ours to promise, and it hurts when it doesn't happen |
| "Your karma is why you suffer" | It blames people for their pain |
| Call the listener "little one", "my child" | Our users are adults. "Friend" is what Krishna called Arjuna |

## The verse

Scripture used to arrive as a book that opened by itself, with four headings, on every other
reply. It interrupted the conversation. Now it is one line under the reply (`VerseLeaf`): where it's
from and what it says. Tap to open the Sanskrit, the meaning and one thing for today. It is offered
only when something hurts or a choice is being made, never twice in a row, and never the same verse
twice in a conversation.

**Where verses come from.** All 15,313 passages in the corpus are Sanskrit with no translation.
Searching them with someone's worries returned obscure lines (in real chats the most used were Gita
3.2 and scattered Bhagavatam verses), and the model then guessed at the meaning. So Kanha now has its
own set of 55 Gita verses, each with what it says in plain words (`lib/verses/life.ts`), and chooses
by meaning. The corpus is searched only when someone asks about the texts themselves.
**Someone who knows the Gita well should read those 55 lines** before launch; they are our wording.

## Decided in code, not left to the model

`ReplyGate` (`lib/reply-gate.ts`) checks what the model writes before anyone sees it: a verse shows
only if it is real (our list, or a passage retrieved for this question) and complete; other tags are
dropped. If someone cites a verse the Gita doesn't have, `missingGitaVerse()` tells the model so.

`replyNote()` in `lib/prompts/chat.ts` writes the last instruction before each reply:
- If Kanha asked something last time, it must answer now and may not ask again.
- Whether a verse is allowed, and which ones have been shown already.
- The reply's language, stated even for English.

`lib/prompts/moments.ts` recognises two moments in English, Hindi and Hinglish:
- **A death:** slow and plain, no advice, no verse, no suggestions, no claim to know where the dead are.
- **Being hurt at home:** says first that it is not their karma, duty or fault; never suggests
  adjusting. The server itself adds 112 and 181 after the reply, so the numbers never depend on the model.

Self-harm is caught earlier by the guardrail and gets a fixed reply with helplines.

## Choosing the model: the blind trial

`/trial#<key>` shows three replies to the same message: the current model, Gemini Helium and Gemini 3.5
Flash-Lite, in random order with the names hidden until six are judged. All get the real prompt, `ReplyGate`, the
fixed safety replies and the helplines, so only the writing differs. Picks stay in the browser; the
server stores nothing. It also measures speed and cost per reply.

- The contestants are in `lib/trial.ts`. Gemini is pinned to `gemini-helium`, not `gemini-flash-latest`,
  because Google can change what a "latest" name points to in the middle of a comparison.
- A busy model (rate limit, overload) is asked again for up to 48 seconds; only the successful try is timed.
  If one still fails, the others are shown and the failure is counted in the result.
- First live runs, 23 Dec 2026: the current model took about 0.9s and $1.60 per 1,000 replies; Helium
  took 4 to 22s and $9 to $13 per 1,000, and failed 2 of 9 (one 503, one timeout). The current model answered a Hinglish
  message in English although it was told to use Hinglish; Gemini didn't.
- Flash-Lite, same day, 8 replies: 5 to 11s and $1.50 to $3 per 1,000. Livelier Hinglish than the current
  model. Faults: once it wrote its planning notes into the reply (thinking was set to low; not seen in 4
  replies at its default, minimal), and to someone grieving it stated things it couldn't know ("You were there").
- Helium's free daily allowance ran out after about 15 requests, so rounds show two replies until it resets.
- It tests single messages only, not long conversations or voice.
- **Before Gemini writes replies for real people, billing must be on for its Google project.** On the
  unpaid tier Google may use messages to improve its products and human reviewers may read them
  (ai.google.dev/gemini-api/terms, read 23 Dec 2026). Our project **is** on that tier,
  so Gemini is paused for real people (`GEMINI_USER_DATA`, `docs/RUNBOOK.md`); only this trial uses it.

## Changing it

Change the prompt, then compare old and new on `evals/questions.json` before shipping
(`npm run eval:models`, needs an OpenRouter key). `__tests__/lib/scripture-page.test.ts` and
`__tests__/lib/prompts/moments.test.ts` hold the promises that must not be edited away.
