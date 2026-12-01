begin;

-- Keep shared messages and conversations when an account is deleted, while
-- removing the former participant's identity references.
alter table public.conversations
  alter column guest_id drop not null;
alter table public.conversations
  drop constraint conversations_guest_id_fkey;
alter table public.conversations
  add constraint conversations_guest_id_fkey
  foreign key (guest_id) references auth.users(id) on delete set null;
alter table public.conversations
  drop constraint conversations_guest_profile_fkey;
alter table public.conversations
  add constraint conversations_guest_profile_fkey
  foreign key (guest_id) references public.profiles(id) on delete set null;

alter table public.messages
  alter column sender_id drop not null;
alter table public.messages
  drop constraint messages_sender_id_fkey;
alter table public.messages
  add constraint messages_sender_id_fkey
  foreign key (sender_id) references auth.users(id) on delete set null;
alter table public.messages
  drop constraint messages_sender_profile_fkey;
alter table public.messages
  add constraint messages_sender_profile_fkey
  foreign key (sender_id) references public.profiles(id) on delete set null;

create or replace function public.can_read_message_media(p text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_couple(public.path_wedding(p))
      or (
        public.is_guest(public.path_wedding(p))
        and split_part(p, '/', 2) = auth.uid()::text
      )
$$;

notify pgrst, 'reload schema';
commit;
