/**
 * Baseline response headers from apps/web/next.config.mjs.
 * CSP hosts that auth, Stripe redirects, Vendasta chat, and embeds already
 * rely on stay in place; Clarity's c.bing.com pixel, Datamoon hosts, and
 * Datamoon's LiveIntent (liadm.com) sub-script are added, not swapped in.
 */
import { describe, expect, it } from 'vitest'
import nextConfig from '../../next.config.mjs'

type Header = { key: string; value: string }

async function rootHeaders(): Promise<Header[]> {
  if (!nextConfig.headers) throw new Error('headers() missing')
  const groups = await nextConfig.headers()
  const root = groups.find(group => group.source === '/(.*)')
  if (!root) throw new Error('missing /(.*) header group')
  return root.headers
}

function header(headers: Header[], key: string): string {
  const found = headers.find(item => item.key === key)
  if (!found) throw new Error(`missing header ${key}`)
  return found.value
}

describe('baseline security headers', () => {
  it('turns off X-Powered-By and sets the conservative header set', async () => {
    expect(nextConfig.poweredByHeader).toBe(false)
    const headers = await rootHeaders()
    expect(header(headers, 'Strict-Transport-Security')).toBe(
      'max-age=31536000; includeSubDomains',
    )
    expect(header(headers, 'X-Content-Type-Options')).toBe('nosniff')
    expect(header(headers, 'Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(header(headers, 'X-Frame-Options')).toBe('SAMEORIGIN')
    expect(header(headers, 'Permissions-Policy')).toBe(
      'camera=(), microphone=(), geolocation=(), payment=(self)',
    )
  })

  it('keeps embed, auth, and chat sources and allows the Clarity pixel', async () => {
    const csp = header(await rootHeaders(), 'Content-Security-Policy')
    expect(csp).toContain("frame-ancestors 'self'")
    expect(csp).toContain('https://c.bing.com')
    expect(csp).toMatch(/img-src[^;]*https:\/\/c\.bing\.com/)
    expect(csp).toMatch(/connect-src[^;]*https:\/\/c\.bing\.com/)
    for (const host of [
      'https://*.supabase.co',
      'wss://*.supabase.co',
      'https://cdn.apigateway.co',
      'https://*.apigateway.co',
      'wss://*.apigateway.co',
      'https://www.youtube.com',
      'https://www.youtube-nocookie.com',
      'https://*.heygen.com',
      'https://i.liadm.com',
      'https://*.clarity.ms',
    ]) {
      expect(csp).toContain(host)
    }
    // Rendition playlists and segments are on *.edgemv.mux.com.
    // A one-label *.mux.com host does not match that name.
    expect(csp).toMatch(/connect-src[^;]*https:\/\/\*\.edgemv\.mux\.com/)
    expect(csp).toMatch(/connect-src[^;]*https:\/\/\*\.fastly\.mux\.com/)
    expect(csp).toMatch(/media-src[^;]*https:\/\/\*\.edgemv\.mux\.com/)
    expect(csp).toMatch(/media-src[^;]*https:\/\/\*\.fastly\.mux\.com/)
    expect(csp).toMatch(/media-src[^;]*https:\/\/\*\.supabase\.co/)
    expect(csp).toMatch(/img-src[^;]*https:\/\/image\.mux\.com/)
    expect(csp).toMatch(/img-src[^;]*https:\/\/\*\.supabase\.co/)
    expect(csp).toMatch(/img-src[^;]*https:\/\/d3t3ozftmdmh3i\.cloudfront\.net/)
  })

  it('allows the Datamoon pixel hosts in script, connect, and image sources', async () => {
    const csp = header(await rootHeaders(), 'Content-Security-Policy')
    for (const directive of ['script-src', 'connect-src', 'img-src']) {
      expect(csp).toMatch(new RegExp(`${directive}[^;]*https:\\/\\/app\\.datamoon\\.com`))
      expect(csp).toMatch(new RegExp(`${directive}[^;]*https:\\/\\/\\*\\.datamoon\\.com`))
    }
  })

  it('allows the Datamoon LiveIntent script and liadm.com beacons', async () => {
    const csp = header(await rootHeaders(), 'Content-Security-Policy')
    expect(csp).toMatch(/script-src[^;]*https:\/\/d-code\.liadm\.com/)
    // script-src stays on the LiveIntent loader host, not the whole liadm.com tree.
    expect(csp).not.toMatch(/script-src[^;]*https:\/\/\*\.liadm\.com/)
    expect(csp).toMatch(/connect-src[^;]*https:\/\/\*\.liadm\.com/)
    expect(csp).toMatch(/img-src[^;]*https:\/\/\*\.liadm\.com/)
  })
})
