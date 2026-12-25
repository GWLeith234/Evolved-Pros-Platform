import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { authCookieOptions, omitCookieDomain, planPlatformSignInHop } from '@/lib/auth/authCookies'
import { RETURN_PATH_HEADER, loginHrefFor, returnPathFromRequest } from '@/lib/auth/gatedIntent'
import { isMemberHomeIndex, LOGGED_OUT_MEMBER_HOME_STATUS } from '@/lib/auth/memberHomeGate'
import { isPublicBrandAsset } from '@/lib/auth/publicAssets'
import { applyPreviewResponseHeaders, isMediaPreviewPath } from '@/lib/media/previewHeaders'
import {
  locationForPublishedStory,
  MEDIA_SLUG_FALLBACK_CACHE,
  mediaSlugCandidate,
} from '@/lib/media/slugRedirect'
import { loadMiddlewareProfile } from '@/lib/auth/middlewareProfile'
import { middlewareUsers } from '@/lib/auth/middlewareProfileQuery'
import { anonymousWeeklyReportResponse } from '@/lib/reports/http'
import { isWeeklyReportPath, stripTrailingSlashTarget } from '@/lib/reports/paths'
import {
  POST_ONBOARDING_COOKIE,
  postOnboardingCookieOptions,
  safePostOnboardingPath,
} from '@/lib/onboarding/postOnboardingRedirect'

const PUBLIC_ROUTES = [
  '/login',
  '/auth/callback',
  '/api/health',
  '/api/cron',
  '/dev-login',
  '/api/dev-login',
  '/media',
  // Public brand stills (Academy architecture, city fallback, conversion hero).
  // Also absent from the matcher. Do not put these under /academy or /events.
  '/brand',
  // Public SEO podcast section (index, episode pages, RSS) — must be reachable
  // by logged-out visitors and crawlers. Also removed from the matcher below.
  '/podcast',
  // Closed-beta lockout screen — must be reachable by suspended members, so it
  // is never gated (also absent from the matcher below, belt-and-suspenders).
  '/beta-paused',
  // Guest intake — /guest/[token] and its API are reached by an anonymous
  // invited guest via a signed token, so they must be public (also absent from
  // the matcher below). The token is the credential; writes go through the
  // service role after token + signature + expiry validation.
  '/guest',
  '/api/guest',
  // Thank-you Community claim. Token is the credential; /welcome stays FOG.
  '/invite',
  '/api/invite',
]

// Routes that are publicly accessible but still need session refresh so server
// components can read the user's auth state. These are NEVER gated — not by
// auth, not by the beta gate, not by the onboarding gate (see the early return
// below). /pricing is the only checkout surface, so it has to stay reachable
// for anonymous visitors AND for signed-in members mid-onboarding.
//
// /live is the public speaking/booking shell: prospects arrive cold from a
// keynote referral, and its inquiry form posts anonymously (/api/speaking/inquiry
// writes via the service role for exactly that reason). It sits here rather than
// in PUBLIC_ROUTES because the page still reads the session — it renders a
// "back to platform" link for signed-in members and nothing else auth-dependent.
const SESSION_OPTIONAL_ROUTES = ['/membership', '/pricing', '/live', '/fit']
const ADMIN_ROUTES = ['/admin', '/api/admin']

function returnPathHeaders(request: NextRequest): { returnPath: string; headers: Headers } {
  const returnPath = returnPathFromRequest(request.nextUrl.pathname, request.nextUrl.search)
  const headers = new Headers(request.headers)
  headers.set(RETURN_PATH_HEADER, returnPath)
  return { returnPath, headers }
}

/**
 * Draft preview is public at the gate (a signed token is the credential)
 * and private in the page (admin session or HMAC, else 404).
 * Session refresh runs so an admin cookie still resolves. Anonymous
 * visitors are not sent to /login.
 */
async function handleMediaPreview(request: NextRequest) {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? ''
  const requestHeaders = new Headers(request.headers)
  let response = NextResponse.next({
    request: { headers: requestHeaders },
  })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (url && anon) {
    try {
      const supabase = createServerClient(url, anon, {
        cookieOptions: authCookieOptions(host),
        cookies: {
          getAll() {
            return request.cookies.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
            response = NextResponse.next({
              request: { headers: requestHeaders },
            })
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, {
                ...omitCookieDomain(options),
                ...authCookieOptions(host),
              } as any)
            )
          },
        },
      })
      await supabase.auth.getUser()
    } catch {
      // The page decides 404 vs 200. A failed refresh must not bounce to /login.
    }
  }

  if (host.startsWith('media.')) {
    response.headers.set('x-media-standalone', 'true')
  }
  applyPreviewResponseHeaders(response.headers)
  return response
}

/** Copy refreshed Supabase cookies onto a response that is not supabaseResponse. */
function withSessionCookies(from: NextResponse, to: NextResponse): NextResponse {
  from.cookies.getAll().forEach((cookie) => {
    to.cookies.set(cookie.name, cookie.value, cookie)
  })
  return to
}

function hasAuthCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some(cookie => cookie.name.startsWith('sb-') || cookie.name.startsWith('sb_'))
}

/** Cookie hint only. A stale Supabase cookie still fails getUser() later. */
function requestLooksSignedIn(request: NextRequest): boolean {
  if (process.env.NODE_ENV === 'development' && request.cookies.get('dev_session')?.value) {
    return true
  }
  return hasAuthCookie(request)
}

function redirectToPublicHome(request: NextRequest): NextResponse {
  // Standard URL, not nextUrl.clone(): NextURL keeps the request's trailing
  // slash on the Location it stringifies, which would turn "/" back into a
  // slash URL and loop /home/.
  return NextResponse.redirect(new URL('/', request.url), LOGGED_OUT_MEMBER_HOME_STATUS)
}

function mediaSlugNotFound(): NextResponse {
  return new NextResponse(null, {
    status: 404,
    headers: { 'Cache-Control': MEDIA_SLUG_FALLBACK_CACHE },
  })
}

/**
 * Published /media/<slug> → 301 /media/<pillar>/<slug> with a Location header.
 * Missing and unpublished slugs are 404. Neither response is cacheable.
 * Reserved pillars and static sections return null so their pages stay 200.
 */
async function mediaSlugFallback(request: NextRequest): Promise<NextResponse | null> {
  const segment = mediaSlugCandidate(request.nextUrl.pathname)
  if (!segment) return null

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) return mediaSlugNotFound()

  try {
    const admin = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error } = await admin
      .from('media_stories')
      .select('pillar, slug')
      .eq('slug', segment)
      .eq('is_published', true)
      .limit(1)
      .maybeSingle()
    if (error || !data?.slug) return mediaSlugNotFound()
    const pathname = locationForPublishedStory({
      pillar: data.pillar,
      slug: data.slug,
    })
    if (!pathname) return mediaSlugNotFound()

    // NextURL.clone() keeps the request's trailing slash on Location.
    // The canonical article path never has one.
    const destination = new URL(pathname, request.url)
    destination.search = request.nextUrl.search
    const response = NextResponse.redirect(destination, 301)
    response.headers.set('Cache-Control', MEDIA_SLUG_FALLBACK_CACHE)
    return response
  } catch {
    return mediaSlugNotFound()
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // www is the only sign-in host. platform /login and /auth/callback 308
  // there with the query intact, and the response expires legacy host-only
  // auth cookies (every chunk). www must not hop again.
  const hop = planPlatformSignInHop({
    hostHeader: request.headers.get('host'),
    forwardedHost: request.headers.get('x-forwarded-host'),
    pathname,
    search: request.nextUrl.search,
    cookieNames: request.cookies.getAll().map((cookie) => cookie.name),
  })
  if (hop) {
    const redirect = NextResponse.redirect(hop.location, hop.status)
    hop.clear.forEach((cookie) => {
      redirect.cookies.set(cookie.name, '', {
        path: '/',
        maxAge: 0,
        sameSite: 'lax',
        secure: true,
      })
    })
    return redirect
  }

  if (isMediaPreviewPath(pathname)) {
    return handleMediaPreview(request)
  }

  // Before the media-subdomain and public-route passthroughs, and before the
  // ISR page. A redirect inside that page is what dropped Location on cache HIT.
  if (pathname === '/media' || pathname.startsWith('/media/')) {
    const slugResponse = await mediaSlugFallback(request)
    if (slugResponse) return slugResponse
    return NextResponse.next()
  }

  // RSC requests (including click navigations, not just hover-prefetch) must
  // not be redirected here — Next.js cannot parse a redirect as RSC and
  // reports 503. The member layout permanentRedirects logged-out /home.
  const isRsc =
    request.headers.get('RSC') === '1' ||
    request.headers.get('Next-Router-Prefetch') === '1'

  // Logged-out /home and /home/ go straight to the public homepage. No
  // session cookie and no dev bypass means we do not need Supabase to know
  // the visitor is anonymous. The decision reads the session, never the
  // crawler identity. A cookie still falls through so a real member reaches
  // the dashboard; getUser() below sends a stale cookie to the same
  // permanent redirect.
  if (!isRsc && isMemberHomeIndex(pathname) && !requestLooksSignedIn(request)) {
    return redirectToPublicHome(request)
  }

  // skipTrailingSlashRedirect is on so PWA scope URLs can keep their slash.
  // Every other matched path still canonicalizes to no trailing slash.
  const stripped = stripTrailingSlashTarget(pathname)
  if (stripped && stripped !== pathname) {
    const url = request.nextUrl.clone()
    url.pathname = stripped
    return NextResponse.redirect(url, 308)
  }

  const { returnPath, headers: requestHeaders } = returnPathHeaders(request)

  // Media subdomain: skip all auth — entire site is public
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? ''
  if (host.startsWith('media.')) {
    const response = NextResponse.next()
    response.headers.set('x-media-standalone', 'true')
    return response
  }

  // Session refresh MUST still run for RSC: Server Components cannot set auth
  // cookies (createClient swallows that), so skipping refresh here is why
  // /pricing showed SIGN IN to a logged-in member after an in-app navigation.

  // Public /brand stills (svg/png/...). Matcher already omits /brand; this
  // keeps them ungated if someone later adds /brand/:path* to the matcher.
  if (isPublicBrandAsset(pathname)) {
    return NextResponse.next()
  }

  // Allow public routes through immediately
  if (PUBLIC_ROUTES.some(r => pathname.startsWith(r))) {
    return NextResponse.next()
  }

  // Weekly reports are allowlisted by platform user id, not by the admin role.
  // A logged-out request with no session cookie never reaches Supabase.
  if (isWeeklyReportPath(pathname)) {
    const devSessionEarly =
      process.env.NODE_ENV === 'development' && request.cookies.get('dev_session')?.value
    if (!devSessionEarly && !hasAuthCookie(request)) {
      if (isRsc) return NextResponse.next()
      return anonymousWeeklyReportResponse(request.url, pathname)
    }
  }

  // Dev bypass: skip Supabase auth when dev_session cookie is present
  if (process.env.NODE_ENV === 'development') {
    const devSession = request.cookies.get('dev_session')?.value
    if (devSession) {
      if (isWeeklyReportPath(pathname)) {
        return NextResponse.next()
      }
      if (ADMIN_ROUTES.some(r => pathname.startsWith(r))) {
        try {
          const profile = JSON.parse(devSession) as { role?: string }
          if (profile.role !== 'admin') {
            if (pathname.startsWith('/api/')) {
              return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
            }
            return NextResponse.redirect(new URL('/home', request.url))
          }
        } catch {
          if (pathname.startsWith('/api/')) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
          }
          return NextResponse.redirect(new URL('/login', request.url))
        }
      }
      return NextResponse.next()
    }
  }

  // Official Supabase SSR pattern: refresh session and protect routes
  let supabaseResponse = NextResponse.next({
    request: { headers: requestHeaders },
  })

  const cookieOptions = authCookieOptions(host)

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions,
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({
            request: { headers: requestHeaders },
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...omitCookieDomain(options),
              ...cookieOptions,
            } as any)
          )
        },
      },
    }
  )

  // IMPORTANT: do not add logic between createServerClient and getUser()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Session-optional routes: the session has been refreshed above, so server
  // components can read auth state — and that is ALL middleware does here.
  //
  // This check sits OUTSIDE the `if (!user)` block on purpose. Inside it, only
  // anonymous visitors were let through; a signed-in user fell past it into the
  // member-route gates below and would be redirected to /onboarding (or
  // /beta-paused) instead of seeing the page. That is fine for a member surface
  // and wrong for /pricing, which is the only checkout surface: a half-onboarded
  // member must still be able to buy.
  if (SESSION_OPTIONAL_ROUTES.some(r => pathname.startsWith(r))) {
    return supabaseResponse
  }

  // Refresh happened above. For RSC, stop here so we never 307 the payload.
  if (isRsc) {
    return supabaseResponse
  }

  if (!user) {
    if (isWeeklyReportPath(pathname)) {
      return withSessionCookies(
        supabaseResponse,
        anonymousWeeklyReportResponse(request.url, pathname),
      )
    }
    // /api/* paths are programmatic. Return JSON 401 instead of a 307 redirect
    // to /login (which would leak HTML to a fetch() caller). Still keep any
    // cookies getUser() wrote, including a cleared stale session.
    if (pathname.startsWith('/api/')) {
      return withSessionCookies(
        supabaseResponse,
        NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
      )
    }
    // Stale Supabase cookie: getUser() said there is no session. /home still
    // belongs on the public homepage, not on the robots-disallowed login page.
    if (isMemberHomeIndex(pathname)) {
      return withSessionCookies(supabaseResponse, redirectToPublicHome(request))
    }
    // Carry forward any cookies Supabase wrote during getUser() (a refresh or
    // a cleared stale session). A bare NextResponse.redirect() drops them,
    // which drops the session on the next request.
    const url = new URL(loginHrefFor(returnPath), request.url)
    return withSessionCookies(supabaseResponse, NextResponse.redirect(url))
  }

  // Onboarding routes: authenticated user is allowed through unconditionally.
  // The page itself decides whether to render or redirect to /home.
  // This guard must come before the onboarding-gate check below.
  if (pathname.startsWith('/onboarding')) {
    return supabaseResponse
  }

  // Weekly reports skip the admin-role gate. The route allowlist decides.
  if (isWeeklyReportPath(pathname)) {
    return supabaseResponse
  }

  // Role, beta, and onboarding gates share one public.users row.
  // Resolve it the same way as resolveCurrentUser: auth id, then session email.
  const isAdminRoute  = ADMIN_ROUTES.some(r => pathname.startsWith(r))
  const isMemberRoute = !pathname.startsWith('/api/') && !pathname.startsWith('/admin') && !pathname.startsWith('/onboarding')

  if (isAdminRoute || isMemberRoute) {
    const adminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )
    const profile = await loadMiddlewareProfile(middlewareUsers(adminClient), {
      id: user.id,
      email: user.email,
    })

    // Admin route guard — JSON 403 for /api/admin/*, redirect for /admin/*
    if (isAdminRoute && profile?.role !== 'admin') {
      if (pathname.startsWith('/api/')) {
        return withSessionCookies(
          supabaseResponse,
          NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
        )
      }
      return withSessionCookies(
        supabaseResponse,
        NextResponse.redirect(new URL('/home', request.url)),
      )
    }

    // Beta gate (SPRINT Q): pause non-admin, non-comped members during the
    // closed beta. Admins and comped Friends of George (comp_promo_code_id set)
    // always pass. Reversible — flip access_status back to 'active' to restore.
    // Keyed on comp_promo_code_id, NOT tier_status, so comped Pros aren't paused.
    if (
      isMemberRoute &&
      profile?.role !== 'admin' &&
      profile?.access_status === 'suspended' &&
      !profile?.comp_promo_code_id
    ) {
      return withSessionCookies(
        supabaseResponse,
        NextResponse.redirect(new URL('/beta-paused', request.url)),
      )
    }

    // Onboarding gate: redirect new members to /onboarding until they complete the flow.
    // This is the first authenticated navigation for a new member. Dropping the
    // refreshed cookies here invalidates the refresh token and the reload has
    // no session.
    if (isMemberRoute && !profile?.onboarding_completed) {
      const intended = safePostOnboardingPath(returnPathFromRequest(pathname, request.nextUrl.search))
      const redirect = NextResponse.redirect(new URL('/onboarding', request.url))
      if (intended) {
        redirect.cookies.set(
          POST_ONBOARDING_COOKIE,
          encodeURIComponent(intended),
          postOnboardingCookieOptions(request.nextUrl.protocol === 'https:'),
        )
      }
      return withSessionCookies(supabaseResponse, redirect)
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    // Known app routes that require auth checking.
    // Anything not listed here falls through to Next.js naturally,
    // so unknown URLs render not-found.tsx instead of redirecting to /login.
    // Sign-in hops off platform before any session refresh. Query is kept.
    '/login',
    '/auth/callback',
    '/home',
    '/home/:path*',
    '/community',
    '/community/:path*',
    // Member-gated prefixes. Public stills must live under /brand, never
    // /academy or /events, or anonymous GETs 307 to /login.
    '/events',
    '/events/:path*',
    '/academy',
    '/academy/:path*',
    // Draft preview: noindex + no-store, admin session or HMAC token, else 404.
    '/media/preview',
    '/media/preview/:path*',
    // Bare /media/<slug> 301 (or 404) in middleware, not in the ISR pillar page.
    // Other /media paths hit the same matcher and return next() immediately,
    // so pillar hubs, static sections, and /media/<pillar>/<slug> stay 200.
    '/media',
    '/media/:path*',
    // NOTE: /podcast is intentionally NOT matched — it is a public SEO section
    // (see PUBLIC_ROUTES). Middleware must not run on it so logged-out visitors
    // and crawlers get the server-rendered page instead of an auth redirect.
    '/live',
    '/live/:path*',
    '/fit',
    '/fit/:path*',
    '/profile/:path*',
    '/messages',
    '/messages/:path*',
    '/settings',
    '/settings/:path*',
    '/notifications',
    '/notifications/:path*',
    '/membership',
    '/pricing',
    '/onboarding',
    '/onboarding/:path*',
    '/admin',
    '/admin/:path*',
    '/api/posts/:path*',
    '/api/admin/:path*',
    '/api/onboarding/:path*',
    '/api/settings/:path*',
    '/api/cron/:path*',
  ],
}
