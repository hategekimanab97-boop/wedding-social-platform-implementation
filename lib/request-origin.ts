import type { NextRequest } from 'next/server'

// Next.js may use an internal hostname for nextUrl behind a proxy.
export function requestOrigin(request: NextRequest) {
  const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim() || request.headers.get('host')
  const protocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() || request.nextUrl.protocol.replace(':', '')
  if (!host || !['http', 'https'].includes(protocol)) return request.nextUrl.origin
  try {
    const url = new URL(`${protocol}://${host}`)
    return url.host === host.toLowerCase() ? url.origin : request.nextUrl.origin
  } catch {
    return request.nextUrl.origin
  }
}
