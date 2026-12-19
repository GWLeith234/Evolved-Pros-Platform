import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const pixel = readFileSync(
  resolve(here, '../../components/analytics/DatamoonPixel.tsx'),
  'utf8',
)
const audience = readFileSync(
  resolve(here, '../../components/analytics/AudienceAnalytics.tsx'),
  'utf8',
)
const layout = readFileSync(resolve(here, '../../app/layout.tsx'), 'utf8')

describe('DatamoonPixel', () => {
  it('loads the Datamoon snippet with next/script afterInteractive', () => {
    expect(pixel).toContain("from 'next/script'")
    expect(pixel).toContain('id="datamoon-pixel"')
    expect(pixel).toContain('strategy="afterInteractive"')
    expect(pixel).toContain('https://app.datamoon.com/script')
    expect(pixel).toContain('"evolved-pros"')
    expect(pixel).toContain('s.pixelClientId = i')
    expect(pixel).toContain('request_id=')
  })

  it('does not gate the pixel on an env var', () => {
    expect(pixel).not.toMatch(/process\.env/)
    expect(pixel).not.toMatch(/NEXT_PUBLIC_/)
  })

  it('mounts DatamoonPixel from AudienceAnalytics on every page', () => {
    expect(audience).toContain("import { DatamoonPixel } from './DatamoonPixel'")
    expect(audience).toContain('<DatamoonPixel />')
    expect(audience).not.toMatch(/if \(!gaId && !clarityId\) return null/)
    expect(layout).toContain('<AudienceAnalytics />')
  })
})
