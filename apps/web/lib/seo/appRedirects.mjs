/**
 * Next.js `redirects()` table (imported by next.config.mjs).
 *
 * LIVE host split (2026-09-29, George YES via CoS, sitemap hygiene sprint):
 *   www.evolvedpros.com and platform.evolvedpros.com both serve this Railway
 *   app. www is the public indexable origin. platform is the member app.
 *   Approved public paths on platform 308 to the same path on www.
 *   Auth, member routes, API (including Stripe, Mux, and Vendasta webhooks),
 *   /media/preview, and PLATFORM_PUBLIC_HELD stay on platform.
 *
 * /login and /auth/callback are not in this table. Middleware 308s those
 * two paths from platform to www so the response can expire legacy
 * host-only auth cookies. /pricing, /live, /llms.txt, and /robots.txt
 * 308 to www (George YES 2026-12-24). /fit stays held.
 *
 * Same-host aliases (/join, /signup) stay relative so they do not invent a
 * www Location. Do not use a `/:path*` pattern: it would catch /login,
 * /api, /_next, and robots.txt.
 */

export const PLATFORM_HOST = 'platform.evolvedpros.com'
export const PLATFORM_ORIGIN = 'https://platform.evolvedpros.com'
export const WWW_ORIGIN = 'https://www.evolvedpros.com'
export const RAILWAY_PUBLIC_HOST = 'web-production-db912.up.railway.app'

/**
 * Public paths that stay on platform.evolvedpros.com until a CoS decision.
 *
 * /fit reads the viewer tier from the session. Auth cookies are host-only
 * on www, so a hop here would not carry the session.
 *
 * One-line change: move a path from this list into PLATFORM_TO_WWW_EXACT_PATHS.
 */
export const PLATFORM_PUBLIC_HELD = ['/fit']

/** Exact public paths that 308 from platform to the same path on www. */
export const PLATFORM_TO_WWW_EXACT_PATHS = [
  '/',
  '/media',
  '/podcast',
  '/about',
  '/media-kit',
  '/evolved',
  '/terms',
  '/privacy',
  '/contact',
  '/sitemap.xml',
  '/pricing',
  '/live',
  '/llms.txt',
  '/robots.txt',
]

/**
 * Prefix rules. /media/preview and /media/preview/:path* must not match.
 * The negative lookahead is case-insensitive because Next compiles
 * redirect sources with the `i` flag.
 */
export const PLATFORM_TO_WWW_PATTERNS = [
  {
    source: '/media/:path((?!preview$|preview/).*)',
    destination: `${WWW_ORIGIN}/media/:path`,
  },
  {
    source: '/podcast/:path*',
    destination: `${WWW_ORIGIN}/podcast/:path*`,
  },
  {
    source: '/live/:path*',
    destination: `${WWW_ORIGIN}/live/:path*`,
  },
]

function wwwDestination(path) {
  return path === '/' ? WWW_ORIGIN : `${WWW_ORIGIN}${path}`
}

function platformToWww(source, destination) {
  return {
    source,
    has: [{ type: 'host', value: PLATFORM_HOST }],
    destination,
    permanent: true,
  }
}

/**
 * WordPress-era paths that still earn Search Console impressions and 404
 * on this app (sc-domain:evolvedpros.com, 2025-06-01 through 2026-10-11).
 *
 * Destinations are absolute www URLs. A relative hop would 308 again on
 * platform, because /media and /podcast already redirect to www.
 * /pricing is the exception (held on platform) but the sitemap URL is www.
 *
 * The two article slugs have no migrated story under a new slug (no match
 * in content/media or media_stories). They fall back to the pillar hubs.
 *
 * Slash and no-slash are both listed. next.config strips trailing slashes
 * after this table; without the slash source that strip would be a chain.
 */
export const LEGACY_SEARCH_REDIRECTS = [
  {
    source: '/the-power-of-constant-evolution-reinvent-yourself-to-stay-ahead-in-2025',
    destination: '/media/identity',
  },
  {
    source: '/jamie-cohen',
    destination: '/podcast/leading-digital-evolution-salem-media-jamie-cohen',
  },
  {
    source: '/the-seven-deadly-sins-of-sales-a-wake-up-call-for-revenue-pros',
    destination: '/media/execution',
  },
  { source: '/blog', destination: '/media' },
  { source: '/subscribe', destination: '/pricing' },
  { source: '/dennis-yu', destination: '/podcast/dennis-yu-authority-content' },
  // Guest page. GSC 2025-06-01..2026-10-17: 1 impression, 0 clicks, avg position 9.
  {
    source: '/jim-thompson',
    destination: '/podcast/trust-credibility-cold-calling-jim-thompson',
  },
  // Published episode (episodes.slug, sitemap crawl 2026-10-13 returned 200).
  {
    source: '/heather-monahan',
    destination: '/podcast/betting-on-yourself-resilience-heather-monahan',
  },
  // Published episode. The 055 seed slug was salesman-on-fire-carson-heady;
  // production slug is the one below (sitemap crawl 2026-10-13 returned 200).
  {
    source: '/carson-heady',
    destination: '/podcast/evolving-inside-software-giant-carson-heady',
  },
  // No published episode or media story for Janet Schijns. GSC 2026-10-25..2026-11-21: 7 impressions, avg position 7.4.
  { source: '/janet-schijns', destination: '/podcast' },
  // No published episode or media story for Wayne Walton. GSC same window: 1 click, 1 impression, position 3.
  { source: '/wayne-walton', destination: '/podcast' },
  // No published episode or media story for Steve Whittington. Still indexed as /steve-w.
  { source: '/steve-w', destination: '/podcast' },
]

function legacySearchRedirects() {
  const rules = []
  for (const { source, destination } of LEGACY_SEARCH_REDIRECTS) {
    const absolute = `${WWW_ORIGIN}${destination}`
    // Slash form first so it wins over the later no-slash catch-all.
    for (const path of [`${source}/`, source]) {
      rules.push({ source: path, destination: absolute, permanent: true })
    }
  }
  return rules
}

export function appRedirects() {
  return [
    // Public Railway hostname still 200s the app and would mint cookies on
    // the wrong host. Send leftover *.up.railway.app page hits to platform.
    // Keep /api on the Railway host so healthchecks and leftover webhook
    // URLs keep working. This stays first so /blog and the other legacy
    // paths on the Railway host do not jump straight to www.
    {
      source: '/:path((?!api/).*)',
      has: [{ type: 'host', value: RAILWAY_PUBLIC_HOST }],
      destination: `${PLATFORM_ORIGIN}/:path`,
      permanent: true,
    },
    ...legacySearchRedirects(),
    // /scoreboard was folded into /home (Goals → Home consolidation).
    { source: '/scoreboard', destination: '/home', permanent: true },

    // /join is the URL George says on stage; /signup is what people type.
    // Same-host 308 to the signup mode of /login. Do not prefix www.
    // A request on platform.evolvedpros.com must stay on platform.
    { source: '/join', destination: '/login?mode=signup', permanent: true },
    { source: '/signup', destination: '/login?mode=signup', permanent: true },

    // /membership was a route file that client-redirected to /pricing.
    // Config 308 keeps ?checkout= and ?tier= intact. /pricing on platform
    // then 308s to www (PLATFORM_TO_WWW_EXACT_PATHS).
    { source: '/membership', destination: '/pricing', permanent: true },

    { source: '/academy/strategy', destination: '/academy/strategic-approach', permanent: true },

    // EVOLVED book page. Absolute www dest so platform /book does not 404.
    { source: '/book', destination: `${WWW_ORIGIN}/evolved`, permanent: true },
    { source: '/book/', destination: `${WWW_ORIGIN}/evolved`, permanent: true },

    ...PLATFORM_TO_WWW_EXACT_PATHS.map((path) => platformToWww(path, wwwDestination(path))),
    ...PLATFORM_TO_WWW_PATTERNS.map((rule) => platformToWww(rule.source, rule.destination)),
  ]
}
