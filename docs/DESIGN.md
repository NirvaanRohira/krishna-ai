# Kanha design system: "Vrindavan dawn" and "Vrindavan night"

**Two themes.** Dawn (light) is the default: ivory paper, indigo ink, saffron-gold, like a printed Gita in morning light. Night is one tap away (the sun/moon button on the landing page and in the chat header); the choice is saved on the device and applied before first paint (`app/layout.tsx`). The avatar room (`.avatar-panel.theme-night`) is always night, like a temple sanctum, because the figure's glowing edges were painted for darkness. On the dawn landing page the figure stands in an indigo arch (`--niche`) for the same reason.

**Theme rules:** never write a raw colour in a component or in `globals.css` rules. Use a token; if none fits, add it to *both* `:root, .theme-night` and `:root[data-theme='light']`. Gold *as text* (links, citations, the Devanagari subtitle) is `--gold-text`, never `--gold`: plain gold fails contrast on ivory. axe (WCAG 2 AA) must pass in both themes.

Taken from the reference art: night indigo, the iridescent silk of the dhoti, the gold dupatta, pearl light. The interface should feel like sitting under a night sky with someone wise, not like using a SaaS tool.

## The conversation

Kanha talks like a wise friend: a few honest words, answer first, ending on a line worth keeping.
Why, and where it came from: `docs/REPLY_STYLE.md`. On screen, a reply is three things in order:
1. **Kanha's words,** typeset as plain text. Nothing competes with them.
2. **Sometimes, the verse behind them** (`VerseLeaf`): one line on a quiet surface (reference in gold,
   title in the display face, a chevron). Tapping opens it in place: the verse in Devanagari, what it
   means, one thing for today, share. It never opens by itself, and has no 3D and no sound. The daily
   verse uses the same leaf. The Sanskrit appears only when `SHOW_VERSE_TEXT=true` (licensing, see
   `docs/CORPUS_LICENSES.md`).
3. **Two things you might say next,** on the seeker's side in the shape of the seeker's own bubble.
   Tapping one sends it.

The model writes the last two as light XML (`<page ref title><teaching/><practice/></page>`,
`<next>a|b</next>`; `lib/scripture-page.ts`). A reference that wasn't among the retrieved passages is
shown without chapter and verse. The voice speaks Kanha's words only. Ambient sound is a generative WebAudio score in the style of the old Doordarshan epics (string swells, a soft tanpura, occasional bansuri and sitar phrases, no beat; `lib/ambient/score.ts`, played by `hooks/useAmbient.ts`), off by default, ducked while Kanha speaks.

## Rules

- **Ground:** night indigo (`--night-0…3`) with a faint aurora at the top and a static star field. No flat black.
- **The seeker's voice is pearl:** user messages use `--pearl-wash` (pink → lilac → aqua, low alpha) on `--night-2`, with a 1px pearl hairline. Nothing else uses the pearl wash.
- **The guide's voice is typeset, not boxed:** assistant replies are plain text at 1.04rem / 1.75 line height, at most 66ch wide. No bubble.
- **Gold means action:** `--gold` is used only for primary buttons, send, focus rings, selection, links and verse citations. Never for decoration.
- **Hairlines, not boxes:** structure comes from 1px `--hairline` rules (header, citations, starter list, onboarding). No cards inside cards, and no coloured side borders thicker than 1px.
- **Type:** Tiro Devanagari Hindi (`--font-display`) for the wordmark, headings and verse citations. Mukta (`--font-body`) for everything else. Both cover Devanagari. Display text stays at or below 6rem with tracking no tighter than -0.03em.
- **Contrast:** `--ink` 16.6:1, `--ink-2` 10.5:1, `--ink-3` 6.7:1 on `--night-1`. Small text never goes below `--ink-3`.
- **Motion:** one authored moment: content *rises* (opacity + 12px + blur → sharp, `--ease-out`). Streaming shows a single breathing pearl. Everything respects `prefers-reduced-motion`.
- **Spacing on a 4px grid:** every margin, padding and gap is a multiple of 4px (2px only for nudges inside small controls).
- **No coloured glows on the chrome:** buttons and cards take neutral, soft shadows; colour and light belong to the moments (the figure's halo). Decorative things don't loop: the halo is still. Only live states move (listening, thinking, loading, recording).
- **Browser surfaces are themed:** selection, caret, scrollbars, focus rings and checkboxes.
- **The AI label is part of the design, not fine print:** the disclaimer line sits under the chat header, "AI depiction · not divine" sits on the avatar, and the landing page says it in plain words. Never hide or shrink these below `--ink-3` at 0.72rem.
- **Icons:** hand-authored SVG at a 1.6 stroke weight. No emoji as icons. The brand mark is a peacock-feather eye (`components/Mark.tsx`).
- **Proof over claims:** the citation is on the leaf itself. The landing page shows a labelled example conversation.
- **Share cards carry the label too:** a shared page (1080×1350, drawn on the device in `lib/share-card.ts`) always ends with "A reflection written by AI. Not God, not Krishna." It carries the verse, title, teaching and practice only; nothing the person said is on it.

## Desktop (1100px and up)

Most people use Kanha on a phone; the wide screen still gets a real layout, not a stretched phone.

- **Breakpoints:** phone layout below 900px; the hero splits into copy and figure from 900px;
  the full desktop layout from 1100px. Anything below 1100px is unchanged by desktop rules
  (verified pixel for pixel).
- **Hero:** two equal columns inside 84rem with 4rem gutters; lede at 1.375rem; a 56px primary
  button; the halo and arch grow with the viewport (up to 36rem / 28rem).
- **Below the hero:** the promise on the left, the example conversation on the right.
- **Reading pages** (verse, privacy, terms, history) stay a single readable column; pricing
  becomes three columns from 760px.

## Tokens

All tokens are in `app/globals.css` under `:root`. Legacy aliases (`--fg`, `--accent` …) exist only for old inline styles; don't use them in new code.
