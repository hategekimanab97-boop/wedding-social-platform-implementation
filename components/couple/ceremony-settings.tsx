'use client'

import { useEffect, useMemo, useState } from 'react'
import { CalendarHeart, Loader2, LockKeyhole, LockKeyholeOpen } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { weddingDateLabel } from '@/lib/format'
import { fromZonedInput, timeZones, toZonedInput } from '@/lib/timezone'
import { isSubmissionOpen } from '@/lib/types'
import { cn } from '@/lib/utils'
import { usePortal, useWedding } from '@/components/portal/portal-context'
import { PageHeader } from '@/components/portal/app-shell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

const selectClass =
  'h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-input/30'

export function CeremonySettings() {
  const { weddingId } = usePortal()
  const { data: wedding, mutate } = useWedding()
  const zones = useMemo(() => timeZones(), [])
  const [form, setForm] = useState({ title: '', date: '', timezone: 'UTC', venue: '', location: '', description: '', closeAt: '' })
  const [busy, setBusy] = useState(false)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (!wedding) return
    setForm({
      title: wedding.title,
      date: toZonedInput(wedding.wedding_date, wedding.timezone),
      timezone: wedding.timezone,
      venue: wedding.venue ?? '',
      location: wedding.location ?? '',
      description: wedding.description ?? '',
      closeAt: toZonedInput(wedding.submissions_close_at, wedding.timezone),
    })
  }, [wedding])

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('weddings')
      .update({
        title: form.title.trim() || 'Deborah & Justin',
        wedding_date: fromZonedInput(form.date, form.timezone),
        timezone: form.timezone,
        venue: form.venue.trim() || null,
        location: form.location.trim() || null,
        description: form.description.trim() || null,
        submissions_close_at: fromZonedInput(form.closeAt, form.timezone),
      })
      .eq('id', weddingId)
    setBusy(false)
    if (error) return toast.error('Could not save ceremony settings.')
    await supabase.rpc('log_audit', { w: weddingId, act: 'ceremony_updated', det: {} })
    mutate()
    toast.success('Ceremony settings saved')
  }

  async function setClosed(closed: boolean) {
    if (closed && !window.confirm('Close submissions? Guests will no longer be able to send messages, photos, voice notes or stories.'))
      return
    setClosing(true)
    const supabase = createClient()
    const { error } = await supabase.from('weddings').update({ submissions_closed: closed }).eq('id', weddingId)
    setClosing(false)
    if (error) return toast.error('Could not update submissions.')
    await supabase.rpc('log_audit', { w: weddingId, act: closed ? 'submissions_closed' : 'submissions_reopened', det: {} })
    mutate()
    toast.success(closed ? 'Submissions closed' : 'Submissions reopened')
  }

  const open = isSubmissionOpen(wedding)

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-10 md:px-8">
      <PageHeader title="Ceremony" />

      <section
        className={cn('flex flex-col gap-3 rounded-2xl border p-5', !open && 'border-destructive/40 bg-destructive/5')}
        aria-labelledby="closure-h"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {open ? (
              <LockKeyholeOpen className="mt-0.5 size-5 text-primary" aria-hidden="true" />
            ) : (
              <LockKeyhole className="mt-0.5 size-5 text-destructive" aria-hidden="true" />
            )}
            <div>
              <h2 id="closure-h" className="font-semibold">
                Guest submissions {open ? 'open' : 'closed'}
              </h2>
              <p className="text-sm text-muted-foreground">
                {open
                  ? 'Guests can send messages, photos, voice notes and stories.'
                  : `Closed${wedding?.closed_at ? ` on ${new Date(wedding.closed_at).toLocaleString()}` : ''}. Existing stories, gallery and messages remain available.`}
              </p>
            </div>
          </div>
          <Switch
            checked={!open}
            disabled={closing || !wedding}
            onCheckedChange={(checked) => setClosed(checked)}
            aria-label="Close guest submissions"
          />
        </div>
      </section>

      <form onSubmit={save} className="flex flex-col gap-4 rounded-2xl border bg-card p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <CalendarHeart className="size-4 text-primary" aria-hidden="true" /> Wedding details
        </h2>
        <div className="flex flex-col gap-2">
          <Label htmlFor="title">Wedding title</Label>
          <Input id="title" maxLength={80} value={form.title} onChange={set('title')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="date">Wedding date &amp; time</Label>
            <Input id="date" type="datetime-local" value={form.date} onChange={set('date')} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="timezone">Wedding timezone</Label>
            <select id="timezone" className={selectClass} value={form.timezone} onChange={set('timezone')}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>
        {wedding?.wedding_date && (
          <p className="text-xs text-muted-foreground">Shown to guests as: {weddingDateLabel(wedding.wedding_date, wedding.timezone)}</p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="venue">Venue</Label>
            <Input id="venue" maxLength={120} value={form.venue} onChange={set('venue')} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="location">Location</Label>
            <Input id="location" maxLength={120} value={form.location} onChange={set('location')} />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="description">Event description</Label>
          <Textarea id="description" maxLength={1000} rows={4} value={form.description} onChange={set('description')} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="closeAt">Scheduled closing time (optional)</Label>
          <Input id="closeAt" type="datetime-local" value={form.closeAt} onChange={set('closeAt')} />
          <p className="text-xs text-muted-foreground">
            Submissions close automatically at this exact time in the wedding timezone. Leave empty to close manually.
          </p>
        </div>
        <Button type="submit" className="self-start" disabled={busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden="true" />} Save details
        </Button>
      </form>
    </div>
  )
}
