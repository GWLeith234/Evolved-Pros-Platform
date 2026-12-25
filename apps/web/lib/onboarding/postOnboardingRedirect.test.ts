import { describe, expect, it } from 'vitest'
import {
  POST_ONBOARDING_COOKIE,
  readPostOnboardingCookie,
  safePostOnboardingPath,
} from './postOnboardingRedirect'

describe('safePostOnboardingPath', () => {
  it('keeps a same-origin relative lesson path', () => {
    expect(safePostOnboardingPath('/academy/master-sales-series/module-1/lesson-01')).toBe(
      '/academy/master-sales-series/module-1/lesson-01',
    )
  })

  it('rejects absolute, protocol-relative, and auth paths', () => {
    expect(safePostOnboardingPath('https://evil.example/phish')).toBeNull()
    expect(safePostOnboardingPath('//evil.example')).toBeNull()
    expect(safePostOnboardingPath('/login')).toBeNull()
    expect(safePostOnboardingPath('/onboarding')).toBeNull()
    expect(safePostOnboardingPath('/api/onboarding/complete')).toBeNull()
    expect(safePostOnboardingPath('')).toBeNull()
  })
})

describe('readPostOnboardingCookie', () => {
  it('reads and validates the short-lived cookie', () => {
    const cookies: Record<string, string> = {
      [POST_ONBOARDING_COOKIE]: encodeURIComponent('/academy/master-sales-series/module-1/lesson-01'),
    }
    expect(readPostOnboardingCookie(name => cookies[name])).toBe(
      '/academy/master-sales-series/module-1/lesson-01',
    )
  })
})
