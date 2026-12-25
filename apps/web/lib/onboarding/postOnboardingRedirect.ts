/**
 * Short-lived post-onboarding return path.
 *
 * Middleware writes `ep_post_onboarding_redirect` when an unfinished member
 * is sent to /onboarding. Completing onboarding reads the cookie, validates
 * it as a safe relative path, then lands on that destination instead of
 * dropping the member on /home or /academy/foundation.
 */

import { safeRedirectPath } from '@/lib/auth/safeRedirect'

export const POST_ONBOARDING_COOKIE = 'ep_post_onboarding_redirect'
export const POST_ONBOARDING_MAX_AGE_SECONDS = 60 * 60

export function safePostOnboardingPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null
  const decoded = (() => {
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  })()
  const safe = safeRedirectPath(decoded, '')
  if (!safe || safe === '/onboarding' || safe.startsWith('/onboarding?')) return null
  if (safe.startsWith('/login') || safe.startsWith('/api/')) return null
  return safe
}

export function postOnboardingCookieOptions(secure: boolean): {
  maxAge: number
  path: string
  sameSite: 'lax'
  secure: boolean
  httpOnly: boolean
} {
  return {
    maxAge: POST_ONBOARDING_MAX_AGE_SECONDS,
    path: '/',
    sameSite: 'lax',
    secure,
    httpOnly: false,
  }
}

export function readPostOnboardingCookie(
  getCookie: (name: string) => string | undefined,
): string | null {
  return safePostOnboardingPath(getCookie(POST_ONBOARDING_COOKIE))
}

export function readClientPostOnboardingRedirect(): string | null {
  if (typeof document === 'undefined') return null
  const parts = document.cookie.split(';')
  for (const part of parts) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    if (part.slice(0, idx).trim() === POST_ONBOARDING_COOKIE) {
      return safePostOnboardingPath(part.slice(idx + 1).trim())
    }
  }
  return null
}

export function clearClientPostOnboardingRedirect(): void {
  if (typeof document === 'undefined') return
  document.cookie = `${POST_ONBOARDING_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`
}
