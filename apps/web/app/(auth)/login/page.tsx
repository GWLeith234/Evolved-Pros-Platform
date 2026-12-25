import type { Metadata } from 'next'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { loginReturnPath } from '@/lib/auth/gatedIntent'
import { loginCopyFor } from '@/lib/auth/loginCopy'
import { LOGIN_DOCUMENT_ROBOTS } from '@/lib/seo/publicRoutes'
import { PublicFooter } from '@/components/layout/PublicFooter'
import { LoginForm } from './LoginForm'

interface LoginSearchParams {
  // Next's real runtime shape — a repeated param arrives as string[]. Typing
  // either of these as plain string compiles fine and then misbehaves at
  // request time.
  redirect?: string | string[]
  next?: string | string[]
  mode?: string | string[]
  tier?: string | string[]
  source?: string | string[]
}

/**
 * SPRINT DOORS-1 — was a static `metadata` object hardcoded to
 * 'Sign In — Evolved Pros'. /join and /signup now 308 here with ?mode=signup,
 * and a static export cannot see that, so every /join arrival got a browser
 * tab (and a shared-link preview) telling them to sign in. generateMetadata
 * reads the param; the copy itself lives in lib/auth/loginCopy.ts, which is
 * where LoginForm reads it too, so the tab and the button cannot disagree.
 */
export async function generateMetadata(
  props: {
    searchParams: Promise<LoginSearchParams>
  }
): Promise<Metadata> {
  const searchParams = await props.searchParams;
  return {
    title: loginCopyFor(searchParams.mode, searchParams.tier).metaTitle,
    robots: LOGIN_DOCUMENT_ROBOTS,
  }
}

export default async function LoginPage(
  props: {
    searchParams: Promise<LoginSearchParams>
  }
) {
  const searchParams = await props.searchParams;
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  // Already signed in — honour ?redirect= too, so a member who lands here with
  // a live session (stale 401, back button, shared link) still reaches the page
  // they were headed for rather than /home.
  if (user) redirect(loginReturnPath(searchParams.redirect, searchParams.next))

  // Wraps LoginForm so its useSearchParams() read of ?mode=signup
  // can't make the prerendered HTML disagree with the hydrated client (#425).
  //
  // SPRINT FOOTER-1 — /login is outside the (public) route group, so it mounts
  // the global footer itself. LoginForm's shell is a fixed-dark navy card that
  // does NOT flip with the theme, so the footer is pinned dark (tone="dark")
  // to match rather than turning parchment underneath it.
  return (
    <div style={{ background: 'var(--navy-dark)' }}>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
      <PublicFooter tone="dark" />
    </div>
  )
}
