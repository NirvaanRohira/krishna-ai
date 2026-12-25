# Overnight work on the replies, 24 to 25 December 2026

The owner asked for about eight hours of testing and improving. About five of those hours were lost: a test script waited for a line that was never printed (22:45 to 05:00). Everything here was tested with made-up
messages through the private trial page. Times are UTC. Costs are estimates (list prices) of what the tests
spent from the OpenRouter credit; the limit set for the night is **$2.50**.

## Round 1 (24 Dec, 22:35): how he answers people about their own lives

Until now almost all testing was of questions about the books. 36 single messages and 8 conversations of
four turns each, in English, Hinglish and Hindi, read one by one. Weaker than the book answers:

| Fault | Example |
|---|---|
| Riddles where plain words were needed | "A secret kept is not peace, only silence with a dog in the room." |
| Cold openings | "I got the promotion!!" was met with "And did you tell them, or are you still carrying it around by yourself?" |
| Made-up facts | "NEET" became "two years of biology, and you have done it once already" |
| A promise | "You will get through tomorrow. That much I can promise." |
| A refusal to a personal question | "Will karma punish me?" got "I am not certain enough of this to tell you" |
| Questions instead of help | "So what should I do?" got another question |
| Slow small talk | "good night krishna" took 5 s: his name alone started the check of the books |

Six models given the same prompt all did much the same, so the prompt is the main cause.

**Fixed in code:** a question about their own karma is answered as one about their life; nobody who speaks of
their own life is told "I am not certain"; Krishna's name alone no longer holds a reply back.
**Spend so far: $0.12.**

## Round 2 (25 Dec, 05:00): a new prompt

`lib/prompts/system_v5.ts` and a new note before each reply (`lib/prompts/chat.ts`). Tried before release on the
same 36 messages and 8 conversations, and 25 messages he had not seen: 93 replies, read one by one. Riddles,
cold openings and promises were gone; "what should I do?" was answered each time. Greetings now skip the
search and the small model. Left over: now and then he still guesses whether someone is a man or a woman.
**Spend so far: $0.16.**
