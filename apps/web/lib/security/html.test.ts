import { describe, expect, it } from 'vitest'
import { marked } from 'marked'
import { decodeHtmlEntities, escapeHtml, pinnedBodyToHtml, plainTextFromHtml, sanitizeMediaHtml } from './html'

describe('escapeHtml', () => {
  it('escapes markup and quotes', () => {
    expect(escapeHtml(`<img src=x onerror="alert(1)">`)).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
    )
  })
})

describe('pinnedBodyToHtml', () => {
  it('escapes HTML then allows bold only', () => {
    const html = pinnedBodyToHtml('Hello **team** <img src=x onerror=alert(1)>')
    expect(html).toBe('Hello <strong>team</strong> &lt;img src=x onerror=alert(1)&gt;')
    expect(html).not.toContain('<img')
  })

  it('does not let markup inside the bold markers reopen tags', () => {
    const html = pinnedBodyToHtml('**<script>alert(1)</script>**')
    expect(html).toBe('<strong>&lt;script&gt;alert(1)&lt;/script&gt;</strong>')
  })
})

describe('sanitizeMediaHtml', () => {
  it('keeps safe article markup', () => {
    const html = sanitizeMediaHtml(
      '<h2>Title</h2><p>Hi <strong>there</strong></p><ul><li>One</li></ul>',
    )
    expect(html).toContain('<h2>Title</h2>')
    expect(html).toContain('<strong>there</strong>')
    expect(html).toContain('<li>One</li>')
  })

  it('strips script tags and event handlers', () => {
    const html = sanitizeMediaHtml(
      '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)><p onclick="alert(1)">x</p>',
    )
    expect(html).not.toContain('<script')
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('onclick')
    expect(html).toContain('<p>ok</p>')
    expect(html).not.toContain('<img')
  })

  it('drops javascript and data URLs', () => {
    const html = sanitizeMediaHtml(
      '<a href="javascript:alert(1)">x</a><a href="https://evolvedpros.com">ok</a><img src="data:text/html,hi">',
    )
    expect(html).not.toContain('javascript:')
    expect(html).toContain('href="https://evolvedpros.com"')
    expect(html).not.toContain('<img')
  })

  it('escapes text so stray markup cannot land', () => {
    expect(sanitizeMediaHtml('<p>a & b</p>')).toBe('<p>a &amp; b</p>')
    expect(sanitizeMediaHtml('<p>ok</p><bogus>x</bogus>')).toBe('<p>ok</p>x')
  })

  it('decodes one entity layer before escaping so quotes are not double-encoded', () => {
    expect(
      sanitizeMediaHtml('<h2>From cowboy boots to &quot;a good pair of boots&quot;</h2>'),
    ).toBe('<h2>From cowboy boots to &quot;a good pair of boots&quot;</h2>')
    expect(sanitizeMediaHtml('<p>else&#39;s opinion</p>')).toBe("<p>else&#39;s opinion</p>")
    expect(sanitizeMediaHtml('<p>a &amp; b</p>')).toBe('<p>a &amp; b</p>')
    expect(sanitizeMediaHtml('<h2>From cowboy boots to &quot;a good pair of boots&quot;</h2>')).not.toContain('&amp;quot;')
  })

  it('keeps Tecovas marked output as real quotes after inject', async () => {
    const html = sanitizeMediaHtml(
      await marked.parse('## From cowboy boots to "a good pair of boots"'),
    )
    expect(html).toContain('From cowboy boots to &quot;a good pair of boots&quot;')
    expect(html).not.toContain('&amp;quot;')
    expect(html).not.toContain('&amp;#39;')
  })
})

describe('decodeHtmlEntities', () => {
  it('decodes one layer and leaves a second layer for escapeHtml', () => {
    expect(decodeHtmlEntities('From cowboy boots to &quot;a good pair of boots&quot;')).toBe(
      'From cowboy boots to "a good pair of boots"',
    )
    expect(decodeHtmlEntities('else&#39;s')).toBe("else's")
    expect(escapeHtml(decodeHtmlEntities('a &amp; b'))).toBe('a &amp; b')
  })
})

describe('plainTextFromHtml', () => {
  it('strips tags and decodes entities so RSS HTML never shows as copy', () => {
    expect(
      plainTextFromHtml('<p>Then &amp; Now</p><p>Watch<br>https://youtu.be/1sDFDhRfm38</p>'),
    ).toBe('Then & Now Watch https://youtu.be/1sDFDhRfm38')
    expect(plainTextFromHtml('&lt;p&gt;Hello&lt;/p&gt;')).toBe('Hello')
    expect(plainTextFromHtml(null)).toBe('')
  })
})
