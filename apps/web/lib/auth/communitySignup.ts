/**
 * Direct Community ($0 USD) signup doors.
 *
 * /signup 308s to /login?mode=signup and Next keeps extra query params, so
 * ?tier=community&source=<placement> survives onto the create-account screen.
 */

export const COMMUNITY_SIGNUP_TIER = 'community' as const

export function communitySignupHref(source: string, redirect?: string): string {
  const params = new URLSearchParams()
  params.set('tier', COMMUNITY_SIGNUP_TIER)
  params.set('source', source)
  if (redirect) params.set('redirect', redirect)
  return `/signup?${params.toString()}`
}

export const COMMUNITY_SIGNUP_SOURCES = {
  globalNav: 'global_nav',
  publicFooter: 'public_footer',
  mediaMasthead: 'media_masthead',
  mediaKit: 'media_kit',
  articleCta: 'article_cta',
  mediaAcademy: 'media_academy',
  mediaCommunity: 'media_community',
} as const
