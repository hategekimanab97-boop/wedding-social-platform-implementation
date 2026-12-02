begin;

-- A conversation is shared for navigation, but its messages are not. Enforce
-- the selected audience for every message, including existing history.
create or replace function public.can_read_message(w uuid, c uuid, recipient text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations conv
    where conv.id = c and conv.wedding_id = w and public.is_member(w)
      and (conv.guest_id = auth.uid()
        or (public.member_role(w) in ('BRIDE', 'GROOM')
          and recipient in ('BOTH', public.member_role(w))))
  )
$$;

create or replace function public.can_access_conversation(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversations conv
    where conv.id = c and public.is_member(conv.wedding_id) and (conv.guest_id = auth.uid() or (
      public.member_role(conv.wedding_id) in ('BRIDE', 'GROOM') and exists (
        select 1 from public.messages m where m.conversation_id = c
          and m.wedding_id = conv.wedding_id and m.recipient in ('BOTH', public.member_role(conv.wedding_id))
      )
    ))
  )
$$;
revoke all on function public.can_access_conversation(uuid) from public, anon;
grant execute on function public.can_access_conversation(uuid) to authenticated;

drop policy conv_select on public.conversations;
create policy conv_select on public.conversations for select to authenticated
  using (public.can_access_conversation(id));
drop policy conv_members_select on public.conversation_members;
create policy conv_members_select on public.conversation_members for select to authenticated
  using (public.can_access_conversation(conversation_id));

revoke all on function public.can_read_message(uuid, uuid, text) from public, anon;
grant execute on function public.can_read_message(uuid, uuid, text) to authenticated;

drop policy messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (public.can_read_message(wedding_id, conversation_id, recipient));

drop policy reads_select on public.message_reads;
create policy reads_select on public.message_reads for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id));

-- Guest ownership permits their own uploads; couple members can only access
-- attached media belonging to a message addressed to their role.
create or replace function public.can_read_message_media(p text, b text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.messages m
      where m.media_path = p and m.deleted_at is null
        and ((b = 'voice-notes' and m.kind = 'voice') or (b = 'private-message-media' and m.kind = 'image'))
        and public.can_read_message(m.wedding_id, m.conversation_id, m.recipient)
    )
$$;
revoke all on function public.can_read_message_media(text, text) from public, anon;
grant execute on function public.can_read_message_media(text, text) to authenticated;
drop policy "message media read" on storage.objects;
create policy "message media read" on storage.objects for select to authenticated
  using (bucket_id in ('private-message-media', 'voice-notes') and public.can_read_message_media(name, bucket_id));
drop function public.can_read_message_media(text);

-- Conversation rows are shared, so the legacy summary must never contain a
-- private message. Per-user summaries below are derived from visible rows.
update public.conversations set last_message_preview = null, last_message_at = null, couple_read_at = null;

create or replace function public.on_message_inserted()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set last_message_at = null, last_message_preview = null
  where id = new.conversation_id;

  insert into public.notifications (wedding_id, conversation_id, is_read, updated_at)
  values (new.wedding_id, new.conversation_id, false, now())
  on conflict (conversation_id) do update set is_read = false, updated_at = now();

  update public.wedding_guests set hidden_from_inbox = false, hidden_at = null, hidden_by = null
  where wedding_id = new.wedding_id and guest_id = new.sender_id and hidden_from_inbox;
  return new;
end;
$$;

-- Reading as the bride must not mark the groom's messages or notifications as read.
create or replace function public.mark_conversation_read(conv uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare w uuid; r text;
begin
  select wedding_id into w from public.conversations where id = conv;
  r := public.member_role(w);
  if w is null or r not in ('BRIDE', 'GROOM') or r is null or not public.can_access_conversation(conv) then raise exception 'Not allowed'; end if;
  insert into public.message_reads (message_id, user_id)
  select m.id, auth.uid() from public.messages m
  where m.conversation_id = conv and m.sender_id is distinct from auth.uid()
    and m.recipient in ('BOTH', r) and m.deleted_at is null
  on conflict do nothing;
end;
$$;

-- The old shared notification row reveals unrelated activity and read state.
-- The new read-only RPC returns only conversations with messages for this role.
drop policy notifications_select on public.notifications;

create or replace function public.log_audit(w uuid, act text, det jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (wedding_id, actor_id, action, details)
  select w, auth.uid(), act, det where public.is_couple(w)
    and (not (det ? 'message_id') or exists (
      select 1 from public.messages m where m.id::text = det ->> 'message_id'
        and m.wedding_id = w and public.can_read_message(m.wedding_id, m.conversation_id, m.recipient)
    ))
$$;

drop policy audit_select on public.audit_logs;
create policy audit_select on public.audit_logs for select to authenticated using (
  public.is_couple(wedding_id) and (
    (not (audit_logs.details ? 'message_id') and audit_logs.action <> 'gallery_published_from_message')
    or exists (select 1 from public.messages m where m.id::text = audit_logs.details ->> 'message_id')
  )
);

drop policy photos_insert on public.gallery_photos;
create policy photos_insert on public.gallery_photos for insert to authenticated
  with check (public.is_couple(wedding_id) and published_by = auth.uid()
    and (source_message_id is null or exists (select 1 from public.messages m where m.id = source_message_id and m.wedding_id = gallery_photos.wedding_id and m.kind = 'image' and m.deleted_at is null))
    and (album_id is null or exists (select 1 from public.gallery_albums a where a.id = album_id and a.wedding_id = gallery_photos.wedding_id)));

create or replace function public.guard_gallery_message_source()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.source_message_id is distinct from old.source_message_id
    and new.source_message_id is not null
    and not exists (select 1 from public.messages m where m.id = new.source_message_id and m.wedding_id = new.wedding_id) then
    raise exception 'Message is not available';
  end if;
  return new;
end;
$$;
create trigger gallery_message_source_guard before update of source_message_id on public.gallery_photos
for each row execute function public.guard_gallery_message_source();

create or replace function public.couple_message_summaries(w uuid)
returns table (conversation_id uuid, last_message_at timestamptz, preview text, unread boolean)
language sql stable security invoker set search_path = '' as $$
  with visible as (
    select m.*,
      row_number() over (partition by m.conversation_id order by m.created_at desc, m.id desc) as rn,
      bool_or(not exists (select 1 from public.message_reads r where r.message_id = m.id and r.user_id = auth.uid()))
        over (partition by m.conversation_id) as has_unread
    from public.messages m
    where m.wedding_id = w and m.deleted_at is null
      and public.member_role(w) in ('BRIDE', 'GROOM')
  )
  select v.conversation_id, v.created_at,
    case v.kind when 'text' then left(v.body, 120)
      when 'image' then coalesce('Photo: ' || left(v.body, 100), 'Sent a photo')
      else 'Sent a voice note' end,
    v.has_unread
  from visible v where v.rn = 1
$$;
revoke all on function public.couple_message_summaries(uuid) from public, anon;
grant execute on function public.couple_message_summaries(uuid) to authenticated;

-- Keep the existing unsend behavior, but never repopulate the shared preview.
create or replace function public.unsend_message(target_message_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare message_row public.messages%rowtype;
begin
  select * into message_row from public.messages where id = target_message_id for update;
  if not found then raise exception 'Message not found'; end if;
  if message_row.sender_id is distinct from auth.uid() or not public.is_guest(message_row.wedding_id) then
    raise exception 'Not allowed to unsend this message';
  end if;
  if message_row.deleted_at is not null then return jsonb_build_object('bucket', null, 'path', null); end if;
  update public.messages set body = null, media_path = null, duration_seconds = null, deleted_at = now()
  where id = message_row.id;
  update public.conversations set last_message_at = null, last_message_preview = null
  where id = message_row.conversation_id;
  update public.notifications set updated_at = now() where conversation_id = message_row.conversation_id;
  return jsonb_build_object('bucket', case when message_row.media_path is null then null
    when message_row.kind = 'voice' then 'voice-notes' else 'private-message-media' end,
    'path', message_row.media_path);
end;
$$;

-- Historical shared summaries may remain in WAL until it expires. Removing
-- the shared-summary tables from Realtime prevents that data being broadcast.
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations') then
    alter publication supabase_realtime drop table public.conversations;
  end if;
  if exists (select 1 from pg_catalog.pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime drop table public.notifications;
  end if;
end;
$$;

notify pgrst, 'reload schema';
commit;
