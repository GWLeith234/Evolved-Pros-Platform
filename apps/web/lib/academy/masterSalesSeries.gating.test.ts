import { describe, expect, it } from 'vitest'
import { canOpenLesson, canOpenSeriesLesson } from '@/lib/entitlements'

const SERIES = 'master-sales-series'

function open(opts: {
  tier: string | null
  tierStatus?: string | null
  moduleNumber: number
  lessonRequiredTier: string
}) {
  return canOpenSeriesLesson({
    tier: opts.tier,
    tierStatus: opts.tierStatus,
    courseSlug: SERIES,
    moduleNumber: opts.moduleNumber,
    lessonRequiredTier: opts.lessonRequiredTier,
    courseRequiredTier: 'community',
  })
}

describe('Master Sales Series gating matrix', () => {
  const tiers = ['community', 'vip', 'pro'] as const
  const statuses = ['active', 'past_due'] as const

  for (const tier of tiers) {
    for (const status of statuses) {
      it(`${tier} ${status} Module 1`, () => {
        const allowed = open({
          tier,
          tierStatus: status,
          moduleNumber: 1,
          lessonRequiredTier: 'community',
        })
        if (status === 'past_due') {
          expect(allowed).toBe(true)
        } else {
          expect(allowed).toBe(true)
        }
      })

      it(`${tier} ${status} Modules 2-5`, () => {
        const allowed = open({
          tier,
          tierStatus: status,
          moduleNumber: 2,
          lessonRequiredTier: 'vip',
        })
        if (status === 'past_due' || tier === 'community') {
          expect(allowed).toBe(false)
        } else {
          expect(allowed).toBe(true)
        }
      })
    }
  }

  it('locks anonymous viewers on every module', () => {
    expect(open({ tier: null, moduleNumber: 1, lessonRequiredTier: 'community' })).toBe(false)
    expect(open({ tier: null, moduleNumber: 3, lessonRequiredTier: 'vip' })).toBe(false)
  })

  it('fails closed on unknown module number or tier', () => {
    expect(open({ tier: 'vip', tierStatus: 'active', moduleNumber: 9, lessonRequiredTier: 'vip' })).toBe(false)
    expect(open({ tier: 'enterprise', tierStatus: 'active', moduleNumber: 1, lessonRequiredTier: 'community' })).toBe(false)
  })

  it('leaves existing pillar canOpenLesson behavior unchanged', () => {
    expect(canOpenLesson({
      tier: 'community',
      requiredTier: 'vip',
      courseSlug: 'foundation',
      pillarNumber: 1,
      sortOrder: 1,
    })).toBe(true)
    expect(canOpenLesson({
      tier: 'community',
      requiredTier: 'vip',
      courseSlug: 'identity',
      sortOrder: 1,
    })).toBe(false)
    expect(canOpenSeriesLesson({
      tier: 'community',
      courseSlug: 'foundation',
      moduleNumber: 1,
      lessonRequiredTier: 'vip',
      courseRequiredTier: 'vip',
      pillarNumber: 1,
      sortOrder: 1,
    })).toBe(true)
  })
})
