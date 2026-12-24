# Krishna 3D avatar: model spec and pipeline

The app loads **one GLB file** and handles everything else: lighting, framing, idle motion, blinking, lip-sync and outfit switching (`components/KrishnaAvatar.tsx`). This page is the brief for whoever builds that file. Hand it to the 3D artist as-is.

Reference art: `public/avatar/poster-divine-v2.webp` (the "Divine" look). Looks: **Kanha** (default, painted only, below), Divine, Royal, Pastoral (Fusion is out).

> The default avatar is the **painted** one for Royal and Pastoral (with drawn mouth and eye
> shapes since 15 Nov); Divine is always the **3D** Blender model, and 3D is an option in the
> outfit sheet (see "What's live now" below).

## Ways to get the model

| Route | Cost / time | Result | Notes |
|---|---|---|---|
| **A. Commission a stylised character artist** (ArtStation, Fiverr Pro, Indian 3D/animation studios) | Roughly $500–2,500 (₹40k–2L) per base character, plus about $150–400 per outfit; 2–5 weeks | Best quality and most faithful to the reference | Send them this file, the reference image and the screenshots. Ask for Blender source files too. |
| **B. AI image-to-3D, then clean up in Blender** (Tripo, Meshy, Hunyuan3D, Higgsfield 3D) | Tool credits plus 3–10 days of Blender work | Fast first draft. The generated mesh has **no rig and no face shapes**, and topology needs retopo | Use it as a base or blockout, then do the rigging steps below |
| **C. VRoid Studio** (free) | 1–3 days | Anime style. Rig, face shapes and an outfit editor are built in | Export **VRM**. The app reads VRoid's `Fcl_*` face shapes and turns VRM 0.x models to face the camera. Fastest way to try the whole thing end to end. |

Recommendation: start with **C** for a working prototype this week, and run **A** in parallel for the launch model.

### Free tools (no Higgsfield credits needed)

| Step | Free option | Licence to check |
|---|---|---|
| Image → 3D draft | **Microsoft TRELLIS** (free demo on Hugging Face Spaces, or run it on a Colab/Cloud Run GPU) | MIT, commercial OK |
| Image → 3D draft | **Tencent Hunyuan3D 2.x** (free HF Space; open weights) | Tencent community licence: excludes EU/UK/South Korea, conditions above 1M MAU. India is OK, but read it |
| Image → 3D draft | Tripo, Meshy free tiers (a few models a month) | Free-tier outputs may be non-commercial or CC BY; check before launch |
| Anime-style whole character, with rig and face shapes | **VRoid Studio** | Free; you own your model |
| Body rig + animations | **Mixamo** (free with an Adobe account) | Free to use in commercial projects |
| Face shapes, cleanup, export | **Blender** + **Blender MCP** (open source) | Free |

A good zero-cost path: VRoid for the first playable avatar this week; TRELLIS → Mixamo → Blender for the realistic Krishna; an artist for the final face.

### Can AI tools build it for us? (Blender MCP, computer use, image-to-3D)

Partly. Here is what each one is good for:
- **Image-to-3D** (Tripo, Meshy, Hunyuan3D, Rodin, Higgsfield 3D): gives you a textured mesh from the reference art in minutes. Some can auto-rig the body. They **don't** produce the facial shape keys needed for lip-sync, and clothing comes out fused to the body. **Workaround that fits our code:** generate each outfit as a *whole character* (body + clothes) and put each one under its own `outfit_<id>` node, all bound to the same skeleton. The viewer swaps whole characters, so no cloth fitting is needed.
- **Blender MCP** (lets Claude run Blender through scripts): good for the mechanical, repeatable steps. Importing the meshes, transferring weights to one armature, naming the `outfit_*` nodes, building the five mouth shapes plus blink by script, setting up an Idle action, then exporting and compressing the GLB. It's **not** good at artistic sculpting.
- **Computer-use agents clicking through the Blender UI**: slow and brittle. Prefer Blender MCP.
- **Practical AI pipeline:** image-to-3D for each outfit → retopo/cleanup (an artist, or an auto-retopo tool) → Mixamo or the tool's auto-rig → Blender MCP for shape keys, naming and export → `/avatar-preview` to check. Expect 3–10 days with one person who knows basic Blender, versus 2–5 weeks for a commissioned model.
- **Quality bar:** AI meshes of faces often look uncanny up close. For a religious figure, have the face (at least) cleaned up by an artist before launch.

## Building it with Claude + Blender on your own computer

Blender MCP talks to Blender over `localhost:9876`, so this has to run in a Claude Code session **on the
computer where Blender is installed** (Claude desktop app → Code, or the `claude` CLI), not in a cloud session.

One-time setup:
1. Install the Blender MCP add-on in Blender (github.com/ahujasid/blender-mcp: download `addon.py`,
   Edit → Preferences → Add-ons → Install, enable it, then in the 3D view sidebar (N) → BlenderMCP → **Connect**).
2. Install `uv` (`brew install uv` on a Mac), then in your local clone of this repo:
   `claude mcp add blender -- uvx blender-mcp`
3. `git pull` so you have `.claude/skills/` with the Blender skills (from arjun988/blender-skills, MIT; only
   the character-relevant ones are included: blender-director, character-artist, sculpting, retopology,
   uv-workflow, texture-workflow, materials, lookdev, hair-groom, cloth-sim, rigging, animation, lighting,
   stylized-style, asset-optimization, export-pipeline, qa-review, plus shared references).

Starting prompt to paste into that session (the full version, with the four outfits described, is in `docs/AVATAR_SESSION_PROMPT.md`):

> Read docs/AVATAR_PIPELINE.md (the export contract below is what the app needs) and look at
> public/avatar/poster-divine-v2.webp as the reference. Using the Blender MCP and the blender-director,
> character-artist and rigging skills, build the Divine Krishna as a stylised youth, about 1.4 m tall:
> one armature with Spine/Chest/Head bones, face shape keys aa, oh, ou, ee, ih, blink and smile, the outfit
> under a node named `outfit_divine`, an `Idle` action, under 60k triangles, then export and compress to
> public/avatar/krishna.glb as in the "Compress" step. Work in stages and show me a render after each one
> (blockout, sculpt, textures, rig, shape keys) before moving on. This is an artistic, reverent depiction
> of Krishna for a spiritual app: keep it dignified, no caricature.

Check the result at `/avatar-preview` (`npm run dev`), then commit `public/avatar/krishna.glb`.

## Kanha, the portrait (default since 24 Dec 2026)

The design is the owner's character sheet (24 Dec 2026): crisp anime cel shading, slate-blue skin, dark
wavy hair with gold bead strings and a peacock feather, white U tilak, crescent earrings, daisy garland,
pearls, orange shawl. We redrew its front view large with Canva and rigged it in Mesh Avatar Studio. It
replaced a first portrait (soft film style, bare-shouldered) that read as clumsy rather than regal.
**Before launch, confirm we hold the rights to the sheet's art.**

- **Files:** `public/avatar/painted/kanha-v2.mavatar` (465 KB, 1320 x 1752), `poster-kanha-v2*.webp/avif` (landing
  page and the still fallback), `outfits/kanha-v2.webp` (picker). `/avatar/*` is cached by file name, so
  **new art needs a new name**. It has no 3D version: a phone that can't play it shows the still portrait.
- **Drawn shapes:** seven edits of the same picture (eyes closed, half, smiling; mouth a, a-half, i, o),
  aligned to the original to about half a pixel and used only inside the eye and mouth areas.
- **Framing:** `frame: 'portrait'` in `lib/avatar/config.ts`. It stands on the bottom of the stage, and its shoulders
  fade out (`.avatar-painted--portrait`).
- **Saved choices:** the storage key changed (`krishna.outfit.v2`, and `outfit_v2` on Android), so everyone opens on it once.
- Before a big launch, have someone from the tradition look at it (tilak, garland, ornaments).

## The other looks (alpha): the painted avatar (default) and the 2.5D cut-outs

Avatar mode has two styles, switched in the outfit sheet (**Painted** / **3D**), remembered per
device. **Painted is the default again since 15 Nov**: the first painted files had no drawn
mouth shapes, so the player warped the lips open (teeth showing), which testers found
unnatural, and 3D was the default for a few days. The current Royal and Pastoral files carry
all seven drawn variants (mouth a, a-half, i, o; eyes closed, half, smile), and the player's own
lip-sync settings look natural with them. If the painted player can't start (no WebGL, a bad
file), the panel uses 3D.

Spoken replies are **conversation, not pages** (`lib/prompts/voice.ts`, and voice versions of
the journey directives in `lib/prompts/chat.ts`): short turns that react first, a teaching told
as a story in a sentence or two, one question, no headings or citations read aloud, and no
invented names. Captions show **the sentence being spoken** (`kanha:caption` from `useTTS`), not
the whole reply.

Avatar mode is a **hands-free voice conversation** (`hooks/useVoiceConversation.ts`): it
listens on open, sends when the turn sounds finished, and listens again after he speaks.
Tapping the orb interrupts him (the rest of that reply stays silent), sends early, or pauses.

- **When a turn is over** (`lib/voice/turns.ts`): 0.7 s of silence once the recogniser has settled
  the words, 1.2 s while they are still a guess, 2.2 s after "because", "lekin", "um" and the like.
  (It was a flat 1.6 s.)
- **No gap between his sentences:** `useTTS` fetches the next one while one plays. Only one ahead,
  because speech is paid for and he may be interrupted.
- **Talking over him** works in Chrome and Edge on a computer, where the recogniser can be given an
  echo-cancelled microphone. He stops for "stop", "ruko" or two or more words that aren't his own;
  not for "haan" or "okay". If his own voice is recognised three times, the echo canceller isn't
  coping and it goes back to tapping. Phone browsers can't do this, so there it's tapping only.
- A new turn aborts the reply still being written on screen; the server finishes and saves it.
 Typing is behind the keyboard button, and shown
automatically where the browser has no speech recognition or the mic is refused.

Avatar mode opens on Kanha (above); the outfit sheet also offers Royal, Divine and Pastoral (which also shows
people there's a choice). **Divine is the Blender model only**: its painted version (the flute
art, glowing red-orange eyes) read as unsettling rather than divine and was removed. The
landing page shows Kanha since 24 Dec 2026.

### Painted (`mesh-avatar`, default)

One illustration per outfit that breathes, blinks, sways its hair and moves its mouth, drawn
with WebGL by [`mesh-avatar`](https://github.com/shinshin86/mesh-avatar-studio/tree/main/packages/runtime)
(npm `mesh-avatar`, MIT, © Yuki Shindo; one dependency, `fflate`, MIT). Component:
`components/PaintedAvatar.tsx`. Files: `public/avatar/painted/{divine,royal,pastoral}.mavatar`,
picker thumbnails in `public/avatar/outfits/`.

| Outfit | Source export | Canvas | Shipped size |
| --- | --- | --- | --- |
| Royal | `krishna-royal.mavatar` (15 Nov, with drawn variants) | 1004 × 2000 | 408 KB |
| Pastoral | `krishna-gopala.mavatar` (15 Nov, with drawn variants) | 1116 × 2000 | 313 KB |

- **Making one:** paint or generate the full-body illustration on a transparent background, open
  it in Mesh Avatar Studio (https://shinshin86.github.io/mesh-avatar-studio/), let it build the
  rig, check the motion, export `.mavatar`.
- **Shipping one:** `node scripts/pack-painted-avatar.mjs <export.mavatar> public/avatar/painted/<outfit>.mavatar`.
  It re-encodes the base picture as WebP and drops the editing-only files (`source.png`,
  thumbnail), cutting each file by ~90%, then validates the result. The test
  `__tests__/lib/avatar/config.test.ts` checks every shipped file is valid, small and has no
  `source.png`.
- **Lip-sync:** the TTS loudness drives `setVoiceLevel`, and `setSpeaking` holds through short
  pauses. Without drawn mouth shapes the player opens the painted mouth by warping it, which
  reads a little "cartoon" up close. **Drawn variants** (mouth `a`, `a_half`, `i`, `o`; eyes
  `closed`, `half`, `smile`) fix that: make them with the variant kit (mask + prompt per variant,
  in an inpainting editor that keeps the exact canvas size), import them in Studio, re-export,
  and re-run the pack script. No code change is needed; the player picks them up from the file.
- **Licence:** the runtime is MIT. Mesh Avatar Studio's face tracking (MediaPipe, Apache-2.0) is
  not used by the app. The illustrations are ours; the Studio's sample character (Miko) is not
  in this repo.
- **Framing:** the figure fills the stage from the crown to about the knees and fades out above
  the input bar (`SHOW` in `PaintedAvatar.tsx`, `.avatar-painted` in `globals.css`).
- **Check it:** `/avatar-preview` → Style, each outfit, Test voice; **Panel** shows the real avatar
  mode with the outfit sheet.

### 3D: the 2.5D cut-outs

- **Loading:** while a model downloads the stage shows only its glow, then the model fades in.
  The chat page pre-downloads the code and the first model when idle (`lib/avatar/prefetch.ts`;
  skipped on Data Saver and 2G).
- **Posters** (`public/avatar/poster-<outfit>.webp`, 720 × 1440, transparent) are only the
  fallback for phones that can't run the 3D model. Royal and Pastoral's are cut from their
  Blender renders, so the fallback never shows a different outfit. Re-cut them when a model changes.

The alpha ships three layered **2.5D cut-outs** made in Blender, one file per outfit, each used on
both themes (no painted glow; the app's stage provides the glow):
`public/avatar/krishna-divine.glb`, `krishna-royal.glb`, `krishna-pastoral.glb`.

- Flat unlit layers on a small rig (`root`, `chest`, `head`, `blink`; Divine also has
  `forearm.L/R`, `drape.L/R`, `tassel`), a `mouthOpen` shape key on the lips (`M_lip`, `M_ulip`),
  and two actions, `Idle` and `Speak` (8 s loops).
- The viewer shows them unlit and untone-mapped (true painted colour), draws the layers back to
  front, fades from `Idle` into `Speak` while the voice plays, and drives `mouthOpen` from the audio.
  It skips its procedural sway for flat models (it would skew the layers). Switching outfit loads
  that outfit's file (cached after the first time).
- Fusion is out of the alpha.
- Compressed with the command under "Compress" (2.9-4.6 MB → 220-360 KB each).
- Check a new export at `/avatar-preview` (Test voice, each outfit, both themes) before shipping.

The full 3D sculpted model described below is still the target for later.

## Export contract (what the code expects)

**File:** one per outfit (`public/avatar/krishna-<outfit>.glb`, set in `lib/avatar/config.ts`), or a single file with `outfit_*` nodes at a CDN URL in `NEXT_PUBLIC_AVATAR_MODEL_URL`. Blender's glTF exporter with default axes (Y-up, faces +Z), in metres. Krishna as a youth is about 1.3–1.5 m tall. The camera frames the full body automatically.

**Skeleton:** one armature. Standard bone names (Mixamo, Rigify or Auto-Rig Pro) are fine. The code looks for bones matching `Spine/Chest` and `Head` to add breathing and head motion.

**Face shape keys (blendshapes).** Any **one** of these naming sets works:

| Shape | Oculus visemes | ARKit | VRoid | Minimal |
|---|---|---|---|---|
| open jaw | `viseme_aa` | `jawOpen` | `Fcl_MTH_A` | `aa` |
| round "oh" | `viseme_O` | `mouthFunnel` | `Fcl_MTH_O` | `oh` |
| pucker "oo" | `viseme_U` | `mouthPucker` | `Fcl_MTH_U` | `ou` |
| spread "ee" | `viseme_E` | `mouthStretchLeft/Right` | `Fcl_MTH_E` | `ee` |
| "ih" | `viseme_I` | — | `Fcl_MTH_I` | `ih` |
| blink | — | `eyeBlinkLeft/Right` | `Fcl_EYE_Close` | `blink` |
| soft smile | — | `mouthSmileLeft/Right` | `Fcl_MTH_Fun` | `smile` |

Blender's **Faceit** add-on generates the ARKit set semi-automatically. Otherwise the five mouth shapes plus blink and smile take about a day to sculpt by hand. The smile is held at about 22% for the serene half-smile in the reference.

**Outfits:** a top-level object (an empty, or a mesh with children) per outfit, named exactly:

```
outfit_divine   outfit_royal   outfit_pastoral        (fusion: out of the alpha)
```

Every outfit mesh is skinned to the **same armature**. In Blender, use a Data Transfer modifier to copy vertex weights from the body. Accessories that change with the look (crown vs. mukut with peacock feather, flute, garlands, jewellery) go **inside** the outfit object. Body, face and hair go outside all of them. The app shows one outfit node and hides the rest. Outfits missing from the file are greyed out in the picker as "Soon", so you can ship with only `outfit_divine` and add the others later.

**Animation (optional but recommended):** an action named `Idle` with gentle breathing, weight shift and fingers on the flute, about 4–8 s looping. If there's no clip, the code adds procedural breathing and head sway.

**Materials:** standard Principled BSDF, which exports to glTF PBR.
- The iridescent silk in the reference: use the glTF **iridescence** extension (`KHR_materials_iridescence`). three.js renders it natively.
- Glowing pearls and garland: an **emissive** colour. The app adds a cool rim light for the halo outline.
- Skin: one blue tone with subtle subsurface baked into the base colour.

## Mobile budget (most users are on mid-range Android)

| | Target | Hard cap |
|---|---|---|
| Triangles (body + one visible outfit) | 30k | 60k |
| Textures | One 2048² atlas for body/face/hair, one 2048² per outfit | 4096² anywhere |
| Draw calls / materials | ≤ 12 | 20 |
| File size after compression | ≤ 6 MB | 10 MB |

Compress before shipping:

```bash
npx @gltf-transform/cli optimize krishna_source.glb public/avatar/krishna.glb \
  --compress meshopt --texture-compress webp --texture-size 2048
```

The loader already includes the Meshopt decoder. Avoid Draco and KTX2: both need extra decoder files.

## Checking a model locally

```bash
npm run dev
```

Then open <http://localhost:3000/avatar-preview>. No login is needed and it makes no LLM or TTS calls. The page shows which `outfit_*` nodes it found, lets you switch outfits, and has a **Test voice** button that plays a synthetic vowel sweep through the same lip-sync path real speech uses. The page returns 404 in production builds.

## How lip-sync works (for the curious)

The TTS audio is routed through a WebAudio `AnalyserNode` (`hooks/useTTS.ts`). On each frame, `lib/avatar/lipsync.ts` measures speech energy in three formant bands. Loudness opens the jaw; low-band dominance rounds the lips ("oh", "oo"); high-band dominance spreads them ("ee", "ih"). The result is smoothed with a fast attack and a slower release. It needs no phoneme data from the TTS provider, so switching between Polly, Google and Sarvam never affects the avatar.
