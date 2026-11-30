-- D&J Wedding Social Platform: core schema, RLS, storage, realtime
begin;

create extension if not exists pgcrypto;

-- =========================================================
-- Tables
-- =========================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 80),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.weddings (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Deborah & Justin',
  wedding_date timestamptz,
  venue text,
  location text,
  description text,
  timezone text not null default 'UTC',
  submissions_closed boolean not null default false,
  submissions_close_at timestamptz,
  closed_at timestamptz,
  closed_by uuid references auth.users(id) on delete set null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index weddings_single_default on public.weddings (is_default) where is_default;

create table public.wedding_members (
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('GUEST', 'BRIDE', 'GROOM')),
  joined_at timestamptz not null default now(),
  primary key (wedding_id, user_id)
);
create unique index wedding_members_one_bride_one_groom
  on public.wedding_members (wedding_id, role) where role in ('BRIDE', 'GROOM');
create index wedding_members_user_idx on public.wedding_members (user_id);

create table public.couple_invitations (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  role text not null check (role in ('BRIDE', 'GROOM')),
  email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null default now() + interval '14 days',
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.wedding_guests (
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  guest_id uuid not null references auth.users(id) on delete cascade,
  hidden_from_inbox boolean not null default false,
  hidden_at timestamptz,
  hidden_by uuid references auth.users(id) on delete set null,
  primary key (wedding_id, guest_id)
);

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  image_path text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index stories_wedding_expires_idx on public.stories (wedding_id, expires_at desc);

create table public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  guest_id uuid not null references auth.users(id) on delete cascade,
  last_message_at timestamptz,
  last_message_preview text,
  couple_read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (wedding_id, guest_id)
);
create index conversations_wedding_last_idx on public.conversations (wedding_id, last_message_at desc);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (conversation_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient text not null check (recipient in ('BRIDE', 'GROOM', 'BOTH')),
  kind text not null check (kind in ('text', 'image', 'voice')),
  body text check (body is null or char_length(body) <= 2000),
  media_path text,
  duration_seconds numeric(6, 1),
  client_id uuid,
  created_at timestamptz not null default now(),
  constraint messages_shape check (
    (kind = 'text' and media_path is null and body is not null and char_length(trim(body)) > 0)
    or (kind = 'image' and media_path is not null)
    or (kind = 'voice' and media_path is not null and body is null
        and duration_seconds is not null and duration_seconds > 0 and duration_seconds <= 300)
  ),
  unique (sender_id, client_id)
);
create index messages_conversation_idx on public.messages (conversation_id, created_at);

create table public.message_reads (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  conversation_id uuid not null unique references public.conversations(id) on delete cascade,
  is_read boolean not null default false,
  updated_at timestamptz not null default now()
);
create index notifications_unread_idx on public.notifications (wedding_id) where not is_read;

create table public.gallery_albums (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  description text check (description is null or char_length(description) <= 300),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  album_id uuid references public.gallery_albums(id) on delete set null,
  image_path text not null,
  caption text check (caption is null or char_length(caption) <= 300),
  source_message_id uuid references public.messages(id) on delete set null,
  published_by uuid references auth.users(id) on delete set null,
  published_at timestamptz not null default now()
);
create index gallery_photos_wedding_idx on public.gallery_photos (wedding_id, published_at desc);

create table public.gallery_likes (
  photo_id uuid not null references public.gallery_photos(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, user_id)
);

create table public.media_uploads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  bucket text not null,
  path text not null,
  mime_type text,
  size_bytes bigint,
  created_at timestamptz not null default now(),
  unique (bucket, path)
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  wedding_id uuid references public.weddings(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- =========================================================
-- Helper functions (security definer, pinned search_path)
-- =========================================================
create or replace function public.member_role(w uuid)
returns text language sql stable security definer set search_path = '' as $$
  select role from public.wedding_members where wedding_id = w and user_id = auth.uid()
$$;

create or replace function public.is_member(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.wedding_members where wedding_id = w and user_id = auth.uid())
$$;

create or replace function public.is_couple(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.wedding_members
    where wedding_id = w and user_id = auth.uid() and role in ('BRIDE', 'GROOM')
  )
$$;

create or replace function public.is_guest(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.wedding_members
    where wedding_id = w and user_id = auth.uid() and role = 'GUEST'
  )
$$;

-- Central wedding-submission policy
create or replace function public.submissions_open(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select not submissions_closed and (submissions_close_at is null or now() < submissions_close_at)
     from public.weddings where id = w),
    false)
$$;

create or replace function public.default_wedding_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.weddings where is_default limit 1
$$;

-- Storage helpers: path is "<wedding_id>/<user_id>/<file>"
create or replace function public.path_wedding(p text)
returns uuid language sql immutable as $$
  select case when split_part(p, '/', 1) ~ '^[0-9a-f-]{36}$' then split_part(p, '/', 1)::uuid end
$$;

create or replace function public.can_read_message_media(p text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_couple(public.path_wedding(p))
      or split_part(p, '/', 2) = auth.uid()::text
$$;

-- =========================================================
-- New user: profile + role assignment
-- Couple roles only through a valid, unused, matching invitation token.
-- =========================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  inv public.couple_invitations%rowtype;
  token text := new.raw_user_meta_data ->> 'invite_token';
  w uuid;
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)))
  on conflict (id) do nothing;

  if token is not null and token <> '' then
    select * into inv from public.couple_invitations
    where token_hash = encode(extensions.digest(token, 'sha256'), 'hex')
      and used_at is null and expires_at > now()
      and lower(email) = lower(new.email)
    for update;

    if found then
      insert into public.wedding_members (wedding_id, user_id, role) values (inv.wedding_id, new.id, inv.role);
      update public.couple_invitations set used_at = now(), used_by = new.id where id = inv.id;
      insert into public.audit_logs (wedding_id, actor_id, action, details)
      values (inv.wedding_id, new.id, 'couple_onboarded', jsonb_build_object('role', inv.role));
      return new;
    end if;
    raise exception 'Invalid or expired couple invitation';
  end if;

  w := public.default_wedding_id();
  if w is not null then
    insert into public.wedding_members (wedding_id, user_id, role) values (w, new.id, 'GUEST');
    insert into public.wedding_guests (wedding_id, guest_id) values (w, new.id);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =========================================================
-- Conversation RPC (guest only)
-- =========================================================
create or replace function public.get_or_create_conversation()
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  w uuid;
  cid uuid;
begin
  select wedding_id into w from public.wedding_members where user_id = auth.uid() and role = 'GUEST' limit 1;
  if w is null then raise exception 'Only guests can start conversations'; end if;

  select id into cid from public.conversations where wedding_id = w and guest_id = auth.uid();
  if cid is null then
    insert into public.conversations (wedding_id, guest_id) values (w, auth.uid())
    on conflict (wedding_id, guest_id) do update set wedding_id = excluded.wedding_id
    returning id into cid;
    insert into public.conversation_members (conversation_id, user_id)
    select cid, user_id from public.wedding_members
    where wedding_id = w and (user_id = auth.uid() or role in ('BRIDE', 'GROOM'))
    on conflict do nothing;
  end if;
  return cid;
end;
$$;

-- Mark a conversation read for the shared couple workspace
create or replace function public.mark_conversation_read(conv uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  w uuid;
begin
  select wedding_id into w from public.conversations where id = conv;
  if w is null or not public.is_couple(w) then raise exception 'Not allowed'; end if;

  update public.conversations set couple_read_at = now() where id = conv;
  update public.notifications set is_read = true, updated_at = now() where conversation_id = conv and not is_read;

  insert into public.message_reads (message_id, user_id)
  select m.id, auth.uid() from public.messages m
  join public.wedding_members wm on wm.wedding_id = w and wm.user_id = auth.uid()
  where m.conversation_id = conv
    and m.sender_id <> auth.uid()
    and (m.recipient = 'BOTH' or m.recipient = wm.role)
  on conflict do nothing;
end;
$$;

-- Publish an image from a private message into the official gallery
create or replace function public.log_audit(w uuid, act text, det jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (wedding_id, actor_id, action, details)
  select w, auth.uid(), act, det where public.is_couple(w)
$$;

-- New guest message => conversation summary + one notification per conversation
create or replace function public.on_message_inserted()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations
  set last_message_at = new.created_at,
      last_message_preview = case new.kind
        when 'text' then left(new.body, 120)
        when 'image' then coalesce('Photo: ' || left(new.body, 100), 'Sent a photo')
        else 'Sent a voice note' end
  where id = new.conversation_id;

  insert into public.notifications (wedding_id, conversation_id, is_read, updated_at)
  values (new.wedding_id, new.conversation_id, false, now())
  on conflict (conversation_id) do update set is_read = false, updated_at = now();

  update public.wedding_guests set hidden_from_inbox = false, hidden_at = null, hidden_by = null
  where wedding_id = new.wedding_id and guest_id = new.sender_id and hidden_from_inbox;
  return new;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function public.on_message_inserted();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger weddings_touch before update on public.weddings for each row execute function public.touch_updated_at();

-- Wedding closure stamps
create or replace function public.on_wedding_closure()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.submissions_closed and not old.submissions_closed then
    new.closed_at := now();
    new.closed_by := auth.uid();
  elsif not new.submissions_closed then
    new.closed_at := null;
    new.closed_by := null;
  end if;
  return new;
end;
$$;
create trigger weddings_closure before update on public.weddings for each row execute function public.on_wedding_closure();

-- =========================================================
-- RLS
-- =========================================================
alter table public.profiles enable row level security;
alter table public.weddings enable row level security;
alter table public.wedding_members enable row level security;
alter table public.couple_invitations enable row level security;
alter table public.wedding_guests enable row level security;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_reads enable row level security;
alter table public.notifications enable row level security;
alter table public.gallery_albums enable row level security;
alter table public.gallery_photos enable row level security;
alter table public.gallery_likes enable row level security;
alter table public.media_uploads enable row level security;
alter table public.audit_logs enable row level security;

revoke all on all tables in schema public from anon;
revoke all on public.couple_invitations from authenticated;

grant select, update on public.profiles to authenticated;
grant select on public.weddings to authenticated;
grant update (wedding_date, venue, location, description, timezone, submissions_closed, submissions_close_at, title)
  on public.weddings to authenticated;
grant select on public.wedding_members to authenticated;
grant select, update on public.wedding_guests to authenticated;
grant select, insert, delete on public.stories to authenticated;
grant select, insert on public.story_views to authenticated;
grant select on public.conversations to authenticated;
grant select on public.conversation_members to authenticated;
grant select, insert on public.messages to authenticated;
grant select on public.message_reads to authenticated;
grant select on public.notifications to authenticated;
grant select, insert, update, delete on public.gallery_albums to authenticated;
grant select, insert, update, delete on public.gallery_photos to authenticated;
grant select, insert, delete on public.gallery_likes to authenticated;
grant select, insert on public.media_uploads to authenticated;
grant select on public.audit_logs to authenticated;

-- profiles
create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- weddings
create policy weddings_select on public.weddings for select to authenticated using (public.is_member(id));
create policy weddings_update_couple on public.weddings for update to authenticated
  using (public.is_couple(id)) with check (public.is_couple(id));

-- members
create policy members_select on public.wedding_members for select to authenticated using (public.is_member(wedding_id));

-- wedding_guests (management inbox list)
create policy wg_select on public.wedding_guests for select to authenticated
  using (public.is_couple(wedding_id) or guest_id = auth.uid());
create policy wg_update on public.wedding_guests for update to authenticated
  using (public.is_couple(wedding_id)) with check (public.is_couple(wedding_id));

-- stories
create policy stories_select on public.stories for select to authenticated
  using (public.is_member(wedding_id) and (expires_at > now() or author_id = auth.uid()));
create policy stories_insert on public.stories for insert to authenticated
  with check (
    author_id = auth.uid() and public.is_guest(wedding_id) and public.submissions_open(wedding_id)
    and image_path like wedding_id::text || '/' || auth.uid()::text || '/%'
  );
create policy stories_delete_own on public.stories for delete to authenticated using (author_id = auth.uid());

-- story views
create policy story_views_select on public.story_views for select to authenticated
  using (viewer_id = auth.uid()
    or exists (select 1 from public.stories s where s.id = story_id and s.author_id = auth.uid()));
create policy story_views_insert on public.story_views for insert to authenticated
  with check (viewer_id = auth.uid()
    and exists (select 1 from public.stories s where s.id = story_id and s.author_id <> auth.uid() and s.expires_at > now()));

-- conversations
create policy conv_select on public.conversations for select to authenticated
  using (guest_id = auth.uid() or public.is_couple(wedding_id));
create policy conv_members_select on public.conversation_members for select to authenticated
  using (user_id = auth.uid()
    or exists (select 1 from public.conversations c where c.id = conversation_id and public.is_couple(c.wedding_id)));

-- messages
create policy messages_select on public.messages for select to authenticated
  using (
    exists (select 1 from public.conversations c where c.id = conversation_id
      and (c.guest_id = auth.uid() or public.is_couple(c.wedding_id)))
  );
create policy messages_insert_guest on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.submissions_open(wedding_id)
    and exists (select 1 from public.conversations c
      where c.id = conversation_id and c.guest_id = auth.uid() and c.wedding_id = messages.wedding_id)
    and (media_path is null or media_path like wedding_id::text || '/' || auth.uid()::text || '/%')
  );

-- message reads
create policy reads_select on public.message_reads for select to authenticated
  using (
    exists (select 1 from public.messages m join public.conversations c on c.id = m.conversation_id
      where m.id = message_id and (c.guest_id = auth.uid() or public.is_couple(c.wedding_id)))
  );

-- notifications
create policy notifications_select on public.notifications for select to authenticated using (public.is_couple(wedding_id));

-- gallery
create policy albums_select on public.gallery_albums for select to authenticated using (public.is_member(wedding_id));
create policy albums_insert on public.gallery_albums for insert to authenticated
  with check (public.is_couple(wedding_id) and created_by = auth.uid());
create policy albums_update on public.gallery_albums for update to authenticated
  using (public.is_couple(wedding_id)) with check (public.is_couple(wedding_id));
create policy albums_delete on public.gallery_albums for delete to authenticated using (public.is_couple(wedding_id));

create policy photos_select on public.gallery_photos for select to authenticated using (public.is_member(wedding_id));
create policy photos_insert on public.gallery_photos for insert to authenticated
  with check (public.is_couple(wedding_id) and published_by = auth.uid()
    and (album_id is null or exists (select 1 from public.gallery_albums a where a.id = album_id and a.wedding_id = gallery_photos.wedding_id)));
create policy photos_update on public.gallery_photos for update to authenticated
  using (public.is_couple(wedding_id)) with check (public.is_couple(wedding_id));
create policy photos_delete on public.gallery_photos for delete to authenticated using (public.is_couple(wedding_id));

create policy likes_select on public.gallery_likes for select to authenticated
  using (exists (select 1 from public.gallery_photos p where p.id = photo_id and public.is_member(p.wedding_id)));
create policy likes_insert on public.gallery_likes for insert to authenticated
  with check (user_id = auth.uid()
    and exists (select 1 from public.gallery_photos p where p.id = photo_id and public.is_member(p.wedding_id)));
create policy likes_delete on public.gallery_likes for delete to authenticated using (user_id = auth.uid());

-- media uploads
create policy uploads_select on public.media_uploads for select to authenticated using (owner_id = auth.uid());
create policy uploads_insert on public.media_uploads for insert to authenticated with check (owner_id = auth.uid());

-- audit
create policy audit_select on public.audit_logs for select to authenticated using (public.is_couple(wedding_id));

-- =========================================================
-- Storage buckets (all private) and policies
-- =========================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('profile-images', 'profile-images', false, 5242880, array['image/jpeg','image/png','image/webp','image/gif']),
  ('guest-stories', 'guest-stories', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif']),
  ('private-message-media', 'private-message-media', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif']),
  ('voice-notes', 'voice-notes', false, 10485760, array['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','audio/aac']),
  ('wedding-gallery', 'wedding-gallery', false, 15728640, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do nothing;

-- profile-images: "<user_id>/<file>"
create policy "profile images read" on storage.objects for select to authenticated
  using (bucket_id = 'profile-images');
create policy "profile images write own" on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "profile images delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- guest-stories: "<wedding_id>/<user_id>/<file>"
create policy "stories read members" on storage.objects for select to authenticated
  using (bucket_id = 'guest-stories' and public.is_member(public.path_wedding(name)));
create policy "stories upload guest open" on storage.objects for insert to authenticated
  with check (bucket_id = 'guest-stories'
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_guest(public.path_wedding(name))
    and public.submissions_open(public.path_wedding(name)));
create policy "stories delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'guest-stories' and (storage.foldername(name))[2] = auth.uid()::text);

-- private-message-media + voice-notes
create policy "message media read" on storage.objects for select to authenticated
  using (bucket_id in ('private-message-media', 'voice-notes') and public.can_read_message_media(name));
create policy "message media upload guest open" on storage.objects for insert to authenticated
  with check (bucket_id in ('private-message-media', 'voice-notes')
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_guest(public.path_wedding(name))
    and public.submissions_open(public.path_wedding(name)));

-- wedding-gallery: "<wedding_id>/<file>"
create policy "gallery read members" on storage.objects for select to authenticated
  using (bucket_id = 'wedding-gallery' and public.is_member(public.path_wedding(name)));
create policy "gallery write couple" on storage.objects for insert to authenticated
  with check (bucket_id = 'wedding-gallery' and public.is_couple(public.path_wedding(name)));
create policy "gallery delete couple" on storage.objects for delete to authenticated
  using (bucket_id = 'wedding-gallery' and public.is_couple(public.path_wedding(name)));

-- =========================================================
-- Realtime
-- =========================================================
alter publication supabase_realtime add table
  public.messages, public.message_reads, public.notifications, public.conversations,
  public.stories, public.gallery_photos, public.gallery_likes, public.weddings, public.wedding_guests;

-- =========================================================
-- Seed the wedding workspace
-- =========================================================
insert into public.weddings (title, venue, location, description, timezone, is_default)
values ('Deborah & Justin', 'To be announced', 'To be announced',
        'Share your favourite moments with the couple.', 'UTC', true);

commit;
