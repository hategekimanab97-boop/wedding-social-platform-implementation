// Usage: node scripts/create-couple-invitation.mjs <BRIDE|GROOM> <email> [baseUrl]
// Prints a one-time onboarding link. Only the token hash is stored.
import { createHash, randomBytes } from 'node:crypto'
import pg from 'pg'

const [role, email, baseUrl = 'http://localhost:3000'] = process.argv.slice(2)
if (!['BRIDE', 'GROOM'].includes(role) || !email) {
  console.error('Usage: node scripts/create-couple-invitation.mjs <BRIDE|GROOM> <email> [baseUrl]')
  process.exit(1)
}

const db = new pg.Client({
  connectionString: process.env.POSTGRES_URL_NON_POOLING.replace(/[?&]sslmode=[^&]*/, ''),
  ssl: { rejectUnauthorized: false },
})
await db.connect()
const { rows } = await db.query('select id from public.weddings where is_default')
const token = randomBytes(32).toString('hex')
await db.query(
  'insert into public.couple_invitations (wedding_id, role, email, token_hash) values ($1, $2, $3, $4)',
  [rows[0].id, role, email, createHash('sha256').update(token).digest('hex')],
)
await db.end()
console.log(`${baseUrl}/auth/couple-invitation?token=${token}&email=${encodeURIComponent(email)}`)
