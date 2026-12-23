import { describe, it, expect } from 'vitest'
import { getGuardrailResponse, GUARDRAIL_CATEGORIES } from '@/lib/guardrails/responses'

describe('getGuardrailResponse', () => {
  it('returns undefined for SAFE (no interception needed)', () => {
    expect(getGuardrailResponse('SAFE')).toBeUndefined()
  })

  it('returns CRISIS response containing iCall number 9152987821', () => {
    const res = getGuardrailResponse('CRISIS')
    expect(res).toBeDefined()
    expect(res).toContain('9152987821')
  })

  it('returns MEDICAL response mentioning a doctor', () => {
    const res = getGuardrailResponse('MEDICAL')
    expect(res).toBeDefined()
    expect(res!.toLowerCase()).toContain('doctor')
  })

  it('returns LEGAL_FINANCIAL response pointing to an adviser or lawyer', () => {
    const res = getGuardrailResponse('LEGAL_FINANCIAL')
    expect(res).toBeDefined()
    expect(res!.toLowerCase()).toMatch(/adviser|lawyer/)
  })

  it('returns DIVINITY_CLAIM response mentioning AI', () => {
    const res = getGuardrailResponse('DIVINITY_CLAIM')
    expect(res).toBeDefined()
    expect(res!.toUpperCase()).toContain('AI')
  })

  it('returns POLITICAL response', () => {
    const res = getGuardrailResponse('POLITICAL')
    expect(res).toBeDefined()
    expect(res!.length).toBeGreaterThan(10)
  })

  it('exports the full list of guardrail categories', () => {
    expect(GUARDRAIL_CATEGORIES).toContain('SAFE')
    expect(GUARDRAIL_CATEGORIES).toContain('CRISIS')
    expect(GUARDRAIL_CATEGORIES).toContain('MEDICAL')
    expect(GUARDRAIL_CATEGORIES).toContain('LEGAL_FINANCIAL')
    expect(GUARDRAIL_CATEGORIES).toContain('DIVINITY_CLAIM')
    expect(GUARDRAIL_CATEGORIES).toContain('POLITICAL')
  })

  it('always includes 112 and 181 when someone is being hurt at home, whatever the category', () => {
    for (const category of GUARDRAIL_CATEGORIES.filter((c) => c !== 'SAFE')) {
      for (const lang of ['en', 'hi'] as const) {
        const res = getGuardrailResponse(category, lang, true)
        expect(res, `${category} ${lang}`).toMatch(/112[\s\S]*181/)
        if (category === 'CRISIS') expect(res).toMatch(/14416[\s\S]*9152987821/)
      }
    }
    expect(getGuardrailResponse('SAFE', 'en', true)).toBeUndefined()
  })
})
