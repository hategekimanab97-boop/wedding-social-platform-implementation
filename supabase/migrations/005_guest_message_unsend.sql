alter table public.messages
  add column deleted_at timestamptz;

alter table public.messages
  drop constraint messages_shape;

alter table public.messages
  add constraint messages_shape check (
    (
      deleted_at is not null
      and body is null
      and media_path is null
      and duration_seconds is null
    )
    or (
      deleted_at is null
      and (
        (kind = 'text' and media_path is null and body is not null and char_length(trim(body)) > 0)
        or (kind = 'image' and media_path is not null)
        or (
          kind = 'voice'
          and media_path is not null
          and body is null
          and duration_seconds is not null
          and duration_seconds > 0
          and duration_seconds <= 300
        )
      )
    )
  );

create or replace function public.unsend_message(target_message_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  message_row public.messages%rowtype;
  newest_at timestamptz;
  newest_preview text;
begin
  select * into message_row
  from public.messages
  where id = target_message_id
  for update;

  if not found then
    raise exception 'Message not found';
  end if;
  if message_row.sender_id is distinct from auth.uid()
    or not public.is_guest(message_row.wedding_id) then
    raise exception 'Not allowed to unsend this message';
  end if;
  if message_row.deleted_at is not null then
    return jsonb_build_object('bucket', null, 'path', null);
  end if;

  update public.messages
  set body = null,
      media_path = null,
      duration_seconds = null,
      deleted_at = now()
  where id = message_row.id;

  select
    m.created_at,
    case m.kind
      when 'text' then left(m.body, 120)
      when 'image' then coalesce('Photo: ' || left(m.body, 100), 'Sent a photo')
      else 'Sent a voice note'
    end
  into newest_at, newest_preview
  from public.messages m
  where m.conversation_id = message_row.conversation_id
    and m.deleted_at is null
  order by m.created_at desc
  limit 1;

  update public.conversations
  set last_message_at = newest_at,
      last_message_preview = newest_preview
  where id = message_row.conversation_id;

  if newest_at is null then
    update public.notifications
    set is_read = true, updated_at = now()
    where conversation_id = message_row.conversation_id;
  end if;

  return jsonb_build_object(
    'bucket', case
      when message_row.media_path is null then null
      when message_row.kind = 'voice' then 'voice-notes'
      else 'private-message-media'
    end,
    'path', message_row.media_path
  );
end;
$$;

revoke all on function public.unsend_message(uuid) from public;
grant execute on function public.unsend_message(uuid) to authenticated;

create policy "message media delete own" on storage.objects for delete to authenticated
  using (
    bucket_id in ('private-message-media', 'voice-notes')
    and (storage.foldername(name))[2] = auth.uid()::text
    and public.is_guest(public.path_wedding(name))
  );
