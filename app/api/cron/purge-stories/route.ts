import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

const BATCH_SIZE = 500

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    console.error('Story cleanup is unavailable because CRON_SECRET is not configured.')
    return NextResponse.json({ error: 'Story cleanup is not configured.' }, { status: 500 })
  }
  if (request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Story cleanup is unavailable because Supabase server credentials are not configured.')
    return NextResponse.json({ error: 'Story cleanup is not configured.' }, { status: 500 })
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: expiredStories, error: selectError } = await supabase
    .from('stories')
    .select('id, image_path')
    .lte('expires_at', new Date().toISOString())
    .limit(BATCH_SIZE)

  if (selectError) {
    console.error('Could not select expired stories:', selectError.message)
    return NextResponse.json({ error: 'Could not select expired stories.' }, { status: 500 })
  }
  if (expiredStories.length === 0) return NextResponse.json({ deleted: 0 })

  const paths = [...new Set(expiredStories.map((story) => story.image_path))]
  const { error: storageError } = await supabase.storage.from('guest-stories').remove(paths)
  if (storageError) {
    console.error('Could not remove expired story images:', storageError.message)
    return NextResponse.json({ error: 'Could not remove expired story images.' }, { status: 500 })
  }

  const { error: deleteError } = await supabase
    .from('stories')
    .delete()
    .in('id', expiredStories.map((story) => story.id))

  if (deleteError) {
    console.error('Could not delete expired stories:', deleteError.message)
    return NextResponse.json({ error: 'Could not delete expired stories.' }, { status: 500 })
  }

  return NextResponse.json({ deleted: expiredStories.length })
}
