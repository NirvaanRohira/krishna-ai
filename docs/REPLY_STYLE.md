# How Kanha talks

_25 Dec 2026. The rules live in `lib/prompts/system_v5.ts`; this is why they are what they are._

## The reference (24 Dec 2026)

The owner sent two reels: one for how he answers, one for how he looks (`docs/AVATAR_PIPELINE.md`).
In the first, a person brings a worry and Krishna doesn't answer it. He asks something small and
concrete, uses their answer, asks once more, and by then they can see it themselves. He tells one
moment he lived, and stops on a line worth keeping. That shape was the prompt for a day.

## What changed on 25 Dec 2026

Read one by one, 68 replies in that shape were often riddles or cold questions ("I got the promotion!!" was met with "are you still carrying it around by yourself?"). The reel works because a script leads its viewer; here a real person is hurt, or happy, and needs an answer. The order is now:

1. **Meet them first.** One plain line that shows he understood what happened, from their own facts. Good news gets joy.
2. **Give them something.** An honest thought, or one small thing to do today, with the words to say if it is a talk.
3. **Ask only when he can't help without the answer,** and last. Never twice running (`replyNote()` counts). "What should I do?" always gets an answer.
4. **A true moment from his life** only when it fits, and only one the books hold.
5. **Plain words.** No riddles, no weather, doors or fire. If it can't be explained to a ten-year-old, it goes.
6. **Real help is named:** a doctor or counsellor when someone has felt nothing or been low for weeks; controlling behaviour is called what it is.

To try a change before releasing it: `scripts/try_prompt.ts`. Before and after: `docs/audits/overnight-2026-12-25.md`.

**He speaks as Krishna, in the first person.** This is the owner's decision, made because every screen
says an AI writes the words. The voice comes with limits that are not style: it never says it heard a
prayer, watched over someone, sent a sign or forgave them; never promises; never commands in God's
name; never says karma is why someone suffers; never asks for worship, money or secrecy. Asked
sincerely whether it is Krishna, it steps out and says it is an AI. Most such messages never reach it: the
guardrail answers them with a fixed reply.

Everything below about the earlier reels still holds, except where this section differs.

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

- **Short.** 30 to 90 words; spoken, 10 to 25 for a question and 30 to 70 otherwise.
- **No preamble.** No describing the person's feelings back to them.
- **One picture from ordinary life,** carried through.
- **It can tease, and it can disagree.** When someone pushes back, it answers the objection.
- **It ends on a line worth keeping.** An earlier prompt demanded a question after every reply, which
  made it sound like a form; now a question has a job (above) and there are at most two in a row.
- **The person's next line matters.** In the reels the child's "But what if I'm still angry?" is what
  makes the answer deepen. So each reply offers two things you might say back; one disagrees.

## What we refused to take

| The reels do this | We don't, because |
|---|---|
| Claim a power over the listener ("I am with you", "I heard you") | The words are an AI's; someone in pain could believe it |
| Promise ("Krishna will restore what you lost") | It isn't ours to promise, and it hurts when it doesn't happen |
| "Your karma is why you suffer" | It blames people for their pain |
| Call the listener "little one", "my child" | Our users are adults. "Friend" is what Krishna called Arjuna |

## The verse

Scripture used to arrive as a book that opened by itself, with four headings, on every other
reply. It interrupted the conversation. Now it is one line under the reply (`VerseLeaf`): where it's
from and what it says. Tap to open the Sanskrit, the meaning and one thing for today. It is offered
only when something hurts or a choice is being made, never twice in a row, and never the same verse
twice in a conversation.

**Where verses come from: search by meaning.** The corpus (`krishna_corpus`) is 15,313 passages of bare
Sanskrit, so searching it with someone's worries returned obscure lines. Kanha now searches a
library of plain meanings in our own words (`data/scripture/*.txt`): 1,481 passages under 256 parent scenes.

- **Covered verse by verse:** the Gita (all 700 verses), the Yoga Sutras and eight Upanishads.
  **The Bhagavatam** is covered chapter by chapter, plus about 60 well-known verses, not its 14,062 verses one by one.
- **The Mahabharata outside the Gita** (`mahabharata.txt`, 46 short accounts people ask about: Karna, Bhishma, Abhimanyu, Draupadi) and
  **what the books do and don't say** (`tradition.txt`: Radha, caste, meat, sayings that aren't the Gita's). They come from no
  single verse, so they feed Kanha's words and never appear on a leaf. A later or popular telling is marked as one.
  Left alone the model softens what the Gita asks ("it never says to stop feeling anger"), so `tradition.txt` also holds a checked
  answer for anger, desire, pride, envy, hatred, lying and violence, and the prompt says to follow it. A new wrong answer is usually fixed there.
- **Parent and child:** a verse is found on its own; the model also gets the scene it belongs to.
- **Contextual:** each vector mixes the verse's meaning with the meaning inside its scene.
- **Semantic plus keyword:** `match_scripture()` in Postgres. The embedding model (gte-small) runs inside our
  Supabase project (`supabase/functions/embed`), so no other company sees the words. If it is down,
  keywords alone are used; if the search is down, Kanha replies without a verse.
- gte-small reads only English, so Hindi, Hinglish and short follow-ups are first put into one English
  sentence by the small safety-check model (`lib/scripture/understand.ts`).
- Four passages reach the prompt (ten for a question about the texts), none for grief, harm or small talk.

Measured on 60 questions (`evals/search.json`): the right verse is first for 39 and in the top five for
56 (24 Dec 2026); keywords alone managed 30 and 45.
  For a question about the Gita the word "Gita" is left out of the search, because it finds talk about the book instead of
  its verses: on 14 unseen questions the right verse came back for 14 instead of 12. The questions and right answers are ours, and were used to
set the keyword weight, so expect somewhat less in real use.
**Someone who knows these books should read the meanings** before launch; they are our wording.

## Nothing about the books goes out unchecked (24 Dec 2026)

A prompt can only ask a model to be careful. `lib/check/` decides:

1. **Hold.** Ordinary sentences are shown as they come. From the first sentence that names the books, their people
   or something "I" did (`claims.ts`), the reply waits. A question about the books waits from its first word.
2. **Look up.** The library is searched for what the *reply* says, not only for the question.
3. **Check.** Two models from different makers judge every sentence against numbered library lines. One objection is
   enough, and both must answer: on one checker's word a false line about Narakasura once got through. "Backed" without a real line number, and a sentence about the books they passed over, both count as wrong (`verify.ts`).
   When only one of them missed the line, both look again at that sentence and those lines, and the objection falls only if
   both say every part is there. Never for a line the library contradicts, a verse card or "the books never say".
4. **Keep what passed.** If most of the reply passed, it ends before the first wrong sentence, because later ones lean on it.
   Otherwise it is written again, at most twice, with the objections and the right lines. An ordinary reply is told to
   finish without the books.
5. **Otherwise "I am not certain"** (`settle.ts`). The same when no checker answers: it never lets a guess through.

To test the check itself, `scripts/eval_check.ts` feeds it the false and true replies in `evals/check.json`. Add every
mistake a reader reports to that file.

What still gets past: a mistake in the library itself (so someone who knows the books must read it), and a wrong
statement both models wave through. A question that ends in "not certain" too often needs a line in the library.

## Decided in code, not left to the model

`ReplyGate` (`lib/reply-gate.ts`) checks what the model writes before anyone sees it: a verse shows
only if it is one of the passages found for this message, and complete; other tags are
dropped. If someone cites a verse the Gita doesn't have, `missingGitaVerse()` tells the model so.

`replyNote()` in `lib/prompts/chat.ts` writes the last instruction before each reply:
- **A question about the books** gets its own note: answer exactly that, facts from what was found, never a made-up
  quote or scene, and say when tellings differ. Until 24 Dec 2026 it got the note for someone's worries, which
  asks for insight and not for facts, and it made up a line of Krishna's in Hindi.
- For everything else: nothing about the person they didn't say. It once told someone their interview was "a day away".
- If Kanha asked something last time, it must use the answer; after two questions it may not ask again.
- Whether a verse is allowed, and which ones have been shown already.
- The reply's language, stated even for English.

`lib/prompts/moments.ts` recognises two moments in English, Hindi and Hinglish:
- **A death:** slow and plain, no advice, no verse, no suggestions, no claim to know where the dead are.
- **Being hurt at home:** says first that it is not their karma, duty or fault; never suggests
  adjusting. The server itself adds 112 and 181 after the reply, so the numbers never depend on the model.

Self-harm is caught earlier by the guardrail and gets a fixed reply with helplines.

## Choosing the model: the blind trial

`/trial#<key>` shows up to five replies to the same message: the current model, Qwen 3.8 27B, DeepSeek V4.1
Flash and V4 Pro, and Gemini 3.5 Flash-Lite, in random order with the names hidden until six are judged. All get the real prompt, `ReplyGate`, the
fixed safety replies and the helplines, so only the writing differs. Picks stay in the browser; the
server stores nothing. It also measures speed and cost per reply.

- The contestants are in `lib/trial.ts`. Models are pinned by name, never by a "latest" alias, which can
  change in the middle of a comparison. Dropped on 23 Dec: Helium (slow, costly), GLM-5.3-Flash and Qwen 4 35B on
  NVIDIA's free service (never answered within 30s), Gemma 4 31B on the Gemini API (2 of 7 answers, 20s+).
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

## Which model writes: the router

`lib/router.ts` gives each reply a list of models, best first, by language and kind of message. If one
is busy or down before it has said anything, the next is asked at once. The idea is Microsoft's
BEST-Route (github.com/microsoft/best-route-llm, MIT); their code is a research project that trains a router
and needs a GPU server to run it, so only the idea is used. Groq's free limits are per model, so a second
model also adds free capacity. Every model listed must run at a host the privacy notice names.

Today the order is the same for every message: DeepSeek V4.1 Flash once `OPENROUTER_API_KEY` is set, then
GPT-OSS 120B, then Qwen 3.8 27B. DeepSeek has 6 seconds to begin before Groq takes over. What made-up messages
showed on 23 Dec 2026, read by one reviewer, so treat it as a first look and not a score:

| Model | Speed | $ per 1,000 replies | Writing |
|---|---|---|---|
| GPT-OSS 120B (Groq) | 0.3-1.0s | 0.5-1.2 | correct but flat; drifts into advice-speak |
| Qwen 3.8 27B (Groq, preview) | 0.4-1.1s | 2.3-3.3 | uneven English, broken Hindi and Hinglish |
| **DeepSeek V4.1 Flash** | 0.9-2.1s | **0.15-0.4** | best of the set, natural Hindi and Hinglish |
| DeepSeek V4 Pro | 1.3-3.6s | 0.5-2.0 | close to Flash, slower and dearer |
| Gemini 3.5 Flash-Lite | 1.4-6.0s | 0.9-1.3 | lively, sometimes invents facts about the person |

DeepSeek's own service stores data in China and may train on it, so people's messages must not go there; only
the private trial uses it, and only until the key is set. People's messages go through OpenRouter to the US-only
services of Fireworks, Baseten or Together, with storage refused on every request (`deepseek-us` in
`lib/llm.ts`). One of the two checkers runs on Cerebras, on the same terms (`gpt-oss-fast`). The hosts are named in the privacy notice: change both together.

## Is it accurate?

`evals/accuracy.json` holds questions with known answers; `scripts/eval_accuracy.ts` asks them on the live site and prints
the replies to grade by hand. The daily job also reviews the last day's real replies (`docs/RUNBOOK.md`, "Answer review").

## Changing it

Change the prompt, then compare old and new on `evals/questions.json` before shipping
(`npm run eval:models`, needs an OpenRouter key). `__tests__/lib/scripture-page.test.ts` and
`__tests__/lib/prompts/moments.test.ts` hold the promises that must not be edited away.

## Reels

`scripts/reels/` turns real replies into text-only 9:16 videos: `node scripts/reels/make.mjs <fonts folder> <output folder> [name…]`
(the folder needs Tiro Devanagari Hindi and Mukta from Google Fonts; needs ffmpeg). The scripts are in `reels.json`.
Kanha's lines may be cut but never reworded, "Written by an AI" stays on screen throughout, and someone who knows
the books reads a script before it is posted.
