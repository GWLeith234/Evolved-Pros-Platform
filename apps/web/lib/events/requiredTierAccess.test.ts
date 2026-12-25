import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { canAccessEvent, eventUpgradeTier } from './requiredTierAccess'
import { formatEventDateCst, formatEventWhenLabelCst } from './eventTime'

const here = dirname(fileURLToPath(import.meta.url))

describe('events.required_tier VIP access', () => {
  it('opens vip events to VIP and Pro, and blocks Community', () => {
    expect(canAccessEvent('community', 'vip')).toBe(false)
    expect(canAccessEvent('vip', 'vip')).toBe(true)
    expect(canAccessEvent('pro', 'vip')).toBe(true)
    expect(eventUpgradeTier('vip')).toBe('vip')
  })

  it('keeps pro gated to Pro and community open to every member', () => {
    expect(canAccessEvent('community', 'pro')).toBe(false)
    expect(canAccessEvent('vip', 'pro')).toBe(false)
    expect(canAccessEvent('pro', 'pro')).toBe(true)
    expect(canAccessEvent('community', 'community')).toBe(true)
    expect(canAccessEvent('community', null)).toBe(true)
  })
})

describe('CST event formatting', () => {
  it('renders America/Regina with an explicit CST label', () => {
    const formatted = formatEventDateCst('2026-12-25T18:00:00.000Z')
    expect(formatted.time).toContain('CST')
    expect(formatted.time).not.toContain('UTC')
    expect(formatEventWhenLabelCst('2026-12-25T18:00:00.000Z')).toContain('CST')
    expect(formatEventWhenLabelCst('2026-12-25T18:00:00.000Z')).not.toContain('UTC')
  })
})

describe('migration 117', () => {
  it('expands events.required_tier to community, vip, and pro without seed rows', () => {
    const sql = readFileSync(
      resolve(here, '../../../../supabase/migrations/117_events_required_tier_vip.sql'),
      'utf8',
    )
    expect(sql).toContain('DROP CONSTRAINT IF EXISTS events_required_tier_check')
    expect(sql).toContain("CHECK (required_tier IS NULL OR required_tier IN ('community', 'vip', 'pro'))")
    expect(sql).not.toMatch(/INSERT INTO/i)
    expect(sql.toLowerCase()).not.toContain('mastermind')
  })
})
