/**
 * PATCH body for the admin member profile modal.
 *
 * The modal used to resend every field. An unchanged legacy linkedin_url or
 * website_url that is not http(s) — javascript:, ftp:, a non-domain, a path
 * with a space — is rejected with 422, and the whole save is dropped,
 * including the field the admin actually edited. A bare domain is no longer
 * rejected: the profile API prepends https://, so resending it would rewrite
 * a value the admin did not touch. Only fields whose wire value changed are
 * included. Avatar and banner stay omit-when-blank, matching the modal.
 */

export interface AdminProfileForm {
  displayName: string
  fullName: string
  tier: string
  tierStatus: string
  friendsOfGeorge: boolean
  avatarUrl: string
  bannerUrl: string
  company: string
  linkedinUrl: string
  websiteUrl: string
  twitterHandle: string
  phone: string
  phoneVisible: boolean
  currentPillar: string | null
  goal90day: string
  goalVisible: boolean
}

export function adminProfileFormFromMember(member: {
  displayName: string | null
  fullName: string | null
  tier: string | null
  tierStatus: string | null
  isComped: boolean
  avatarUrl: string | null
}): AdminProfileForm {
  return {
    displayName: member.displayName ?? '',
    fullName: member.fullName ?? '',
    tier: member.tier ?? 'vip',
    tierStatus: member.tierStatus ?? 'active',
    friendsOfGeorge: member.isComped,
    avatarUrl: member.avatarUrl ?? '',
    bannerUrl: '',
    company: '',
    linkedinUrl: '',
    websiteUrl: '',
    twitterHandle: '',
    phone: '',
    phoneVisible: false,
    currentPillar: null,
    goal90day: '',
    goalVisible: true,
  }
}

/** Professional columns loaded after the modal opens. Member-row fields stay as they were. */
export function adminProfileFormFromLoaded(
  base: AdminProfileForm,
  loaded: {
    company: string | null
    linkedin_url: string | null
    website_url: string | null
    twitter_handle: string | null
    phone: string | null
    phone_visible: boolean | null
    current_pillar: string | null
    goal_90day: string | null
    goal_visible: boolean | null
    banner_url: string | null
  },
): AdminProfileForm {
  return {
    ...base,
    company: loaded.company ?? '',
    linkedinUrl: loaded.linkedin_url ?? '',
    websiteUrl: loaded.website_url ?? '',
    twitterHandle: loaded.twitter_handle ?? '',
    phone: loaded.phone ?? '',
    phoneVisible: loaded.phone_visible ?? false,
    currentPillar: loaded.current_pillar ?? null,
    goal90day: loaded.goal_90day ?? '',
    goalVisible: loaded.goal_visible ?? true,
    bannerUrl: loaded.banner_url ?? '',
  }
}

function optionalText(value: string): string | null {
  return value ? value : null
}

function twitterWire(value: string): string | null {
  const stripped = value.startsWith('@') ? value.slice(1) : value
  return optionalText(stripped)
}

export function adminProfilePatchBody(
  baseline: AdminProfileForm,
  current: AdminProfileForm,
): Record<string, unknown> {
  const body: Record<string, unknown> = {}

  if (current.displayName !== baseline.displayName) body.display_name = current.displayName
  if (current.fullName !== baseline.fullName) body.full_name = current.fullName
  if (current.tier !== baseline.tier) body.tier = current.tier
  if (current.tierStatus !== baseline.tierStatus) body.tier_status = current.tierStatus
  if (current.friendsOfGeorge !== baseline.friendsOfGeorge) {
    body.friends_of_george = current.friendsOfGeorge
  }
  // Blank avatar/banner are omitted, so an empty field does not clear a stored image.
  if (current.avatarUrl && current.avatarUrl !== baseline.avatarUrl) {
    body.avatar_url = current.avatarUrl
  }
  if (current.bannerUrl && current.bannerUrl !== baseline.bannerUrl) {
    body.banner_url = current.bannerUrl
  }
  if (optionalText(current.company) !== optionalText(baseline.company)) {
    body.company = optionalText(current.company)
  }
  if (optionalText(current.linkedinUrl) !== optionalText(baseline.linkedinUrl)) {
    body.linkedin_url = optionalText(current.linkedinUrl)
  }
  if (optionalText(current.websiteUrl) !== optionalText(baseline.websiteUrl)) {
    body.website_url = optionalText(current.websiteUrl)
  }
  if (twitterWire(current.twitterHandle) !== twitterWire(baseline.twitterHandle)) {
    body.twitter_handle = twitterWire(current.twitterHandle)
  }
  if (optionalText(current.phone) !== optionalText(baseline.phone)) {
    body.phone = optionalText(current.phone)
  }
  if (current.phoneVisible !== baseline.phoneVisible) body.phone_visible = current.phoneVisible
  if (current.currentPillar !== baseline.currentPillar) body.current_pillar = current.currentPillar
  if (optionalText(current.goal90day) !== optionalText(baseline.goal90day)) {
    body.goal_90day = optionalText(current.goal90day)
  }
  if (current.goalVisible !== baseline.goalVisible) body.goal_visible = current.goalVisible

  return body
}
