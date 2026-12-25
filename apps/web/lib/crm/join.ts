/**
 * Join / signup CRM intake (Phase B).
 *
 * /join and /signup 308 to /login?mode=signup. After password signUp or a
 * magic-link send in signup mode, the client posts /api/auth/provision.
 * onboarding/complete is the backstop for anyone who skipped the client hook.
 *
 * Tag: `join`. New rows land in community (free membership). Existing paid
 * or comped rows are never demoted.
 */

import type { LoginMode } from '@/lib/auth/loginCopy'
import type { SignUpOutcome } from '@/lib/auth/passwordAuth'
import {
  JOIN_SOURCE,
  JOIN_TAG,
  isoDay,
  notifyIntakeAdmins,
  upsertIntakeProspect,
  type IntakeDb,
  type IntakeUpsertOutcome,
  type NotifyOutcome,
} from './intake'

const EMAIL_MAX = 320
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export { JOIN_SOURCE, JOIN_TAG }

export type JoinValidation =
  | { kind: 'ok'; email: string }
  | { kind: 'invalid'; error: string }
  | { kind: 'bot' }

export function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? ''
  const cleaned = local.replace(/[._+]+/g, ' ').replace(/\s+/g, ' ').trim()
  return cleaned || 'New member'
}

export function validateJoinEmail(body: {
  email?: unknown
  website?: unknown
}): JoinValidation {
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return { kind: 'bot' }
  }
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, EMAIL_MAX) : ''
  if (!email || !EMAIL_RE.test(email)) {
    return { kind: 'invalid', error: 'A valid email address is required.' }
  }
  return { kind: 'ok', email }
}

export function shouldProvisionJoin(opts: {
  mode: LoginMode
  kind: 'password-signup' | 'magic-otp'
  outcome?: SignUpOutcome
}): boolean {
  if (opts.mode !== 'signup') return false
  if (opts.kind === 'magic-otp') return true
  return opts.outcome === 'signedIn' || opts.outcome === 'confirmEmail'
}

export function buildJoinNotesBlock(now: Date): string {
  return `[${isoDay(now)}] Join / signup`
}

export function joinNotificationCopy(email: string, fullName?: string | null): {
  title: string
  body: string
} {
  const parts = fullName && fullName !== displayNameFromEmail(email)
    ? [`Name: ${fullName}`, `Email: ${email}`]
    : [`Email: ${email}`]
  const summary = parts.join(' · ')
  return {
    title: `New join: ${summary}`,
    body: summary,
  }
}

export interface JoinWrite {
  email: string
  full_name?: string | null
  user_id?: string | null
  source?: string | null
}

export async function upsertJoinProspect(
  db: IntakeDb,
  input: JoinWrite,
  now: Date = new Date(),
): Promise<IntakeUpsertOutcome> {
  const full_name = (input.full_name ?? '').trim() || displayNameFromEmail(input.email)
  return upsertIntakeProspect(
    db,
    {
      email: input.email,
      full_name,
      user_id: input.user_id ?? null,
      source: (input.source ?? '').trim() || JOIN_SOURCE,
      tags: [JOIN_TAG],
      notesBlock: buildJoinNotesBlock(now),
      stage: 'community',
      consent_basis: 'express',
      keynote_interest: false,
      promoteStage: 'community',
    },
    now,
  )
}

export async function notifyJoinAdmins(
  db: IntakeDb,
  input: JoinWrite,
): Promise<NotifyOutcome> {
  const full_name = (input.full_name ?? '').trim() || null
  return notifyIntakeAdmins(db, joinNotificationCopy(input.email, full_name))
}

/** Skip the bell when the join tag was already on the row. */
export function shouldNotifyJoinBackstop(outcome: IntakeUpsertOutcome): boolean {
  return outcome.kind !== 'error' && outcome.addedTags.includes(JOIN_TAG)
}

/** Admin bell only when this write newly applied the join tag. */
export async function notifyJoinIfNew(
  db: IntakeDb,
  input: JoinWrite,
  outcome: IntakeUpsertOutcome,
): Promise<NotifyOutcome> {
  if (!shouldNotifyJoinBackstop(outcome)) return { notified: 0 }
  return notifyJoinAdmins(db, input)
}

/** Cap so a slow CRM write cannot hold the signup redirect open. */
export const JOIN_PROVISION_TIMEOUT_MS = 4000

/**
 * Best-effort CRM hook. keepalive lets the POST finish if the page navigates.
 * Callers should await this before a hard redirect so the request is not aborted.
 */
export async function requestJoinProvision(
  email: string,
  website = '',
  source?: string,
): Promise<void> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), JOIN_PROVISION_TIMEOUT_MS)
  try {
    await fetch('/api/auth/provision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, website, source }),
      keepalive: true,
      signal: ctrl.signal,
    })
  } catch {
    // Best-effort. Signup must not fail because CRM is down.
  } finally {
    clearTimeout(timer)
  }
}
