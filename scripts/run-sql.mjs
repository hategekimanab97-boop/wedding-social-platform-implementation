import { readFileSync } from 'node:fs'
import pg from 'pg'

const url = process.env.POSTGRES_URL_NON_POOLING
if (!url) throw new Error('POSTGRES_URL_NON_POOLING is not set')

const client = new pg.Client({
  connectionString: url.replace(/[?&]sslmode=[^&]*/, ''),
  ssl: { rejectUnauthorized: false },
})
await client.connect()
try {
  const arg = process.argv[2]
  const sql = arg.endsWith('.sql') ? readFileSync(arg, 'utf8') : arg
  const res = await client.query(sql)
  const results = Array.isArray(res) ? res : [res]
  for (const r of results) if (r.rows?.length) console.table(r.rows)
  console.log('OK')
} finally {
  await client.end()
}
