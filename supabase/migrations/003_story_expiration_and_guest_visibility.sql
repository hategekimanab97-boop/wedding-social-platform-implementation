begin;

-- Existing timestamps may have been supplied by a client; normalize them to the
-- server-created 24-hour lifetime before enforcing it for future inserts.
update public.stories
set created_at = least(created_at, now()),
    expires_at = least(created_at, now()) + interval '24 hours';

create or replace function public.set_story_lifetime()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  new.expires_at := new.created_at + interval '24 hours';
  return new;
end;
$$;

drop trigger if exists stories_set_lifetime on public.stories;
create trigger stories_set_lifetime
  before insert on public.stories
  for each row execute function public.set_story_lifetime();

create index if not exists stories_expires_at_idx on public.stories (expires_at);

drop policy if exists stories_select on public.stories;
create policy stories_select_guest_active on public.stories for select to authenticated
  using (public.is_guest(wedding_id) and expires_at > now());

drop policy if exists stories_delete_own on public.stories;
create policy stories_delete_own on public.stories for delete to authenticated
  using (author_id = auth.uid() and public.is_guest(wedding_id));

drop policy if exists story_views_select on public.story_views;
create policy story_views_select_guest_active on public.story_views for select to authenticated
  using (exists (
    select 1 from public.stories s
    where s.id = story_id
      and s.expires_at > now()
      and public.is_guest(s.wedding_id)
      and (s.author_id = auth.uid() or viewer_id = auth.uid())
  ));

drop policy if exists story_views_insert on public.story_views;
create policy story_views_insert_guest_active on public.story_views for insert to authenticated
  with check (
    viewer_id = auth.uid()
    and exists (
      select 1 from public.stories s
      where s.id = story_id
        and s.author_id <> auth.uid()
        and s.expires_at > now()
        and public.is_guest(s.wedding_id)
    )
  );

drop policy if exists "stories read members" on storage.objects;
create policy "stories read guests" on storage.objects for select to authenticated
  using (bucket_id = 'guest-stories' and public.is_guest(public.path_wedding(name)));

drop policy if exists "stories delete own" on storage.objects;
create policy "stories delete own" on storage.objects for delete to authenticated
  using (
    bucket_id = 'guest-stories'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_guest(public.path_wedding(name))
  );

create or replace function public.purge_expired_stories()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.stories where expires_at <= now();
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.purge_expired_stories() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
