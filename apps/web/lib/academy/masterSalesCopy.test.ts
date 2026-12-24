import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  MASTER_SALES_SERIES_CANONICAL,
  MSS_CATALOG,
  MSS_PRICE_FREE,
  MSS_PRICE_PRO,
  MSS_PRICE_VIP,
} from './masterSalesSeries'

const here = dirname(fileURLToPath(import.meta.url))
const webRoot = resolve(here, '../..')
const repoRoot = resolve(webRoot, '../..')

function walk(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, acc)
    else acc.push(full)
  }
  return acc
}

function mssFiles(): string[] {
  const roots = [
    resolve(webRoot, 'app/(member)/academy/master-sales-series'),
    resolve(webRoot, 'app/api/master-sales-series'),
    resolve(webRoot, 'components/academy'),
    resolve(webRoot, 'lib/academy'),
    resolve(webRoot, 'lib/resend/emails'),
    resolve(repoRoot, 'supabase/migrations'),
    resolve(repoRoot, 'supabase/storage'),
  ]
  const files: string[] = []
  for (const root of roots) {
    try {
      files.push(...walk(root))
    } catch {
      // missing optional dir
    }
  }
  return files.filter(path => {
    const lower = path.toLowerCase()
    if (lower.endsWith('.test.ts') || lower.endsWith('.test.tsx')) return false
    return (
      lower.includes('mastersales') ||
      lower.includes('master-sales') ||
      lower.includes('mss_') ||
      lower.includes('114_mss') ||
      lower.includes('115_mss') ||
      lower.includes('116_mss') ||
      lower.includes('academy-audio')
    )
  })
}

describe('Master Sales Series copy and brand rules', () => {
  it('seeds 43 lessons across 5 modules', () => {
    expect(MSS_CATALOG).toHaveLength(43)
    expect(MSS_CATALOG.filter(l => l.moduleNumber === 1)).toHaveLength(11)
    expect(MSS_CATALOG.filter(l => l.moduleNumber > 1)).toHaveLength(32)
  })

  it('keeps the forbidden vendor name out of Master Sales Series files', () => {
    const needle = ['Ven', 'dasta'].join('')
    const hits: string[] = []
    for (const file of mssFiles()) {
      const text = readFileSync(file, 'utf8')
      if (text.toLowerCase().includes(needle.toLowerCase())) hits.push(file)
    }
    expect(hits).toEqual([])
  })

  it('uses the public www canonical and never the platform host in public copy', () => {
    expect(MASTER_SALES_SERIES_CANONICAL).toBe(
      'https://www.evolvedpros.com/academy/master-sales-series',
    )
    const platform = ['platform', 'evolvedpros.com'].join('.')
    const publicFiles = mssFiles().filter(f => !f.includes('/api/'))
    for (const file of publicFiles) {
      const text = readFileSync(file, 'utf8')
      expect(text.includes(platform), file).toBe(false)
    }
    const overview = readFileSync(
      resolve(webRoot, 'app/(member)/academy/master-sales-series/page.tsx'),
      'utf8',
    )
    expect(overview).toContain('publicPageMetadata')
    expect(overview).toContain('MASTER_SALES_SERIES_PATH')
  })

  it('writes currency in the locked USD form and avoids dash punctuation in UI copy', () => {
    expect(MSS_PRICE_FREE).toBe('$0 USD')
    expect(MSS_PRICE_VIP).toBe('$99 USD/mo')
    expect(MSS_PRICE_PRO).toBe('$849 USD/mo')
    const uiFiles = mssFiles().filter(f => f.endsWith('.tsx') || f.endsWith('.ts'))
    for (const file of uiFiles) {
      const text = readFileSync(file, 'utf8')
      expect(text.includes('\u2014'), file).toBe(false)
      expect(text.includes('\u2013'), file).toBe(false)
    }
  })
})
