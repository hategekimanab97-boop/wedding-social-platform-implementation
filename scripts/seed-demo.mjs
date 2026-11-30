// Provisions demo accounts. Couple accounts go through the real invitation flow
// (hashed token -> handle_new_user trigger assigns the role). Run with env loaded.
import { createHash, randomBytes } from 'node:crypto'
import pg from 'pg'
import { createClient } from '@supabase/supabase-js'

const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'Wedding2026!'
const accounts = [
  { email: 'deborah@dj-wedding.app', full_name: 'Deborah', role: 'BRIDE' },
  { email: 'justin@dj-wedding.app', full_name: 'Captain Justin', role: 'GROOM' },
  { email: 'guest@dj-wedding.app', full_name: 'Grace Guest', role: 'GUEST' },
]

const db = new pg.Client({
  connectionString: process.env.POSTGRES_URL_NON_POOLING.replace(/[?&]sslmode=[^&]*/, ''),
  ssl: { rejectUnauthorized: false },
})
await db.connect()
const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

const { rows } = await db.query('select id from public.weddings where is_default')
const weddingId = rows[0].id

for (const acc of accounts) {
  const existing = await db.query('select id from auth.users where lower(email) = lower($1)', [acc.email])
  if (existing.rows.length) {
    console.log(`exists: ${acc.email}`)
    continue
  }
  const metadata = { full_name: acc.full_name }
  if (acc.role !== 'GUEST') {
    const token = randomBytes(32).toString('hex')
    await db.query(
      'insert into public.couple_invitations (wedding_id, role, email, token_hash) values ($1, $2, $3, $4)',
      [weddingId, acc.role, acc.email, createHash('sha256').update(token).digest('hex')],
    )
    metadata.invite_token = token
  }
  const { error } = await admin.auth.admin.createUser({
    email: acc.email,
    password: DEMO_PASSWORD,
    email_confirm: true,
    user_metadata: metadata,
  })
  if (error) throw new Error(`${acc.email}: ${error.message}`)
  // Remove the token from metadata once consumed.
  if (metadata.invite_token) {
    const { rows: u } = await db.query('select id from auth.users where lower(email) = lower($1)', [acc.email])
    await admin.auth.admin.updateUserById(u[0].id, { user_metadata: { full_name: acc.full_name, invite_token: null } })
  }
  console.log(`created: ${acc.email} (${acc.role})`)
}

const check = await db.query(`
  select u.email, m.role from auth.users u
  join public.wedding_members m on m.user_id = u.id
  where u.email like '%@dj-wedding.app' order by m.role`)
console.table(check.rows)
await db.end()
