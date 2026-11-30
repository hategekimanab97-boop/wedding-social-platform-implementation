begin;

-- Profile relationships so PostgREST can embed names/avatars.
alter table public.stories add constraint stories_author_profile_fkey
  foreign key (author_id) references public.profiles(id) on delete cascade;
alter table public.story_views add constraint story_views_viewer_profile_fkey
  foreign key (viewer_id) references public.profiles(id) on delete cascade;
alter table public.wedding_members add constraint wedding_members_user_profile_fkey
  foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.wedding_guests add constraint wedding_guests_guest_profile_fkey
  foreign key (guest_id) references public.profiles(id) on delete cascade;
alter table public.conversations add constraint conversations_guest_profile_fkey
  foreign key (guest_id) references public.profiles(id) on delete cascade;
alter table public.message_reads add constraint message_reads_user_profile_fkey
  foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.messages add constraint messages_sender_profile_fkey
  foreign key (sender_id) references public.profiles(id) on delete cascade;

-- Validate a couple invitation without revealing anything else (token is 256-bit).
create or replace function public.peek_invitation(token text)
returns table (role text, email text, wedding_title text)
language sql stable security definer set search_path = '' as $$
  select i.role, i.email, w.title
  from public.couple_invitations i join public.weddings w on w.id = i.wedding_id
  where i.token_hash = encode(extensions.digest(token, 'sha256'), 'hex')
    and i.used_at is null and i.expires_at > now()
$$;
revoke all on function public.peek_invitation(text) from public;
grant execute on function public.peek_invitation(text) to anon, authenticated;

-- RPCs callable by signed-in users only
revoke all on function public.get_or_create_conversation() from public, anon;
grant execute on function public.get_or_create_conversation() to authenticated;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
revoke all on function public.log_audit(uuid, text, jsonb) from public, anon;
grant execute on function public.log_audit(uuid, text, jsonb) to authenticated;

-- Story clean-up for the scheduled job (expired rows stay hidden by RLS regardless)
create or replace function public.purge_expired_stories()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.stories where expires_at < now() - interval '1 day';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.purge_expired_stories() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
