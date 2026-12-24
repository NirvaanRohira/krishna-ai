import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { unpackAvatar, validateAvatarFiles } from 'mesh-avatar'
import {
  OUTFITS, loadSavedOutfit, saveOutfit, outfitsPresentInModel, DEFAULT_OUTFIT_ID, BASE_MODEL_OUTFIT_ID, avatarModelUrl, outfitsWithModels,
  loadSavedStyle, saveStyle, paintedAvatarUrl, paintedFrame, rendererFor, DEFAULT_AVATAR_STYLE,
} from '@/lib/avatar/config'

describe('avatar config', () => {
  beforeEach(() => window.localStorage.clear())

  it('ships the outfits, Kanha first (Fusion is out of the alpha)', () => {
    expect(OUTFITS.map((o) => o.id)).toEqual(['kanha', 'royal', 'divine', 'pastoral'])
  })

  it('avatar mode opens on Kanha; Divine stays the base model look', () => {
    expect(DEFAULT_OUTFIT_ID).toBe('kanha')
    expect(BASE_MODEL_OUTFIT_ID).toBe('divine')
  })

  it('remembers the chosen outfit and ignores unknown ids', () => {
    expect(loadSavedOutfit()).toBe(DEFAULT_OUTFIT_ID)
    saveOutfit('royal')
    expect(loadSavedOutfit()).toBe('royal')
    window.localStorage.setItem('krishna.outfit.v2', 'nonexistent')
    expect(loadSavedOutfit()).toBe(DEFAULT_OUTFIT_ID)
  })

  it('everyone sees the new Kanha once, whatever they had picked before it arrived', () => {
    window.localStorage.setItem('krishna.outfit', 'pastoral')
    expect(loadSavedOutfit()).toBe('kanha')
  })

  it('detects which outfits a GLB actually contains from its node names', () => {
    expect(outfitsPresentInModel(['Armature', 'outfit_divine', 'outfit_royal', 'Body'])).toEqual(['royal', 'divine'])
  })

  it('a model with no outfit nodes is one look: Divine', () => {
    expect(outfitsPresentInModel(['Krishna_Rig', 'Krishna', 'root', 'chest', 'head'])).toEqual(['divine'])
  })

  it('each outfit has its own model file, used on both themes', () => {
    expect(avatarModelUrl('divine')).toBe('/avatar/krishna-divine.glb')
    expect(avatarModelUrl('royal')).toBe('/avatar/krishna-royal.glb')
    expect(avatarModelUrl('pastoral')).toBe('/avatar/krishna-pastoral.glb')
    expect(avatarModelUrl('fusion')).toBe('/avatar/krishna-divine.glb') // unknown → the default look
    // Kanha is painted only: no model, and never another look's model in his place.
    expect(avatarModelUrl('kanha')).toBeNull()
    expect(outfitsWithModels()).toEqual(['royal', 'divine', 'pastoral'])
  })

  it('painted is the default style (drawn mouths since 15 Nov), remembered, unknown values ignored', () => {
    expect(DEFAULT_AVATAR_STYLE).toBe('painted')
    expect(loadSavedStyle()).toBe('painted')
    saveStyle('3d')
    expect(loadSavedStyle()).toBe('3d')
    window.localStorage.setItem('krishna.avatarStyle', 'video')
    expect(loadSavedStyle()).toBe('painted')
  })

  it('the painted looks carry drawn mouth and eye shapes (natural lip-sync)', () => {
    for (const o of OUTFITS.filter((x) => x.painted)) {
      const files = unpackAvatar(new Uint8Array(readFileSync(join(process.cwd(), 'public', o.painted!))))
      for (const v of ['mouth_a', 'mouth_a_half', 'mouth_i', 'mouth_o', 'eyes_closed_0', 'eyes_half_0', 'eyes_smile_0']) {
        expect(Object.keys(files), `${o.id} ${v}`).toContain(`built/sprites/${v}.png`)
      }
    }
  })

  it('draws each outfit with the chosen style, and falls back to what the outfit has', () => {
    expect(rendererFor('kanha', '3d')).toBe('painted')
    expect(paintedFrame('kanha')).toBe('portrait')
    expect(paintedFrame('royal')).toBe('figure')
    expect(rendererFor('royal', 'painted')).toBe('painted')
    expect(rendererFor('royal', '3d')).toBe('3d')
    expect(paintedAvatarUrl('pastoral')).toBe('/avatar/painted/pastoral.mavatar')
    expect(paintedAvatarUrl('fusion')).toBeNull()
    // Divine is the Blender model only, whatever style is chosen.
    expect(paintedAvatarUrl('divine')).toBeNull()
    expect(rendererFor('divine', 'painted')).toBe('3d')
    expect(rendererFor('fusion', 'painted')).toBe('3d')
  })

  it('every outfit has a picture for the picker, and a model or a painted file, all on disk', () => {
    for (const o of OUTFITS) {
      for (const f of [o.thumbnail ?? o.poster, o.model ?? o.painted, o.painted ?? o.model]) {
        expect(f, `${o.id}`).toBeTruthy()
        expect(existsSync(join(process.cwd(), 'public', f!)), f).toBe(true)
      }
    }
  })

  it('the painted files are valid playback archives without the source illustration', () => {
    for (const o of OUTFITS.filter((x) => x.painted)) {
      const bytes = new Uint8Array(readFileSync(join(process.cwd(), 'public', o.painted!)))
      const files = unpackAvatar(bytes)
      expect(validateAvatarFiles(files), o.id).toEqual([])
      expect(Object.keys(files)).not.toContain('source.png')
      expect(bytes.byteLength, `${o.id} stays small`).toBeLessThan(600_000)
    }
  })

  it('every outfit has its own full-figure poster on disk (the fallback never shows another outfit)', () => {
    for (const o of OUTFITS) {
      expect(o.poster, o.id).toBeTruthy()
      expect(existsSync(join(process.cwd(), 'public', o.poster!)), o.poster).toBe(true)
    }
    expect(new Set(OUTFITS.map((o) => o.poster)).size).toBe(OUTFITS.length)
  })
})
