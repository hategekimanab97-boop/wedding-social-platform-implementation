// Runs against the configured database inside a transaction that is always rolled back.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import pg from 'pg'
import { loadLocalEnv } from '../../scripts/load-local-env.mjs'

loadLocalEnv(process.cwd())

test('message access, media, receipts and summaries honor each recipient', async () => {
  const connectionString = process.env.POSTGRES_URL_NON_POOLING?.trim()
  assert.ok(connectionString, 'POSTGRES_URL_NON_POOLING is required')
  const client = new pg.Client({ connectionString: connectionString.replace(/[?&]sslmode=[^&]*/, ''), ssl: { rejectUnauthorized: false } })
  await client.connect()
  const ids = Object.fromEntries(['wedding', 'guest', 'other', 'bride', 'groom', 'conv', 'privateConv', 'brideText', 'groomText', 'bothText', 'photo', 'voice', 'privateText'].map((name) => [name, randomUUID()]))
  const imagePath = `${ids.wedding}/${ids.guest}/photo.jpg`
  const voicePath = `${ids.wedding}/${ids.guest}/voice.wav`
  async function as(id) {
    await client.query('set local role authenticated')
    await client.query('select set_config($1, $2, true)', ['request.jwt.claims', JSON.stringify({ sub: id, role: 'authenticated' })])
  }
  async function rows(sql, params = []) { return (await client.query(sql, params)).rows }
  try {
    await client.query('begin')
    const alreadyApplied = await rows("select to_regclass('_dj_migrations.applied') as tracking")
    const installed = alreadyApplied[0].tracking && (await rows('select 1 from _dj_migrations.applied where filename=$1', ['007_message_recipient_privacy.sql'])).length > 0
    if (!installed) {
      const migration = (await readFile('supabase/migrations/007_message_recipient_privacy.sql', 'utf8'))
        .replace(/^\s*begin\s*;\s*/i, '').replace(/\s*commit\s*;\s*$/i, '')
      await client.query(migration)
    }

    for (const id of [ids.guest, ids.other, ids.bride, ids.groom]) {
      await client.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [id, `${id}@example.invalid`, JSON.stringify({ full_name: 'Privacy test' })])
    }
    await client.query('insert into public.weddings (id, title, is_default) values ($1, $2, false)', [ids.wedding, 'Privacy test'])
    for (const [id, role] of [[ids.guest, 'GUEST'], [ids.other, 'GUEST'], [ids.bride, 'BRIDE'], [ids.groom, 'GROOM']]) {
      await client.query('insert into public.wedding_members (wedding_id, user_id, role) values ($1,$2,$3)', [ids.wedding, id, role])
    }
    await client.query('insert into public.conversations (id, wedding_id, guest_id) values ($1,$2,$3),($4,$2,$5)', [ids.conv, ids.wedding, ids.guest, ids.privateConv, ids.other])
    async function insert(id, conv, sender, recipient, kind, body, path, duration = null) {
      await client.query('insert into public.messages (id, conversation_id, wedding_id, sender_id, recipient, kind, body, media_path, duration_seconds) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [id, conv, ids.wedding, sender, recipient, kind, body, path, duration])
    }
    await insert(ids.brideText, ids.conv, ids.guest, 'BRIDE', 'text', 'bride secret', null)
    await insert(ids.groomText, ids.conv, ids.guest, 'GROOM', 'text', 'groom secret', null)
    await insert(ids.bothText, ids.conv, ids.guest, 'BOTH', 'text', 'shared message', null)
    await insert(ids.photo, ids.conv, ids.guest, 'BRIDE', 'image', 'private photo', imagePath)
    await insert(ids.voice, ids.conv, ids.guest, 'GROOM', 'voice', null, voicePath, 1)
    await insert(ids.privateText, ids.privateConv, ids.other, 'BRIDE', 'text', 'other private', null)
    await client.query('insert into storage.objects (bucket_id, name) values ($1,$2),($3,$4)', ['private-message-media', imagePath, 'voice-notes', voicePath])
    await client.query('insert into public.audit_logs (wedding_id, action, details) values ($1, $2, $3)', [ids.wedding, 'gallery_published_from_message', JSON.stringify({ message_id: ids.photo })])

    await as(ids.bride)
    let visible = await rows('select id from public.messages where conversation_id=$1', [ids.conv])
    assert.deepEqual(new Set(visible.map((r) => r.id)), new Set([ids.brideText, ids.bothText, ids.photo]))
    assert.equal((await rows('select name from storage.objects where name=$1', [imagePath])).length, 1)
    assert.equal((await rows('select name from storage.objects where name=$1', [voicePath])).length, 0)
    await client.query('select public.mark_conversation_read($1)', [ids.conv])
    assert.equal((await rows('select * from public.couple_message_summaries($1) where conversation_id=$2', [ids.wedding, ids.conv]))[0].unread, false)

    await as(ids.groom)
    visible = await rows('select id from public.messages where conversation_id=$1', [ids.conv])
    assert.deepEqual(new Set(visible.map((r) => r.id)), new Set([ids.groomText, ids.bothText, ids.voice]))
    assert.equal((await rows('select id from public.conversations where id=$1', [ids.privateConv])).length, 0)
    assert.equal((await rows('select name from storage.objects where name=$1', [imagePath])).length, 0)
    assert.equal((await rows('select name from storage.objects where name=$1', [voicePath])).length, 1)
    assert.equal((await rows('select * from public.audit_logs where details->>$1=$2', ['message_id', ids.photo])).length, 0)
    await client.query('select public.log_audit($1,$2,$3)', [ids.wedding, 'gallery_published_from_message', JSON.stringify({ message_id: ids.photo })])
    assert.equal((await rows('select * from public.audit_logs where details->>$1=$2', ['message_id', ids.photo])).length, 0)
    await client.query('savepoint denied_gallery')
    await assert.rejects(client.query('insert into public.gallery_photos (wedding_id,image_path,source_message_id,published_by) values ($1,$2,$3,$4)', [ids.wedding, `${ids.wedding}/test.jpg`, ids.photo, ids.groom]))
    await client.query('rollback to savepoint denied_gallery')
    assert.equal((await rows('select * from public.notifications where conversation_id=$1', [ids.conv])).length, 0)
    const groomSummary = (await rows('select * from public.couple_message_summaries($1) where conversation_id=$2', [ids.wedding, ids.conv]))[0]
    assert.equal(groomSummary.unread, true)
    assert.ok(['groom secret', 'shared message', 'Sent a voice note'].includes(groomSummary.preview))
    await client.query('select public.mark_conversation_read($1)', [ids.conv])
    assert.equal((await rows('select * from public.couple_message_summaries($1) where conversation_id=$2', [ids.wedding, ids.conv]))[0].unread, false)

    await as(ids.guest)
    assert.equal((await rows('select id from public.messages where conversation_id=$1', [ids.conv])).length, 5)
    assert.equal((await rows('select * from public.couple_message_summaries($1)', [ids.wedding])).length, 0)
    assert.equal((await rows('select id from public.messages where id=$1', [ids.privateText])).length, 0)
    assert.equal((await rows('select name from storage.objects where name=$1', [imagePath])).length, 1)
    const readBy = await rows('select user_id from public.message_reads where message_id=$1', [ids.bothText])
    assert.deepEqual(new Set(readBy.map((r) => r.user_id)), new Set([ids.bride, ids.groom]))
    await client.query('select public.unsend_message($1)', [ids.photo])
    assert.equal((await rows('select name from storage.objects where name=$1', [imagePath])).length, 0)
    await as(ids.bride)
    assert.equal((await rows('select name from storage.objects where name=$1', [imagePath])).length, 0)
    assert.equal((await rows('select last_message_preview from public.conversations where id=$1', [ids.conv]))[0].last_message_preview, null)
    await client.query('reset role')
    await client.query('update public.conversations set guest_id=null where id=$1', [ids.privateConv])
    await client.query('update public.messages set sender_id=null where id=$1', [ids.privateText])
    await as(ids.bride)
    assert.equal((await rows('select id from public.messages where id=$1', [ids.privateText])).length, 1)
    await as(ids.groom)
    assert.equal((await rows('select id from public.messages where id=$1', [ids.privateText])).length, 0)
  } finally {
    await client.query('rollback')
    await client.end()
  }
})
