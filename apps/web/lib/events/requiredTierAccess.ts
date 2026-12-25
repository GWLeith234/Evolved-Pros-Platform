/**
 * Event access helper. required_tier = vip opens to VIP and Pro / 99.
 * Community stays blocked with the upgrade prompt. pro stays Pro / 99 only.
 * community (or empty) stays open to every signed-in member.
 */

import { hasTierAccess } from '@/lib/tier'

export const EVENT_REQUIRED_TIERS = ['community', 'vip', 'pro'] as const
export type EventRequiredTier = (typeof EVENT_REQUIRED_TIERS)[number]

export function isEventRequiredTier(value: unknown): value is EventRequiredTier {
  return value === 'community' || value === 'vip' || value === 'pro'
}

export function canAccessEvent(
  userTier: string | null | undefined,
  requiredTier: string | null | undefined,
): boolean {
  return hasTierAccess(userTier, requiredTier)
}

export function eventUpgradeTier(
  requiredTier: string | null | undefined,
): 'vip' | 'pro' | null {
  const tier = (requiredTier ?? '').toLowerCase()
  if (tier === 'vip') return 'vip'
  if (tier === 'pro') return 'pro'
  return null
}
