import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

const MAX_AGE_SECONDS = 900

function signature(userId: string, expires: number, secret: string) {
  return createHmac('sha256', secret).update(`${userId}:${expires}`).digest('base64url')
}

function secret() {
  return process.env.AUTH_RECOVERY_SECRET?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
}

export function createRecoveryCookie(userId: string) {
  const key = secret()
  if (!key) return null
  const expires = Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS
  return `${userId}:${expires}:${signature(userId, expires, key)}`
}

export function validRecoveryCookie(value: string | undefined, userId: string) {
  const key = secret()
  if (!key || !value) return false
  const [id, expiresString, mac, extra] = value.split(':')
  const expires = Number(expiresString)
  if (extra || id !== userId || !Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000) || !mac) return false
  const expected = Buffer.from(signature(id, expires, key))
  const actual = Buffer.from(mac)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
