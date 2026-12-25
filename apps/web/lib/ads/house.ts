/**
 * House / Academy self-promo ads: destination lock, IAB slot, GA4 params.
 *
 * Locked destination is /pricing (never /join, /academy, /membership).
 * Public /media 728x90 Academy house ads rewrite a stored /academy href to
 * /media/academy so signed-out visitors skip the login wall.
 * Events reuse the existing gtag property (G-LLQZZBWWKS). No second GA4 ID.
 */

export const HOUSE_AD_SLOTS = ['300x250', '728x90', '300x600'] as const
export type HouseAdSlot = (typeof HOUSE_AD_SLOTS)[number]

export const HOUSE_PROMOTION_NAME = 'academy_house' as const

export const HOUSE_UTM = {
  utm_source: 'house',
  utm_medium: 'display',
  utm_campaign: 'academy',
} as const

/** IAB zone letters used by platform_ads.zone / the admin banner editor. */
export const IAB_ZONE_TO_SLOT: Record<string, HouseAdSlot> = {
  A: '300x250',
  C: '728x90',
  E: '300x600',
}

export const IAB_SLOT_TO_ZONE: Record<HouseAdSlot, string> = {
  '300x250': 'A',
  '728x90': 'C',
  '300x600': 'E',
}

export type HouseAdIdentity = {
  id?: string | null
  sponsor_name?: string | null
  tool_name?: string | null
  headline?: string | null
  image_url?: string | null
  click_url?: string | null
  link_url?: string | null
  zone?: string | null
}

export function isHouseAdSlot(value: unknown): value is HouseAdSlot {
  return typeof value === 'string' && (HOUSE_AD_SLOTS as readonly string[]).includes(value)
}

/** /pricing?utm_source=house&utm_medium=display&utm_campaign=academy&utm_content=<size> */
export function houseAdHref(slot: HouseAdSlot): string {
  const params = new URLSearchParams({
    utm_source: HOUSE_UTM.utm_source,
    utm_medium: HOUSE_UTM.utm_medium,
    utm_campaign: HOUSE_UTM.utm_campaign,
    utm_content: slot,
  })
  return `/pricing?${params.toString()}`
}

/**
 * Infer the IAB slot from an explicit hint, zone letter, or creative filename.
 * Defaults to 300x250 (medium rectangle) for architecture / portrait cards.
 */
export function inferHouseAdSlot(ad: HouseAdIdentity, hint?: string | null): HouseAdSlot {
  if (isHouseAdSlot(hint)) return hint
  const zone = (ad.zone ?? '').trim().toUpperCase()
  if (zone && IAB_ZONE_TO_SLOT[zone]) return IAB_ZONE_TO_SLOT[zone]

  const hay = `${ad.image_url ?? ''} ${ad.click_url ?? ''} ${ad.link_url ?? ''}`.toLowerCase()
  if (hay.includes('300x600') || hay.includes('300-600')) return '300x600'
  if (hay.includes('728x90') || hay.includes('728-90')) return '728x90'
  if (hay.includes('300x250') || hay.includes('300-250')) return '300x250'
  return '300x250'
}

export type HouseAdEventParams = {
  creative_name: string
  creative_slot: HouseAdSlot
  promotion_id: string
  promotion_name: typeof HOUSE_PROMOTION_NAME
  location_id: string
}

export function houseAdEventParams(
  ad: HouseAdIdentity,
  opts: { slot?: HouseAdSlot | string | null; locationId: string },
): HouseAdEventParams {
  const slot = inferHouseAdSlot(ad, opts.slot)
  const creativeName =
    ad.headline?.trim() ||
    ad.sponsor_name?.trim() ||
    ad.tool_name?.trim() ||
    'Evolved Pros Academy'
  return {
    creative_name: creativeName,
    creative_slot: slot,
    promotion_id: ad.id ?? 'academy-house',
    promotion_name: HOUSE_PROMOTION_NAME,
    location_id: opts.locationId,
  }
}

/** Public Academy catalog. Signed-out visitors must not land on /academy. */
export const PUBLIC_MEDIA_ACADEMY_HREF = '/media/academy' as const

function academyPathname(href: string): string {
  try {
    const url = href.startsWith('http://') || href.startsWith('https://')
      ? new URL(href)
      : new URL(href, 'https://www.evolvedpros.com')
    return url.pathname.replace(/\/+$/, '') || '/'
  } catch {
    return href.split('?')[0]?.replace(/\/+$/, '') || href
  }
}

/** True when a stored house destination is the member Academy login wall. */
export function isAcademyLoginWallHref(href: string | null | undefined): boolean {
  if (!href || !href.trim() || href === '#') return false
  return academyPathname(href.trim()) === '/academy'
}

export function isMediaAdLocation(locationId: string | null | undefined): boolean {
  return (locationId ?? '').toLowerCase().startsWith('media')
}

/**
 * /media 728x90 Academy house ads send public visitors to the public catalog.
 * Other house slots keep their existing destination rules.
 */
export function publicMediaAcademyHouseAdHref(opts: {
  isHouse: boolean
  slot: HouseAdSlot | string | null | undefined
  locationId: string | null | undefined
  storedHref: string | null
}): string | null {
  const slot = isHouseAdSlot(opts.slot) ? opts.slot : null
  if (
    opts.isHouse &&
    slot === '728x90' &&
    isMediaAdLocation(opts.locationId) &&
    (!opts.storedHref || isAcademyLoginWallHref(opts.storedHref))
  ) {
    return PUBLIC_MEDIA_ACADEMY_HREF
  }
  return opts.storedHref
}

/** Destination for a served unit: house ads always /pricing + UTMs. */
export function resolveServedAdHref(
  ad: HouseAdIdentity,
  isHouse: boolean,
  slot?: HouseAdSlot | string | null,
): string | null {
  if (isHouse) return houseAdHref(inferHouseAdSlot(ad, slot))
  return [ad.click_url, ad.link_url].find(u => typeof u === 'string' && u && u !== '#') ?? null
}
