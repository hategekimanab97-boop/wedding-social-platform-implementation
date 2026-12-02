import assert from 'node:assert/strict'
import { test } from 'node:test'
import { safeAuthRedirect } from '../lib/auth-redirect.ts'
import { createRecoveryCookie, validRecoveryCookie } from '../lib/recovery-cookie.ts'

test('authentication redirects cannot leave the site', () => {
  assert.equal(safeAuthRedirect('/couple/guests?tab=1'), '/couple/guests?tab=1')
  for (const value of ['https://evil.example', '//evil.example', '/\\evil.example', '/\nevil.example', null]) {
    assert.equal(safeAuthRedirect(value), '/')
  }
})

test('recovery marker is signed, bound to the user and expires', () => {
  const oldSecret = process.env.AUTH_RECOVERY_SECRET
  const oldNow = Date.now
  process.env.AUTH_RECOVERY_SECRET = 'test-secret-only'
  Date.now = () => 1_800_000_000_000
  try {
    const marker = createRecoveryCookie('user-a')
    assert.ok(marker)
    assert.equal(validRecoveryCookie(marker, 'user-a'), true)
    assert.equal(validRecoveryCookie(marker, 'user-b'), false)
    assert.equal(validRecoveryCookie(marker.replace('user-a', 'user-b'), 'user-b'), false)
    assert.equal(validRecoveryCookie(`${marker}x`, 'user-a'), false)
    Date.now = () => 1_800_000_901_000
    assert.equal(validRecoveryCookie(marker, 'user-a'), false)
  } finally {
    Date.now = oldNow
    if (oldSecret === undefined) delete process.env.AUTH_RECOVERY_SECRET
    else process.env.AUTH_RECOVERY_SECRET = oldSecret
  }
})
