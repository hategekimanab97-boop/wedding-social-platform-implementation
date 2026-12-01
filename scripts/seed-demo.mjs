// Provisions test accounts using the same invitation flow as real couple onboarding.
import { createHash, randomBytes } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { createClient } from '@supabase/supabase-js'
import { loadLocalEnv } from './load-local-env.mjs'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
loadLocalEnv(rootDir)

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const connectionString = process.env.POSTGRES_URL_NON_POOLING?.trim()

if (!supabaseUrl) throw new Error('NEXT_PUBLIC_SUPABASE_URL is missing from .env.local.')
if (!serviceRoleKey) {
  throw new Error(
    'SUPABASE_SERVICE_ROLE_KEY is missing. Add the server-only key from Supabase API settings to .env.local.',
  )
}
if (!connectionString) throw new Error('POSTGRES_URL_NON_POOLING is missing from .env.local.')

const accounts = [
  { email: 'demo-bride@dj-wedding.app', full_name: 'Demo Bride', role: 'BRIDE' },
  { email: 'demo-groom@dj-wedding.app', full_name: 'Demo Groom', role: 'GROOM' },
  { email: 'demo-guest@dj-wedding.app', full_name: 'Demo Guest', role: 'GUEST' },
]

const db = new pg.Client({
  connectionString: connectionString.replace(/[?&]sslmode=[^&]*/, ''),
  ssl: { rejectUnauthorized: false },
})
await db.connect()
const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
})

try {
  const { rows: weddings } = await db.query('select id from public.weddings where is_default')
  if (weddings.length !== 1) throw new Error('Expected exactly one default wedding workspace.')
  const weddingId = weddings[0].id

  const { rows: occupiedRoles } = await db.query(
    `select role from public.wedding_members
     where wedding_id = $1 and role in ('BRIDE', 'GROOM')`,
    [weddingId],
  )
  if (occupiedRoles.length > 0) {
    throw new Error(
      'A BRIDE or GROOM role is already assigned in the default wedding. Demo couple accounts cannot replace existing couple members.',
    )
  }

  const emails = accounts.map((account) => account.email)
  const { rows: existingUsers } = await db.query(
    'select 1 from auth.users where lower(email) = any($1::text[])',
    [emails],
  )
  if (existingUsers.length > 0) {
    throw new Error('A demo email already exists. No demo users were created; resolve the email conflict first.')
  }

  const credentials = []
  const createdUserIds = []
  const invitationHashes = []
  try {
    for (const account of accounts) {
      const password = randomBytes(24).toString('base64url')
      const metadata = { full_name: account.full_name }
      let invitationHash

      if (account.role !== 'GUEST') {
        const token = randomBytes(32).toString('hex')
        invitationHash = createHash('sha256').update(token).digest('hex')
        await db.query(
          'insert into public.couple_invitations (wedding_id, role, email, token_hash) values ($1, $2, $3, $4)',
          [weddingId, account.role, account.email, invitationHash],
        )
        invitationHashes.push(invitationHash)
        metadata.invite_token = token
      }

      const { data, error } = await admin.auth.admin.createUser({
        email: account.email,
        password,
        email_confirm: true,
        user_metadata: metadata,
      })
      if (error) {
        throw new Error(`Could not create the ${account.role} demo account: ${error.message}`)
      }
      if (!data.user) throw new Error(`Supabase did not return the new ${account.role} user.`)
      createdUserIds.push(data.user.id)

      if (invitationHash) {
        const { error: metadataError } = await admin.auth.admin.updateUserById(data.user.id, {
          user_metadata: { full_name: account.full_name },
        })
        if (metadataError) {
          throw new Error(`Could not clear the one-time invite token: ${metadataError.message}`)
        }
      }

      credentials.push({ role: account.role, email: account.email, password })
    }
  } catch (error) {
    const cleanupFailures = []
    for (const userId of createdUserIds.reverse()) {
      const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
      if (deleteError) cleanupFailures.push(deleteError.message)
    }
    if (invitationHashes.length > 0) {
      await db.query('delete from public.couple_invitations where token_hash = any($1::text[])', [
        invitationHashes,
      ])
    }
    if (cleanupFailures.length > 0) {
      throw new Error(`Demo account creation failed and cleanup was incomplete: ${cleanupFailures.join('; ')}`)
    }
    throw error
  }

  console.log('Demo accounts created. Save these temporary passwords and change them after first sign-in:')
  console.table(credentials)
} finally {
  await db.end()
}
