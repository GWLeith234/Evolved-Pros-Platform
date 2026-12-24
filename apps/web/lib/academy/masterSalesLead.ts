/**
 * Master Sales Series lead opt-in validation.
 *
 * Pure logic so the route stays thin and unit tests can cover consent,
 * qualification, honeypot, and field checks without a database.
 */

import {
  clientIpFrom,
  createRateLimiter,
} from '@/lib/speaking/inquiry'

export { clientIpFrom, createRateLimiter }

export const MSS_LEAD_CONSENT_TEXT =
  'Yes, the Evolved Pros team may contact me about help for my sales team or agency.'

export const MSS_ROLE_TYPES = [
  'individual_seller',
  'sales_leader',
  'agency_owner',
  'founder',
  'other',
] as const

export const MSS_TEAM_SIZES = ['solo', '2_10', '11_50', '51_plus'] as const

export type MssRoleType = (typeof MSS_ROLE_TYPES)[number]
export type MssTeamSize = (typeof MSS_TEAM_SIZES)[number]

const QUALIFIED_ROLES = new Set<MssRoleType>(['sales_leader', 'agency_owner'])
const QUALIFIED_TEAM_SIZES = new Set<MssTeamSize>(['2_10', '11_50', '51_plus'])

const NAME_MAX = 200
const EMAIL_MAX = 320
const COMPANY_MAX = 200
const NOTE_MAX = 2000
const PLACEMENT_MAX = 80
const CONTENT_ID_MAX = 120
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export interface MssLeadInput {
  name?: unknown
  email?: unknown
  company?: unknown
  role_type?: unknown
  team_size?: unknown
  note?: unknown
  consent?: unknown
  source_placement?: unknown
  source_content_id?: unknown
  utm?: unknown
  utm_source?: unknown
  utm_medium?: unknown
  utm_campaign?: unknown
  utm_term?: unknown
  utm_content?: unknown
  website?: unknown
}

export interface CleanMssLead {
  name: string
  email: string
  company: string | null
  role_type: MssRoleType
  team_size: MssTeamSize
  note: string | null
  consent: true
  consent_text: string
  qualified: boolean
  source_placement: string | null
  source_content_id: string | null
  utm: Record<string, string> | null
}

export type MssLeadValidation =
  | { kind: 'ok'; value: CleanMssLead }
  | { kind: 'invalid'; error: string }
  | { kind: 'bot' }

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function isRole(v: string): v is MssRoleType {
  return (MSS_ROLE_TYPES as readonly string[]).includes(v)
}

function isTeamSize(v: string): v is MssTeamSize {
  return (MSS_TEAM_SIZES as readonly string[]).includes(v)
}

export function isQualifiedLead(
  consent: boolean,
  roleType: string,
  teamSize: string,
): boolean {
  return (
    consent === true &&
    QUALIFIED_ROLES.has(roleType as MssRoleType) &&
    QUALIFIED_TEAM_SIZES.has(teamSize as MssTeamSize)
  )
}

function collectUtm(body: MssLeadInput): Record<string, string> | null {
  const out: Record<string, string> = {}
  const nested =
    body.utm && typeof body.utm === 'object' && !Array.isArray(body.utm)
      ? (body.utm as Record<string, unknown>)
      : {}
  const keys = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_term',
    'utm_content',
  ] as const
  for (const key of keys) {
    const fromNested = nested[key] ?? nested[key.replace('utm_', '')]
    const raw = body[key] ?? fromNested
    const value = str(raw, 200)
    if (value) out[key] = value
  }
  return Object.keys(out).length > 0 ? out : null
}

export function validateMssLead(body: MssLeadInput): MssLeadValidation {
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return { kind: 'bot' }
  }

  const name = str(body.name, NAME_MAX)
  if (!name) return { kind: 'invalid', error: 'Name is required.' }

  const email = str(body.email, EMAIL_MAX).toLowerCase()
  if (!email || !EMAIL_RE.test(email)) {
    return { kind: 'invalid', error: 'A valid email address is required.' }
  }

  const role = str(body.role_type, 40)
  if (!isRole(role)) return { kind: 'invalid', error: 'Select a role.' }

  const team = str(body.team_size, 20)
  if (!isTeamSize(team)) return { kind: 'invalid', error: 'Select a team size.' }

  if (body.consent !== true) {
    return { kind: 'invalid', error: 'Consent is required before we can follow up.' }
  }

  const company = str(body.company, COMPANY_MAX) || null
  const note = str(body.note, NOTE_MAX) || null
  const source_placement = str(body.source_placement, PLACEMENT_MAX) || null
  const source_content_id = str(body.source_content_id, CONTENT_ID_MAX) || null

  return {
    kind: 'ok',
    value: {
      name,
      email,
      company,
      role_type: role,
      team_size: team,
      note,
      consent: true,
      consent_text: MSS_LEAD_CONSENT_TEXT,
      qualified: isQualifiedLead(true, role, team),
      source_placement,
      source_content_id,
      utm: collectUtm(body),
    },
  }
}

export function mssLeadNotifyRecipient(): string {
  const fromEnv = process.env.MSS_LEAD_NOTIFY_EMAIL?.trim()
  return fromEnv || 'george@evolvedpros.com'
}
