-- ============================================================================
-- LIVE COMMUNITY — INITIAL POSTGRESQL SCHEMA, INDEXES, TRIGGERS & RLS
-- Lawful live streaming, community discussions, realtime chat, trials & plans.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. GENERIC UPDATED_AT TRIGGER FUNCTION
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. TABLES
-- ----------------------------------------------------------------------------

-- 2.1 profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  username text not null unique,
  display_name text not null,
  avatar_url text,
  bio text not null default '',
  role text not null default 'member'
    check (role in ('member', 'creator', 'moderator', 'admin')),
  is_verified boolean not null default false,
  is_suspended boolean not null default false,
  is_online boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$')
);

-- 2.2 live_rooms
create table if not exists public.live_rooms (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 4 and 120),
  description text not null default '',
  category text not null,
  host_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'live'
    check (status in ('live', 'scheduled', 'ended')),
  max_participants integer not null default 100
    check (max_participants between 2 and 500),
  is_subscriber_only boolean not null default false,
  livekit_room_name text not null unique,
  thumbnail_url text,
  scheduled_for timestamptz,
  started_at timestamptz default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.3 room_participants
create table if not exists public.room_participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.live_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'listener'
    check (role in ('host', 'speaker', 'listener')),
  is_muted boolean not null default true,
  is_camera_on boolean not null default false,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint room_participants_unique_member unique (room_id, user_id)
);

-- 2.4 chat_messages
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  channel_type text not null check (channel_type in ('room', 'direct')),
  room_id uuid references public.live_rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chat_messages_channel_integrity check (
    (channel_type = 'room' and room_id is not null and recipient_id is null)
    or
    (channel_type = 'direct' and recipient_id is not null and room_id is null and recipient_id <> sender_id)
  )
);

-- 2.5 subscriptions
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id text not null check (plan_id in ('weekly', 'monthly', 'premium')),
  plan_name text not null,
  amount_inr integer not null check (amount_inr > 0),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'expired', 'cancelled', 'failed')),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_signature text,
  starts_at timestamptz,
  expires_at timestamptz,
  auto_renew boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2.6 user_trials (one immutable 30-minute introductory trial per user)
create table if not exists public.user_trials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_trials_valid_window check (expires_at > started_at)
);

-- 2.7 reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('room', 'user', 'message')),
  target_id uuid not null,
  target_label text not null,
  reason text not null check (char_length(trim(reason)) between 3 and 200),
  details text not null default '',
  status text not null default 'open'
    check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. INDEXES
-- ----------------------------------------------------------------------------
create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_online on public.profiles(is_online) where is_online = true;

create index if not exists idx_live_rooms_status_created on public.live_rooms(status, created_at desc);
create index if not exists idx_live_rooms_category on public.live_rooms(category);
create index if not exists idx_live_rooms_host_id on public.live_rooms(host_id);

create index if not exists idx_room_participants_room_active
  on public.room_participants(room_id, joined_at asc)
  where left_at is null;
create index if not exists idx_room_participants_user_id on public.room_participants(user_id);

create index if not exists idx_chat_messages_room_created
  on public.chat_messages(room_id, created_at desc)
  where channel_type = 'room';
create index if not exists idx_chat_messages_direct_pair
  on public.chat_messages(sender_id, recipient_id, created_at desc)
  where channel_type = 'direct';
create index if not exists idx_chat_messages_recipient_created
  on public.chat_messages(recipient_id, created_at desc)
  where channel_type = 'direct';

create index if not exists idx_subscriptions_user_status_expiry
  on public.subscriptions(user_id, status, expires_at desc);

create index if not exists idx_user_trials_user_expiry
  on public.user_trials(user_id, expires_at);

create index if not exists idx_reports_status_created
  on public.reports(status, created_at desc);
create index if not exists idx_reports_reporter_id
  on public.reports(reporter_id);

-- ----------------------------------------------------------------------------
-- 4. UPDATED_AT TRIGGERS
-- ----------------------------------------------------------------------------
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_live_rooms_updated_at on public.live_rooms;
create trigger trg_live_rooms_updated_at
  before update on public.live_rooms
  for each row execute function public.set_updated_at();

drop trigger if exists trg_room_participants_updated_at on public.room_participants;
create trigger trg_room_participants_updated_at
  before update on public.room_participants
  for each row execute function public.set_updated_at();

drop trigger if exists trg_chat_messages_updated_at on public.chat_messages;
create trigger trg_chat_messages_updated_at
  before update on public.chat_messages
  for each row execute function public.set_updated_at();

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_trials_updated_at on public.user_trials;
create trigger trg_user_trials_updated_at
  before update on public.user_trials
  for each row execute function public.set_updated_at();

drop trigger if exists trg_reports_updated_at on public.reports;
create trigger trg_reports_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. SECURITY DEFINER HELPER FUNCTIONS (AVOIDS RLS RECURSION)
-- ----------------------------------------------------------------------------
create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = uid and p.role = 'admin' and p.is_suspended = false
  );
$$;

create or replace function public.is_moderator_or_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = uid and p.role in ('moderator', 'admin') and p.is_suspended = false
  );
$$;

create or replace function public.is_not_suspended(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = uid and p.is_suspended = false
  );
$$;

create or replace function public.has_active_access(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
    exists (
      select 1 from public.subscriptions s
      where s.user_id = uid
        and s.status = 'active'
        and s.expires_at > now()
    )
    or exists (
      select 1 from public.user_trials t
      where t.user_id = uid
        and t.expires_at > now()
    )
  );
$$;

-- Immutable trial bootstrapper: creates at most one 30-min trial row per user
create or replace function public.start_or_get_user_trial()
returns public.user_trials
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_trial public.user_trials;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  insert into public.user_trials (user_id, started_at, expires_at)
  values (v_uid, now(), now() + interval '30 minutes')
  on conflict (user_id) do nothing;

  select * into v_trial
  from public.user_trials
  where user_id = v_uid;

  return v_trial;
end;
$$;

revoke all on function public.start_or_get_user_trial() from public;
grant execute on function public.start_or_get_user_trial() to authenticated;

-- ----------------------------------------------------------------------------
-- 6. AUTH SIGNUP PROFILE SYNC & PRIVILEGE PROTECTION TRIGGERS
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw_username text;
  v_clean_username text;
  v_display_name text;
begin
  v_raw_username := lower(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1)));
  v_clean_username := regexp_replace(v_raw_username, '[^a-z0-9_]', '_', 'g');
  if char_length(v_clean_username) < 3 then
    v_clean_username := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  v_clean_username := left(v_clean_username, 20);

  if exists (select 1 from public.profiles where username = v_clean_username) then
    v_clean_username := left(v_clean_username, 14) || '_' || substr(replace(new.id::text, '-', ''), 1, 5);
  end if;

  v_display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    v_clean_username
  );

  insert into public.profiles (
    id, email, username, display_name, is_verified, role, is_suspended
  )
  values (
    new.id,
    coalesce(new.email, ''),
    v_clean_username,
    v_display_name,
    (new.email_confirmed_at is not null),
    'member',
    false
  )
  on conflict (id) do update
    set email = excluded.email,
        is_verified = (new.email_confirmed_at is not null);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_verified()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is distinct from old.email_confirmed_at then
    update public.profiles
    set is_verified = (new.email_confirmed_at is not null),
        email = coalesce(new.email, email)
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_verified on auth.users;
create trigger on_auth_user_verified
  after update of email_confirmed_at, email on auth.users
  for each row execute function public.handle_user_email_verified();

-- Guard against users modifying restricted profile columns (role, is_suspended, is_verified)
create or replace function public.protect_profile_privileged_fields()
returns trigger
language plpgsql
as $$
begin
  if current_user not in ('postgres', 'service_role', 'supabase_admin')
     and not public.is_admin(auth.uid()) then
    new.role := old.role;
    new.is_suspended := old.is_suspended;
    new.is_verified := old.is_verified;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_fields on public.profiles;
create trigger trg_protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_privileged_fields();

-- Guard against participants escalating their own room role (listener -> speaker/host)
create or replace function public.protect_room_participant_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_host_id uuid;
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin')
     or public.is_moderator_or_admin(auth.uid()) then
    return new;
  end if;

  select host_id into v_host_id
  from public.live_rooms
  where id = new.room_id;

  if auth.uid() is distinct from v_host_id then
    new.role := old.role;
    new.room_id := old.room_id;
    new.user_id := old.user_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_room_participant_role on public.room_participants;
create trigger trg_protect_room_participant_role
  before update on public.room_participants
  for each row execute function public.protect_room_participant_role();

-- Simple chat flood rate limiter (max 15 messages per 10 seconds per sender)
create or replace function public.enforce_chat_rate_limit()
returns trigger
language plpgsql
as $$
declare
  v_recent_count integer;
begin
  select count(*) into v_recent_count
  from public.chat_messages
  where sender_id = new.sender_id
    and created_at > (now() - interval '10 seconds');

  if v_recent_count >= 15 then
    raise exception 'Rate limit exceeded. Please wait a few seconds before sending more messages.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_chat_rate_limit on public.chat_messages;
create trigger trg_chat_rate_limit
  before insert on public.chat_messages
  for each row execute function public.enforce_chat_rate_limit();

-- ----------------------------------------------------------------------------
-- 7. ENABLE ROW LEVEL SECURITY & DEFINE POLICIES
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.live_rooms enable row level security;
alter table public.room_participants enable row level security;
alter table public.chat_messages enable row level security;
alter table public.subscriptions enable row level security;
alter table public.user_trials enable row level security;
alter table public.reports enable row level security;

-- 7.1 profiles policies
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id and is_suspended = false)
  with check (auth.uid() = id);

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 7.2 live_rooms policies
drop policy if exists "live_rooms_select_authenticated" on public.live_rooms;
create policy "live_rooms_select_authenticated"
  on public.live_rooms for select
  to authenticated
  using (
    status in ('live', 'scheduled')
    or host_id = auth.uid()
    or public.is_moderator_or_admin()
  );

drop policy if exists "live_rooms_insert_host" on public.live_rooms;
create policy "live_rooms_insert_host"
  on public.live_rooms for insert
  to authenticated
  with check (
    host_id = auth.uid()
    and public.is_not_suspended()
  );

drop policy if exists "live_rooms_update_host_or_admin" on public.live_rooms;
create policy "live_rooms_update_host_or_admin"
  on public.live_rooms for update
  to authenticated
  using (
    (host_id = auth.uid() and public.is_not_suspended())
    or public.is_moderator_or_admin()
  )
  with check (
    host_id = auth.uid()
    or public.is_moderator_or_admin()
  );

drop policy if exists "live_rooms_delete_admin" on public.live_rooms;
create policy "live_rooms_delete_admin"
  on public.live_rooms for delete
  to authenticated
  using (public.is_admin());

-- 7.3 room_participants policies
drop policy if exists "room_participants_select_authenticated" on public.room_participants;
create policy "room_participants_select_authenticated"
  on public.room_participants for select
  to authenticated
  using (true);

drop policy if exists "room_participants_insert_self" on public.room_participants;
create policy "room_participants_insert_self"
  on public.room_participants for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.is_not_suspended()
    and exists (
      select 1 from public.live_rooms r
      where r.id = room_participants.room_id
        and r.status <> 'ended'
        and (
          (r.host_id = auth.uid() and room_participants.role = 'host')
          or (room_participants.role = 'listener')
        )
        and (
          r.is_subscriber_only = false
          or r.host_id = auth.uid()
          or public.has_active_access(auth.uid())
          or public.is_moderator_or_admin()
        )
    )
  );

drop policy if exists "room_participants_update_self_or_host" on public.room_participants;
create policy "room_participants_update_self_or_host"
  on public.room_participants for update
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.live_rooms r
      where r.id = room_id and r.host_id = auth.uid()
    )
    or public.is_moderator_or_admin()
  );

drop policy if exists "room_participants_delete_self_or_admin" on public.room_participants;
create policy "room_participants_delete_self_or_admin"
  on public.room_participants for delete
  to authenticated
  using (
    user_id = auth.uid()
    or public.is_moderator_or_admin()
  );

-- 7.4 chat_messages policies
drop policy if exists "chat_messages_select_room_or_direct" on public.chat_messages;
create policy "chat_messages_select_room_or_direct"
  on public.chat_messages for select
  to authenticated
  using (
    (
      channel_type = 'room'
      and exists (
        select 1 from public.live_rooms r
        where r.id = chat_messages.room_id
          and (
            r.is_subscriber_only = false
            or r.host_id = auth.uid()
            or public.has_active_access(auth.uid())
            or public.is_moderator_or_admin()
          )
      )
    )
    or (
      channel_type = 'direct'
      and (sender_id = auth.uid() or recipient_id = auth.uid())
    )
    or public.is_moderator_or_admin()
  );

drop policy if exists "chat_messages_insert_sender" on public.chat_messages;
create policy "chat_messages_insert_sender"
  on public.chat_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_not_suspended()
    and (
      channel_type = 'direct'
      or (
        channel_type = 'room'
        and exists (
          select 1 from public.live_rooms r
          where r.id = chat_messages.room_id
            and r.status <> 'ended'
            and (
              r.is_subscriber_only = false
              or r.host_id = auth.uid()
              or public.has_active_access(auth.uid())
              or public.is_moderator_or_admin()
            )
        )
      )
    )
  );

drop policy if exists "chat_messages_delete_mod" on public.chat_messages;
create policy "chat_messages_delete_mod"
  on public.chat_messages for delete
  to authenticated
  using (sender_id = auth.uid() or public.is_moderator_or_admin());

-- 7.5 subscriptions policies (READ-ONLY for users; mutations via Edge Functions / service_role only)
drop policy if exists "subscriptions_select_own_or_admin" on public.subscriptions;
create policy "subscriptions_select_own_or_admin"
  on public.subscriptions for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- 7.6 user_trials policies (READ-ONLY for users; creation via start_or_get_user_trial RPC only)
drop policy if exists "user_trials_select_own_or_admin" on public.user_trials;
create policy "user_trials_select_own_or_admin"
  on public.user_trials for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- 7.7 reports policies
drop policy if exists "reports_select_own_or_mod" on public.reports;
create policy "reports_select_own_or_mod"
  on public.reports for select
  to authenticated
  using (reporter_id = auth.uid() or public.is_moderator_or_admin());

drop policy if exists "reports_insert_authenticated" on public.reports;
create policy "reports_insert_authenticated"
  on public.reports for insert
  to authenticated
  with check (
    reporter_id = auth.uid()
    and public.is_not_suspended()
  );

drop policy if exists "reports_update_mod_or_admin" on public.reports;
create policy "reports_update_mod_or_admin"
  on public.reports for update
  to authenticated
  using (public.is_moderator_or_admin())
  with check (public.is_moderator_or_admin());

-- ----------------------------------------------------------------------------
-- 8. REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_rooms'
  ) then
    alter publication supabase_realtime add table public.live_rooms;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_participants'
  ) then
    alter publication supabase_realtime add table public.room_participants;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages'
  ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 9. STORAGE BUCKET FOR PROFILE AVATARS
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'avatars');

drop policy if exists "avatars_user_upload" on storage.objects;
create policy "avatars_user_upload"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_user_update" on storage.objects;
create policy "avatars_user_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
