'use client'
import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  LOGIN_NEW_HERE,
  SIGNUP_ALREADY_MEMBER,
  SIGNUP_ALREADY_MEMBER_ACTION,
  SIGNUP_ALREADY_MEMBER_PROMPT,
  gatedIntentFor,
  loginReturnPath,
  loginSwitchHref,
} from '@/lib/auth/gatedIntent'
import { loginCopyFor, resolveLoginMode } from '@/lib/auth/loginCopy'
import { GatedIntentWall } from '@/components/auth/GatedIntentWall'
import {
  EMAIL_ALREADY_REGISTERED,
  SIGNUP_CONFIRM_EMAIL,
  humanizeAuthError,
  passwordAuthMethodFor,
} from '@/lib/auth/passwordAuth'
import { SIGNUP_SEND_FAILED } from '@/lib/auth/signup'
import { requestJoinProvision, shouldProvisionJoin } from '@/lib/crm/join'
import { authCallbackUrl } from '@/lib/auth/authOrigin'
import { MAGIC_LINK_SEND_FAILED, loginErrorFromQuery } from '@/lib/auth/magicLink'
import { LogoMark } from '@/components/ui/LogoMark'
import { trackSignUp } from '@/lib/analytics/events'

function Spinner() {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      style={{ animation: 'loginSpin 0.8s linear infinite', marginRight: 8, verticalAlign: '-2px' }}
    >
      <path d="M12 3a9 9 0 0 1 9 9" />
      <style>{`@keyframes loginSpin { to { transform: rotate(360deg); } }`}</style>
    </svg>
  )
}

export function LoginForm() {
  const searchParams = useSearchParams()
  // DOORS-1 — /join and /signup 308 here with ?mode=signup, so this screen has
  // to greet a first-time visitor as well as a returning member. The heading
  // and submit label come from lib/auth/loginCopy.ts, the same module
  // page.tsx's generateMetadata reads, so the tab title and the button can
  // never drift apart.
  const mode = resolveLoginMode(searchParams.get('mode'))
  const copy = loginCopyFor(mode, searchParams.get('tier'))
  // Middleware writes ?redirect=. Shared /events links may use ?next=.
  const nextPath = loginReturnPath(
    searchParams.get('redirect'),
    searchParams.get('next'),
  )
  const intent = gatedIntentFor(nextPath)
  const callbackUrl = `/auth/callback?next=${encodeURIComponent(nextPath)}`
  // Always www on the brand hosts. window.location.origin is how a
  // platform (or apex) session wrote a PKCE cookie the callback on www
  // could not read.
  const emailRedirectTo = authCallbackUrl(nextPath)
  const [tab, setTab] = useState<'password' | 'magic'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [sent, setSent] = useState<'magic' | 'confirm' | false>(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(() =>
    loginErrorFromQuery(searchParams.get('error')),
  )
  const [forgotSent, setForgotSent] = useState(false)
  const [forgotError, setForgotError] = useState<string | null>(null)
  // Honeypot. Bots fill `website`; people never see it. The server treats a
  // non-empty value as a bot on /api/auth/magic-link and /api/auth/provision.
  const [website, setWebsite] = useState('')

  async function handlePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!email.trim() || !password.trim()) return
    const trap = honeypotFrom(e.currentTarget, website)
    setLoading(true)
    setError(null)
    const supabase = createClient()
    const emailNorm = email.trim().toLowerCase()
    // QA-FUNNEL-1 — the heading already said "Create account"; the submit
    // used to call signInWithPassword anyway. Branch here, and never fall
    // through from signup to signIn (lib/auth/passwordAuth.ts).
    //
    // Create-account posts to /api/auth/signup. A browser PKCE confirmation
    // email fails with access_denied when the link is opened in a fresh window.
    if (passwordAuthMethodFor(mode) === 'signUp') {
      if (trap.trim() !== '') {
        await requestJoinProvision(emailNorm, trap, searchParams.get('source') ?? undefined)
        setLoading(false)
        setSent('confirm')
        return
      }
      let sendFailed = false
      try {
        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: emailNorm,
            password,
            next: nextPath,
            website: trap,
          }),
        })
        if (!res.ok) {
          const data = (await res.json().catch(() => null)) as { error?: string } | null
          if (res.status === 409 || data?.error === 'already_registered') {
            setError(EMAIL_ALREADY_REGISTERED)
          } else {
            setError(data?.error ? humanizeAuthError(data.error, 'signup') : SIGNUP_SEND_FAILED)
          }
          sendFailed = true
        }
      } catch {
        setError(SIGNUP_SEND_FAILED)
        sendFailed = true
      }
      if (sendFailed) {
        setLoading(false)
        return
      }
      if (shouldProvisionJoin({ mode, kind: 'password-signup', outcome: 'confirmEmail' })) {
        await requestJoinProvision(emailNorm, trap, searchParams.get('source') ?? undefined)
      }
      trackSignUp({
        method: 'password',
        source: searchParams.get('source') ?? undefined,
        tier: searchParams.get('tier') ?? 'community',
      })
      setLoading(false)
      setSent('confirm')
      return
    }

    const { error: err } = await supabase.auth.signInWithPassword({
      email: emailNorm,
      password,
    })
    setLoading(false)
    if (err) {
      setError(humanizeAuthError(err.message, 'signin'))
      return
    }
    window.location.href = callbackUrl
  }

  async function handleMagicLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!email.trim()) return
    const trap = honeypotFrom(e.currentTarget, website)
    setLoading(true)
    setError(null)
    const emailNorm = email.trim().toLowerCase()
    let sendFailed = false
    try {
      const res = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailNorm, next: nextPath, website: trap }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null
        setError(data?.error ? humanizeAuthError(data.error, mode) : MAGIC_LINK_SEND_FAILED)
        sendFailed = true
      }
    } catch {
      setError(MAGIC_LINK_SEND_FAILED)
      sendFailed = true
    }
    if (sendFailed) {
      setLoading(false)
      return
    }
    if (shouldProvisionJoin({ mode, kind: 'magic-otp' })) {
      await requestJoinProvision(emailNorm, trap, searchParams.get('source') ?? undefined)
    }
    if (mode === 'signup') {
      trackSignUp({
        method: 'magic_link',
        source: searchParams.get('source') ?? undefined,
        tier: searchParams.get('tier') ?? 'community',
      })
    }
    setLoading(false)
    setSent('magic')
  }

  async function handleForgotPassword() {
    setForgotError(null)
    setForgotSent(false)
    if (!email.trim()) {
      setForgotError('Please enter your email address first.')
      return
    }
    const supabase = createClient()
    const { error: err } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo: emailRedirectTo }
    )
    if (err) {
      setForgotError(err.message)
      return
    }
    setForgotSent(true)
  }

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4"
      style={{ backgroundColor: 'var(--navy-dark)' }}
    >
      <div className="w-full max-w-[400px] bg-white rounded-lg overflow-hidden shadow-2xl">
        <div className="h-1 bg-red-hot" />
        <div className="px-8 py-10">
          <div className="mb-8 flex justify-center">
            <LogoMark variant="dark" height={56} />
          </div>

          {sent ? (
            <div className="text-center py-4">
              <h2 className="text-[color:var(--navy)] text-2xl mb-3" style={{ fontFamily: '"Playfair Display", Georgia, serif', fontWeight: 700 }}>
                Check your inbox.
              </h2>
              <p className="text-muted text-sm">
                {sent === 'confirm' ? SIGNUP_CONFIRM_EMAIL : `A login link is on its way to ${email}`}
              </p>
            </div>
          ) : (
            <>
              <h2
                className="text-navy-dark text-3xl font-bold mb-6"
                style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
              >
                {intent?.id === 'events' ? intent.headline : copy.heading}
              </h2>

              {intent ? <GatedIntentWall intent={intent} /> : null}

              {/* Tabs */}
              <div className="flex mb-6 border border-[rgba(27,60,90,0.12)] rounded overflow-hidden">
                <button
                  type="button"
                  onClick={() => { setTab('password'); setError(null) }}
                  className="flex-1 min-h-[44px] py-2 text-xs font-bold tracking-wider transition-colors"
                  style={{
                    fontFamily: '"Barlow Condensed", sans-serif',
                    backgroundColor: tab === 'password' ? 'var(--navy)' : 'transparent',
                    color: tab === 'password' ? 'var(--white)' : 'var(--auth-ink)',
                  }}
                >
                  PASSWORD
                </button>
                <button
                  type="button"
                  onClick={() => { setTab('magic'); setError(null) }}
                  className="flex-1 min-h-[44px] py-2 text-xs font-bold tracking-wider transition-colors"
                  style={{
                    fontFamily: '"Barlow Condensed", sans-serif',
                    backgroundColor: tab === 'magic' ? 'var(--navy)' : 'transparent',
                    color: tab === 'magic' ? 'var(--white)' : 'var(--auth-ink)',
                  }}
                >
                  MAGIC LINK
                </button>
              </div>

              {error && (
                <p
                  role="alert"
                  aria-live="polite"
                  className="text-red-hot text-sm rounded bg-[rgba(239,14,48,0.06)] px-3 py-2 border border-[rgba(239,14,48,0.15)] mb-4"
                >
                  {error}
                </p>
              )}

              {tab === 'password' ? (
                <form onSubmit={handlePassword} className="space-y-4">
                  <div>
                    <label className="block text-[color:var(--navy)] text-xs font-bold tracking-widest mb-1" style={{ fontFamily: '"Barlow Condensed", sans-serif' }}>
                      EMAIL ADDRESS
                    </label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      required
                      className="w-full min-h-[44px] border border-[rgba(27,60,90,0.18)] rounded px-3 py-2 text-sm text-[color:var(--navy)] focus:outline-none focus:border-teal-legacy"
                      style={{ backgroundColor: '#fff', colorScheme: 'light' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[color:var(--navy)] text-xs font-bold tracking-widest mb-1" style={{ fontFamily: '"Barlow Condensed", sans-serif' }}>
                      PASSWORD
                    </label>
                    <div className="relative">
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        required
                        className="w-full min-h-[44px] border border-[rgba(27,60,90,0.18)] rounded px-3 py-2 pr-12 text-sm text-[color:var(--navy)] focus:outline-none focus:border-teal-legacy"
                        style={{ backgroundColor: '#fff', colorScheme: 'light' }}
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setShowPassword(v => !v)}
                        className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center transition-colors"
                        style={{ color: 'var(--muted)' }}
                        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--navy)' }}
                        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--muted)' }}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                            <line x1="1" y1="1" x2="23" y2="23"/>
                          </svg>
                        ) : (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                            <circle cx="12" cy="12" r="3"/>
                          </svg>
                        )}
                      </button>
                    </div>
                    {mode !== 'signup' ? (
                    <div className="mt-1.5 flex items-center justify-between">
                      <div>
                        {forgotSent && (
                          <p className="text-[10px]" style={{ color: 'var(--success-green)' }}>
                            Password reset email sent. Check your inbox.
                          </p>
                        )}
                        {forgotError && (
                          <p className="text-[10px]" style={{ color: 'var(--brand-red-hot)' }}>
                            {forgotError}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-xs transition-colors ml-auto"
                        style={{ color: 'rgba(27,60,90,0.5)' }}
                        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'rgba(27,60,90,0.8)' }}
                        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'rgba(27,60,90,0.5)' }}
                      >
                        Forgot password?
                      </button>
                    </div>
                    ) : null}
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    aria-busy={loading}
                    className={`ep-on-accent w-full py-3 rounded font-bold uppercase tracking-wider text-sm text-white transition-all disabled:opacity-50 ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
                    style={{ fontFamily: '"Barlow Condensed", sans-serif', backgroundColor: 'var(--brand-red-aa)' }}
                  >
                    {loading ? (<><Spinner />{mode === 'signup' ? 'Creating account…' : 'Signing in…'}</>) : copy.submit}
                  </button>
                  <LoginHoneypot value={website} onChange={setWebsite} />
                  <AuthModeSwitch mode={mode} redirect={nextPath} />
                </form>
              ) : (
                <form onSubmit={handleMagicLink} className="space-y-4">
                  <p className="text-[11px] mb-2" style={{ color: 'rgba(27,60,90,0.5)' }}>
                    We&apos;ll email you a one-click login link. No password needed.
                  </p>
                  <div>
                    <label className="block text-[color:var(--navy)] text-xs font-bold tracking-widest mb-1" style={{ fontFamily: '"Barlow Condensed", sans-serif' }}>
                      EMAIL ADDRESS
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      required
                      className="w-full min-h-[44px] border border-[rgba(27,60,90,0.18)] rounded px-3 py-2 text-sm text-[color:var(--navy)] focus:outline-none focus:border-teal-legacy"
                      style={{ backgroundColor: '#fff', colorScheme: 'light' }}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    aria-busy={loading}
                    className={`ep-on-accent w-full py-3 rounded font-bold uppercase tracking-wider text-sm text-white transition-all disabled:opacity-50 ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
                    style={{ fontFamily: '"Barlow Condensed", sans-serif', backgroundColor: 'var(--brand-red-aa)' }}
                  >
                    {loading ? (<><Spinner />Sending…</>) : 'Send Login Link →'}
                  </button>
                  <LoginHoneypot value={website} onChange={setWebsite} />
                  <AuthModeSwitch mode={mode} redirect={nextPath} />
                </form>
              )}
            </>
          )}
        </div>
        <div className="px-8 py-4 border-t text-center" style={{ borderColor: 'rgba(27,60,90,0.08)', backgroundColor: 'rgba(27,60,90,0.02)' }}>
          <p className="text-xs" style={{ color: 'var(--auth-ink)' }}>
            Access is granted through your Evolved Pros membership.{' '}
            <a href="/pricing" className="underline hover:text-[color:var(--navy)] transition-colors" style={{ color: 'var(--auth-ink)' }}>View pricing</a>
          </p>
        </div>
      </div>
    </div>
  )
}

/** Prefer the live form field so a bot that sets `.value` without React still trips it. */
function honeypotFrom(form: HTMLFormElement, state: string): string {
  const raw = new FormData(form).get('website')
  const fromForm = typeof raw === 'string' ? raw : ''
  return fromForm.trim() !== '' ? fromForm : state
}

function LoginHoneypot({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <input
      type="text"
      name="website"
      defaultValue={value}
      onChange={e => onChange(e.target.value)}
      tabIndex={-1}
      autoComplete="off"
      aria-hidden="true"
      className="ep-media-brief-hp"
    />
  )
}

function AuthModeSwitch({
  mode,
  redirect,
}: {
  mode: 'signin' | 'signup'
  redirect: string
}) {
  if (mode === 'signup') {
    return (
      <p className="text-center text-sm pt-1" style={{ color: 'rgba(27,60,90,0.65)' }}>
        {SIGNUP_ALREADY_MEMBER_PROMPT}{' '}
        <a
          href={loginSwitchHref(redirect, 'signin')}
          className="underline hover:text-[color:var(--navy)] transition-colors"
        >
          {SIGNUP_ALREADY_MEMBER_ACTION}
        </a>
        <span className="sr-only">{SIGNUP_ALREADY_MEMBER}</span>
      </p>
    )
  }

  return (
    <p className="text-center text-sm pt-1" style={{ color: 'rgba(27,60,90,0.65)' }}>
      <a
        href={loginSwitchHref(redirect, 'signup')}
        className="underline hover:text-[color:var(--navy)] transition-colors"
      >
        {LOGIN_NEW_HERE}
      </a>
    </p>
  )
}
