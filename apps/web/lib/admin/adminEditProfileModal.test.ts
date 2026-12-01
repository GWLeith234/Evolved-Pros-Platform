/**
 * The admin profile modal keeps LinkedIn and Website as type=url. A stored
 * legacy bare domain ("example.com") is not a valid URL, so native form
 * validation blocks submit ("Please enter a URL") before changed-fields
 * logic runs. noValidate lets the save through; PATCH
 * /api/admin/members/[userId]/profile normalizes and validates those fields.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const modal = readFileSync(
  resolve(here, '../../components/admin/AdminEditProfileModal.tsx'),
  'utf8',
)

describe('admin edit profile modal', () => {
  it('does not let the browser block submit on a legacy bare-domain url', () => {
    const form = modal.match(/<form\b[^>]*>/)?.[0] ?? ''
    expect(form).toContain('noValidate')
    expect(modal).toContain('type="url"')
    expect(modal).toMatch(/example\.com/)
    expect(modal).toMatch(/\/api\/admin\/members\/\[userId\]\/profile/)
  })
})
