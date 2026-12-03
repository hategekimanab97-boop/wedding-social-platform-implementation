import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { after, before, test } from 'node:test'

let authServer
let app
let base
let verifyRequests = 0

before(async () => {
  authServer = createServer(async (req, res) => {
    if (req.url?.startsWith('/auth/v1/user') && req.method === 'GET') {
      res.setHeader('content-type', 'application/json')
      return res.end(JSON.stringify({ id: 'user-id', aud: 'authenticated', email: 'old@example.com', new_email: 'new@example.com' }))
    }
    if (req.url?.startsWith('/auth/v1/verify')) {
      verifyRequests++
      let body = ''
      for await (const chunk of req) body += chunk
      const { token_hash } = JSON.parse(body)
      res.setHeader('content-type', 'application/json')
      res.setHeader('x-supabase-api-version', '2024-01-01')
      if (token_hash === 'partial') return res.end(JSON.stringify({ msg: 'confirm the other email', code: '200' }))
      if (token_hash === 'invalid') {
        res.statusCode = 403
        return res.end(JSON.stringify({ code: 'otp_expired', msg: 'expired' }))
      }
      if (token_hash === 'unexpected') {
        res.statusCode = 400
        return res.end(JSON.stringify({ code: 'validation_failed', msg: 'verification failed' }))
      }
      if (token_hash === 'unavailable') {
        res.statusCode = 503
        return res.end(JSON.stringify({ msg: 'service unavailable' }))
      }
      return res.end(JSON.stringify({
        access_token: 'test.access.token', refresh_token: 'refresh-token', token_type: 'bearer',
        expires_in: 3600, user: { id: 'user-id', aud: 'authenticated', email: 'test@example.com' },
      }))
    }
    res.statusCode = 404
    res.end()
  })
  authServer.listen(0, '127.0.0.1')
  await once(authServer, 'listening')
  const authPort = authServer.address().port
  const reservation = createServer().listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const port = reservation.address().port
  await new Promise((resolve) => reservation.close(resolve))
  base = `http://127.0.0.1:${port}`
  app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-H', '127.0.0.1', '-p', String(port)], {
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${authPort}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-key', AUTH_RECOVERY_SECRET: 'test-secret' },
    stdio: 'inherit',
  })
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${base}/auth/confirm`); return } catch { await new Promise((resolve) => setTimeout(resolve, 100)) }
  }
  throw new Error('Next.js did not start')
})

after(async () => {
  app?.kill()
  if (authServer) await new Promise((resolve) => authServer.close(resolve))
})

async function submit(type, token, next = '/') {
  return fetch(`${base}/auth/callback`, {
    method: 'POST', redirect: 'manual', headers: { origin: base },
    body: new URLSearchParams({ type, token_hash: token, next }),
  })
}

test('opening a link does not consume its one-time token', async () => {
  const before = verifyRequests
  const response = await fetch(`${base}/auth/callback?token_hash=example&type=signup`, { redirect: 'manual' })
  assert.equal(response.status, 307)
  assert.match(response.headers.get('location'), /\/auth\/confirm\?/)
  assert.equal(verifyRequests, before)
  const page = await fetch(response.headers.get('location'))
  assert.match(await page.text(), /Confirm your request/)
  assert.equal(verifyRequests, before)
})

test('email change distinguishes first and final confirmations', async () => {
  const partial = await submit('email_change', 'partial')
  assert.equal(partial.status, 303, await partial.clone().text())
  assert.match(partial.headers.get('location'), /status=pending/)
  const complete = await submit('email_change', 'complete')
  assert.match(complete.headers.get('location'), /status=complete/)
})

test('a pending account is never presented as an updated email', async () => {
  const session = {
    access_token: 'test.access.token', refresh_token: 'refresh-token', token_type: 'bearer',
    expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'user-id', aud: 'authenticated', email: 'old@example.com' },
  }
  const cookie = `sb-127-auth-token=base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`
  const response = await fetch(`${base}/auth/email-change?status=complete`, { headers: { cookie } })
  const html = await response.text()
  assert.match(html, /Email change pending/)
  assert.match(html, /old@example\.com/)
  assert.match(html, /new@example\.com/)
  assert.doesNotMatch(html, /Email updated/)
})

test('recovery requires verified token and rejects invalid or cross-origin requests', async () => {
  const recovery = await submit('recovery', 'valid')
  assert.equal(recovery.status, 303, await recovery.clone().text())
  assert.match(recovery.headers.get('location'), /\/auth\/reset-password$/)
  assert.match(recovery.headers.get('set-cookie'), /recovery-user=.*HttpOnly/)
  assert.match((await submit('signup', 'invalid')).headers.get('location'), /reason=link/)
  const rejected = await fetch(`${base}/auth/callback`, { method: 'POST', headers: { origin: 'https://other.example' } })
  assert.equal(rejected.status, 403)
})

test('signup verification sets a session and redirects to the requested portal', async () => {
  const response = await submit('signup', 'valid', '/couple/guests')
  assert.equal(response.status, 303)
  assert.equal(new URL(response.headers.get('location')).pathname, '/couple/guests')
  assert.match(response.headers.get('set-cookie'), /sb-127-auth-token/)
})

test('verification errors describe the actual failure and offer the appropriate recovery', async () => {
  for (const [type, token, reason] of [
    ['signup', 'invalid', 'link'],
    ['signup', 'unexpected', 'verification'],
    ['signup', 'unavailable', 'unavailable'],
    ['recovery', 'invalid', 'link'],
    ['email_change', 'invalid', 'link'],
  ]) {
    const response = await submit(type, token)
    const location = new URL(response.headers.get('location'))
    assert.equal(location.searchParams.get('reason'), reason)
    assert.equal(location.searchParams.get('type'), type)
    const page = await fetch(location)
    const html = await page.text()
    if (type === 'signup') {
      assert.match(html, /Resend verification email/)
      assert.doesNotMatch(html, /Request a reset link/)
    } else if (type === 'recovery') {
      assert.match(html, /Request a reset link/)
      assert.doesNotMatch(html, /Resend verification email/)
    } else {
      assert.match(html, /check your profile/)
      assert.doesNotMatch(html, /Resend verification email|Request a reset link/)
    }
    if (reason === 'verification' || reason === 'unavailable') assert.doesNotMatch(html, /has expired/)
  }
})

test('missing PKCE verifier is not reported as an expired link', async () => {
  const response = await fetch(`${base}/auth/callback?code=example`, { redirect: 'manual' })
  const location = new URL(response.headers.get('location'))
  assert.equal(location.searchParams.get('reason'), 'browser')
  const html = await (await fetch(location)).text()
  assert.match(html, /browser where you requested it/)
  assert.doesNotMatch(html, /has expired/)
})

test('callback without a code retains recovery context and provides reset action', async () => {
  const response = await fetch(`${base}/auth/callback?next=%2Fauth%2Freset-password`, { redirect: 'manual' })
  const location = new URL(response.headers.get('location'))
  assert.equal(location.searchParams.get('reason'), 'verification')
  assert.equal(location.searchParams.get('type'), 'recovery')
  const html = await (await fetch(location)).text()
  assert.match(html, /Request a reset link/)
  assert.doesNotMatch(html, /Resend verification email/)
})

test('verification resend page asks for an email address', async () => {
  const response = await fetch(`${base}/auth/resend-verification`)
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.match(html, /Enter the email address you used to create your account/)
  assert.match(html, /Send verification email/)
})
