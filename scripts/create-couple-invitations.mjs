import { createHash, randomBytes } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { loadLocalEnv } from './load-local-env.mjs'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
loadLocalEnv(rootDir)

function usage() {
  console.log(
    'Usage: pnpm db:create-couple-invitations -- --base-url https://your-site.example --bride-email bride@example.com --groom-email groom@example.com [--check-only]',
  )
}

function parseArgs(args) {
  const options = {}
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (arg === '--help') {
      options.help = true
      continue
    }
    if (arg === '--check-only') {
      options.checkOnly = true
      continue
    }
    if (!['--base-url', '--bride-email', '--groom-email'].includes(arg)) {
      throw new Error(`Unknown option: ${arg}`)
    }
    if (options[arg]) throw new Error(`Option provided more than once: ${arg}`)
    const value = args[i + 1]
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`)
    options[arg] = value
    i += 1
  }
  return options
}

function normalizeEmail(value, option) {
  const email = value.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`${option} must be a valid email address.`)
  }
  return email
}

function normalizeBaseUrl(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error('--base-url must be a valid site origin, such as https://wedding.example.')
  }

  const isLocalHttp = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !isLocalHttp) || url.username || url.password) {
    throw new Error('--base-url must use HTTPS (HTTP is allowed only for localhost).')
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error('--base-url must be the site origin only, without a path, query, or fragment.')
  }
  return url.origin
}

const options = parseArgs(process.argv.slice(2))
if (options.help) {
  usage()
  process.exit(0)
}

if (!options['--base-url'] || !options['--bride-email'] || !options['--groom-email']) {
  usage()
  throw new Error('Provide --base-url, --bride-email, and --groom-email.')
}

const baseUrl = normalizeBaseUrl(options['--base-url'])
const brideEmail = normalizeEmail(options['--bride-email'], '--bride-email')
const groomEmail = normalizeEmail(options['--groom-email'], '--groom-email')
if (brideEmail === groomEmail) throw new Error('Bride and Groom must use different email addresses.')

const connectionString = process.env.POSTGRES_URL_NON_POOLING?.trim()
if (!connectionString) {
  throw new Error('POSTGRES_URL_NON_POOLING is missing. Add the Supabase PostgreSQL connection string to .env.local.')
}

const db = new pg.Client({
  connectionString: connectionString.replace(/[?&]sslmode=[^&]*/, ''),
  ssl: { rejectUnauthorized: false },
})

await db.connect()
try {
  await db.query('begin')
  try {
    const { rows: weddings } = await db.query(
      'select id from public.weddings where is_default for update',
    )
    if (weddings.length !== 1) throw new Error('Expected exactly one default wedding workspace.')
    const weddingId = weddings[0].id
    const roles = ['BRIDE', 'GROOM']

    const { rows: occupiedRoles } = await db.query(
      `select distinct role from public.wedding_members
       where wedding_id = $1 and role = any($2::text[])`,
      [weddingId, roles],
    )
    if (occupiedRoles.length > 0) {
      throw new Error(
        'Bride and Groom role slots must both be empty before invitations can be created. Remove or replace demo couple accounts first.',
      )
    }

    const { rows: pendingInvitations } = await db.query(
      `select distinct role from public.couple_invitations
       where wedding_id = $1 and role = any($2::text[])
         and used_at is null and expires_at > now()`,
      [weddingId, roles],
    )
    if (pendingInvitations.length > 0) {
      throw new Error(
        'An unexpired couple invitation already exists. Let it expire or resolve it before creating another set.',
      )
    }

    const emails = [brideEmail, groomEmail]
    const { rows: existingUsers } = await db.query(
      'select 1 from auth.users where lower(email) = any($1::text[]) limit 1',
      [emails],
    )
    if (existingUsers.length > 0) {
      throw new Error('A supplied email already has an account. Use new email addresses for these invitations.')
    }

    if (options.checkOnly) {
      await db.query('rollback')
      console.log('Both couple roles and email addresses are available. No invitations were created.')
    } else {
      const invitations = []
      for (const [role, email] of [
        ['BRIDE', brideEmail],
        ['GROOM', groomEmail],
      ]) {
        const token = randomBytes(32).toString('hex')
        const tokenHash = createHash('sha256').update(token).digest('hex')
        const { rows } = await db.query(
          `insert into public.couple_invitations (wedding_id, role, email, token_hash)
           values ($1, $2, $3, $4)
           returning expires_at`,
          [weddingId, role, email, tokenHash],
        )
        const invitationUrl = new URL('/auth/couple-invitation', baseUrl)
        invitationUrl.searchParams.set('token', token)
        invitations.push({ role, email, url: invitationUrl.toString(), expiresAt: rows[0].expires_at })
      }

      await db.query('commit')
      console.log('Invitations created. Send each private link only to its intended recipient:')
      for (const invitation of invitations) {
        console.log(`${invitation.role} (${invitation.email}) — expires ${new Date(invitation.expiresAt).toISOString()}`)
        console.log(invitation.url)
      }
    }
  } catch (error) {
    await db.query('rollback')
    throw error
  }
} finally {
  await db.end()
}
