import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { loadLocalEnv } from './load-local-env.mjs'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
loadLocalEnv(rootDir)

const connectionString = process.env.POSTGRES_URL_NON_POOLING?.trim()
if (!connectionString) {
  throw new Error(
    'POSTGRES_URL_NON_POOLING is missing. Add your Supabase PostgreSQL connection string to .env.local.',
  )
}

let connectionUrl
try {
  connectionUrl = new URL(connectionString)
} catch {
  throw new Error(
    'POSTGRES_URL_NON_POOLING must be the complete PostgreSQL URI from Supabase Connect. URL-encode reserved characters in the password.',
  )
}

if (!['postgres:', 'postgresql:'].includes(connectionUrl.protocol)) {
  throw new Error('POSTGRES_URL_NON_POOLING must use the postgres:// or postgresql:// scheme.')
}

if (!connectionUrl.username || !connectionUrl.password || !connectionUrl.hostname) {
  throw new Error(
    'POSTGRES_URL_NON_POOLING must include the database username, password, and host from Supabase Connect.',
  )
}

const migrationsDir = join(rootDir, 'supabase', 'migrations')
const migrations = readdirSync(migrationsDir)
  .filter((name) => /^\d+_.+\.sql$/i.test(name))
  .sort()

if (migrations.length === 0) {
  throw new Error(`No SQL migrations found in ${migrationsDir}.`)
}

const client = new pg.Client({
  connectionString: connectionString.replace(/[?&]sslmode=[^&]*/, ''),
  ssl: { rejectUnauthorized: false },
})

await client.connect()
try {
  await client.query('create schema if not exists _dj_migrations')
  await client.query('revoke all on schema _dj_migrations from public')
  await client.query(`
    create table if not exists _dj_migrations.applied (
      filename text primary key,
      applied_at timestamptz not null default now()
    )
  `)
  await client.query('revoke all on table _dj_migrations.applied from public')

  for (const filename of migrations) {
    const { rows } = await client.query(
      'select 1 from _dj_migrations.applied where filename = $1',
      [filename],
    )
    if (rows.length > 0) {
      console.log(`Already applied: ${filename}`)
      continue
    }

    const sql = readFileSync(join(migrationsDir, filename), 'utf8')
      .replace(/^\uFEFF/, '')
      .replace(/^\s*begin\s*;\s*/i, '')
      .replace(/\s*commit\s*;\s*$/i, '')

    await client.query('begin')
    try {
      await client.query(sql)
      await client.query('insert into _dj_migrations.applied (filename) values ($1)', [filename])
      await client.query('commit')
      console.log(`Applied: ${filename}`)
    } catch (error) {
      await client.query('rollback')
      throw new Error(`Migration failed (${filename}): ${error.message}`)
    }
  }

  console.log('Database migrations are up to date.')
} finally {
  await client.end()
}
