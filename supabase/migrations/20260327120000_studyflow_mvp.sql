create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.set_profile_defaults()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.avatar_seed is null or new.avatar_seed = '' then
    new.avatar_seed := substring(md5(new.id::text), 1, 12);
  end if;

  if new.display_name is null or btrim(new.display_name) = '' then
    new.display_name := coalesce(
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'StudyFlow User'
    );
  end if;

  if new.theme_mode is null or new.theme_mode = '' then
    new.theme_mode := 'system';
  end if;

  if new.accent_color is null or new.accent_color = '' then
    new.accent_color := '#4f8cff';
  end if;

  if new.active_theme is null or new.active_theme = '' then
    new.active_theme := 'default';
  end if;

  new.points_balance := 0;
  new.current_streak := 0;
  new.longest_streak := 0;

  return new;
end;
$$;

create or replace function public.protect_profile_system_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.id := old.id;
  new.email := old.email;
  new.avatar_seed := old.avatar_seed;
  new.points_balance := old.points_balance;
  new.current_streak := old.current_streak;
  new.longest_streak := old.longest_streak;
  new.created_at := old.created_at;

  return new;
end;
$$;

create or replace function public.seed_default_folders(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.folders (owner_id, title, color)
  values
    (p_user_id, 'Allgemein', '#64748b'),
    (p_user_id, 'Schule / Studium', '#2563eb'),
    (p_user_id, 'Privat', '#7c3aed')
  on conflict do nothing;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (
    id,
    email,
    username,
    display_name,
    avatar_seed,
    points_balance,
    current_streak,
    longest_streak,
    active_theme,
    theme_mode,
    accent_color
  )
  values (
    new.id,
    new.email,
    null,
    null,
    null,
    0,
    0,
    0,
    'default',
    'system',
    '#4f8cff'
  )
  on conflict (id) do nothing;

  perform public.seed_default_folders(new.id);

  return new;
end;
$$;

create or replace function public.rehome_folder_contents()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  fallback_folder_id uuid;
begin
  select f.id
  into fallback_folder_id
  from public.folders f
  where f.owner_id = old.owner_id
    and f.id <> old.id
  order by case f.title
    when 'Allgemein' then 0
    when 'Schule / Studium' then 1
    when 'Privat' then 2
    else 3
  end,
  f.created_at asc
  limit 1;

  if fallback_folder_id is null then
    raise exception 'Cannot delete the last folder for owner %', old.owner_id;
  end if;

  update public.notes
  set folder_id = fallback_folder_id
  where folder_id = old.id;

  update public.tasks
  set folder_id = fallback_folder_id
  where folder_id = old.id;

  update public.folders
  set parent_id = null
  where parent_id = old.id;

  return old;
end;
$$;

create or replace function public.enforce_note_pin_limit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  pinned_count integer;
begin
  if coalesce(new.is_pinned, false) is false then
    return new;
  end if;

  select count(*)
  into pinned_count
  from public.notes n
  where n.owner_id = new.owner_id
    and n.folder_id = new.folder_id
    and n.is_pinned = true
    and (
      tg_op = 'INSERT'
      or n.id <> old.id
    );

  if pinned_count >= 3 then
    raise exception 'A folder can contain at most 3 pinned notes';
  end if;

  return new;
end;
$$;

create or replace function public.award_note_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_event_id uuid;
begin
  insert into public.point_events (user_id, source_type, source_id, points)
  values (new.owner_id, 'note_created', new.id, 2)
  on conflict do nothing
  returning id into inserted_event_id;

  if inserted_event_id is not null then
    update public.profiles
    set points_balance = points_balance + 2
    where id = new.owner_id;
  end if;

  return new;
end;
$$;

create or replace function public.apply_task_completion_rewards()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  task_event_id uuid;
  bonus_event_id uuid;
  completion_day date;
  last_completed_day date;
  current_streak integer;
  longest_streak integer;
  new_streak integer;
begin
  if new.status <> 'done' then
    return new;
  end if;

  completion_day := coalesce(new.completed_at, now())::date;

  insert into public.point_events (user_id, source_type, source_id, points)
  values (new.owner_id, 'task_completed', new.id, 10)
  on conflict do nothing
  returning id into task_event_id;

  if task_event_id is not null then
    update public.profiles
    set points_balance = points_balance + 10
    where id = new.owner_id;
  end if;

  insert into public.point_events (user_id, source_type, source_id, source_day, points, created_at)
  values (new.owner_id, 'daily_first_task_bonus', null, completion_day, 5, now())
  on conflict do nothing
  returning id into bonus_event_id;

  if bonus_event_id is not null then
    select p.current_streak, p.longest_streak
    into current_streak, longest_streak
    from public.profiles p
    where p.id = new.owner_id
    for update;

    select max(pe.source_day)
    into last_completed_day
    from public.point_events pe
    where pe.user_id = new.owner_id
      and pe.source_type = 'daily_first_task_bonus'
      and pe.source_day < completion_day;

    if last_completed_day = completion_day - 1 then
      new_streak := coalesce(current_streak, 0) + 1;
    else
      new_streak := 1;
    end if;

    update public.profiles
    set current_streak = new_streak,
        longest_streak = greatest(coalesce(longest_streak, 0), new_streak),
        points_balance = points_balance + 5
    where id = new.owner_id;
  end if;

  update public.tasks
  set points_awarded = true
  where id = new.id
    and points_awarded = false;

  return new;
end;
$$;

create or replace function public.sync_task_completion_timestamp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.id := coalesce(new.id, gen_random_uuid());
    new.points_awarded := false;
    if new.status = 'done' then
      new.completed_at := now();
    else
      new.completed_at := null;
    end if;
  else
    new.id := old.id;
    new.owner_id := old.owner_id;
    new.created_at := old.created_at;

    if old.status <> 'done' and new.status = 'done' then
      new.completed_at := now();
      new.points_awarded := false;
    elsif old.status = 'done' and new.status = 'done' then
      new.completed_at := old.completed_at;
      new.points_awarded := old.points_awarded;
    else
      new.completed_at := null;
      new.points_awarded := old.points_awarded;
    end if;
  end if;

  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  username text,
  display_name text not null default '',
  avatar_seed text not null default '',
  points_balance integer not null default 0 check (points_balance >= 0),
  current_streak integer not null default 0 check (current_streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  active_theme text not null default 'default' check (active_theme in ('default', 'ocean', 'sunset')),
  theme_mode text not null default 'system' check (theme_mode in ('system', 'light', 'dark')),
  accent_color text not null default '#4f8cff' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_unique
  on public.profiles (lower(username))
  where username is not null;

create index if not exists profiles_email_idx on public.profiles (email);
create index if not exists profiles_created_at_idx on public.profiles (created_at desc);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (btrim(title) <> ''),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  parent_id uuid null references public.folders(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists folders_owner_title_unique
  on public.folders (owner_id, lower(title));

create index if not exists folders_owner_idx on public.folders (owner_id);
create index if not exists folders_parent_idx on public.folders (parent_id);
create index if not exists folders_created_at_idx on public.folders (created_at desc);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  folder_id uuid not null references public.folders(id) on delete restrict,
  title text not null check (btrim(title) <> ''),
  content text not null default '',
  tags jsonb not null default '[]'::jsonb check (jsonb_typeof(tags) = 'array'),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notes_owner_idx on public.notes (owner_id);
create index if not exists notes_folder_idx on public.notes (folder_id);
create index if not exists notes_created_at_idx on public.notes (created_at desc);
create index if not exists notes_pinned_idx on public.notes (folder_id, is_pinned) where is_pinned = true;
create index if not exists notes_search_idx
  on public.notes
  using gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(content, '')));
create index if not exists notes_tags_idx on public.notes using gin (tags);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  folder_id uuid not null references public.folders(id) on delete restrict,
  title text not null check (btrim(title) <> ''),
  description text null,
  due_date timestamptz null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'done')),
  points_awarded boolean not null default false,
  completed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status <> 'done' and completed_at is null)
    or (status = 'done')
  )
);

create index if not exists tasks_owner_idx on public.tasks (owner_id);
create index if not exists tasks_folder_idx on public.tasks (folder_id);
create index if not exists tasks_status_idx on public.tasks (status);
create index if not exists tasks_due_date_idx on public.tasks (due_date);
create index if not exists tasks_created_at_idx on public.tasks (created_at desc);
create index if not exists tasks_completed_at_idx on public.tasks (completed_at desc) where completed_at is not null;

create table if not exists public.point_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source_type text not null,
  source_id uuid null,
  source_day date null,
  points integer not null check (points > 0),
  created_at timestamptz not null default now()
);

create unique index if not exists point_events_source_unique
  on public.point_events (user_id, source_type, source_id)
  where source_id is not null;

create unique index if not exists point_events_daily_bonus_unique
  on public.point_events (user_id, source_type, source_day)
  where source_type = 'daily_first_task_bonus'
    and source_day is not null;

create index if not exists point_events_user_created_idx
  on public.point_events (user_id, created_at desc);
create index if not exists point_events_source_type_idx
  on public.point_events (source_type);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

create unique index if not exists friendships_unique_pair
  on public.friendships (requester_id, addressee_id);
create index if not exists friendships_requester_idx on public.friendships (requester_id);
create index if not exists friendships_addressee_idx on public.friendships (addressee_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  is_read boolean not null default false,
  read_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(payload) = 'object')
);

create index if not exists notifications_user_idx on public.notifications (user_id, is_read, created_at desc);
create index if not exists notifications_kind_idx on public.notifications (kind);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  activity_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(payload) = 'object')
);

create index if not exists activities_user_idx on public.activities (user_id, created_at desc);
create index if not exists activities_type_idx on public.activities (activity_type);

create table if not exists public.shared_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  shared_with_id uuid not null references public.profiles(id) on delete cascade,
  item_type text not null,
  item_id uuid not null,
  permission text not null default 'view' check (permission in ('view', 'comment', 'edit')),
  created_at timestamptz not null default now()
);

create unique index if not exists shared_items_unique_share
  on public.shared_items (owner_id, shared_with_id, item_type, item_id);
create index if not exists shared_items_owner_idx on public.shared_items (owner_id);
create index if not exists shared_items_shared_with_idx on public.shared_items (shared_with_id);

alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.notes enable row level security;
alter table public.tasks enable row level security;
alter table public.point_events enable row level security;
alter table public.friendships enable row level security;
alter table public.notifications enable row level security;
alter table public.activities enable row level security;
alter table public.shared_items enable row level security;

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists protect_profile_system_fields on public.profiles;
create trigger protect_profile_system_fields
before update on public.profiles
for each row execute function public.protect_profile_system_fields();

drop trigger if exists set_folders_updated_at on public.folders;
create trigger set_folders_updated_at
before update on public.folders
for each row execute function public.set_updated_at();

drop trigger if exists set_notes_updated_at on public.notes;
create trigger set_notes_updated_at
before update on public.notes
for each row execute function public.set_updated_at();

drop trigger if exists set_tasks_updated_at on public.tasks;
create trigger set_tasks_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

drop trigger if exists set_friendships_updated_at on public.friendships;
create trigger set_friendships_updated_at
before update on public.friendships
for each row execute function public.set_updated_at();

drop trigger if exists set_notifications_updated_at on public.notifications;
create trigger set_notifications_updated_at
before update on public.notifications
for each row execute function public.set_updated_at();

drop trigger if exists folders_rehome_before_delete on public.folders;
create trigger folders_rehome_before_delete
before delete on public.folders
for each row execute function public.rehome_folder_contents();

drop trigger if exists notes_pin_limit on public.notes;
create trigger notes_pin_limit
before insert or update on public.notes
for each row execute function public.enforce_note_pin_limit();

drop trigger if exists notes_award_points on public.notes;
create trigger notes_award_points
after insert on public.notes
for each row execute function public.award_note_points();

drop trigger if exists tasks_apply_rewards on public.tasks;
create trigger tasks_apply_rewards
after insert or update on public.tasks
for each row
when (new.status = 'done' and new.points_awarded = false)
execute function public.apply_task_completion_rewards();

drop trigger if exists tasks_sync_completion_timestamp on public.tasks;
create trigger tasks_sync_completion_timestamp
before insert or update on public.tasks
for each row execute function public.sync_task_completion_timestamp();

drop trigger if exists profiles_set_defaults on public.profiles;
create trigger profiles_set_defaults
before insert on public.profiles
for each row execute function public.set_profile_defaults();

drop trigger if exists auth_user_created on auth.users;
create trigger auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles
for select
to authenticated
using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "folders_select_own" on public.folders;
create policy "folders_select_own"
on public.folders
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "folders_insert_own" on public.folders;
create policy "folders_insert_own"
on public.folders
for insert
to authenticated
with check (
  auth.uid() = owner_id
  and (parent_id is null or exists (
    select 1
    from public.folders parent_folder
    where parent_folder.id = parent_id
      and parent_folder.owner_id = auth.uid()
  ))
);

drop policy if exists "folders_update_own" on public.folders;
create policy "folders_update_own"
on public.folders
for update
to authenticated
using (auth.uid() = owner_id)
with check (
  auth.uid() = owner_id
  and (parent_id is null or exists (
    select 1
    from public.folders parent_folder
    where parent_folder.id = parent_id
      and parent_folder.owner_id = auth.uid()
  ))
);

drop policy if exists "folders_delete_own" on public.folders;
create policy "folders_delete_own"
on public.folders
for delete
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "notes_select_own" on public.notes;
create policy "notes_select_own"
on public.notes
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "notes_insert_own" on public.notes;
create policy "notes_insert_own"
on public.notes
for insert
to authenticated
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.folders folder
    where folder.id = folder_id
      and folder.owner_id = auth.uid()
  )
);

drop policy if exists "notes_update_own" on public.notes;
create policy "notes_update_own"
on public.notes
for update
to authenticated
using (auth.uid() = owner_id)
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.folders folder
    where folder.id = folder_id
      and folder.owner_id = auth.uid()
  )
);

drop policy if exists "notes_delete_own" on public.notes;
create policy "notes_delete_own"
on public.notes
for delete
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own"
on public.tasks
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "tasks_insert_own" on public.tasks;
create policy "tasks_insert_own"
on public.tasks
for insert
to authenticated
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.folders folder
    where folder.id = folder_id
      and folder.owner_id = auth.uid()
  )
);

drop policy if exists "tasks_update_own" on public.tasks;
create policy "tasks_update_own"
on public.tasks
for update
to authenticated
using (auth.uid() = owner_id)
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.folders folder
    where folder.id = folder_id
      and folder.owner_id = auth.uid()
  )
);

drop policy if exists "tasks_delete_own" on public.tasks;
create policy "tasks_delete_own"
on public.tasks
for delete
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "point_events_select_own" on public.point_events;
create policy "point_events_select_own"
on public.point_events
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "friendships_select_participants" on public.friendships;
create policy "friendships_select_participants"
on public.friendships
for select
to authenticated
using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_insert_requester" on public.friendships;
create policy "friendships_insert_requester"
on public.friendships
for insert
to authenticated
with check (auth.uid() = requester_id);

drop policy if exists "friendships_update_participants" on public.friendships;
create policy "friendships_update_participants"
on public.friendships
for update
to authenticated
using (auth.uid() = requester_id or auth.uid() = addressee_id)
with check (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_delete_participants" on public.friendships;
create policy "friendships_delete_participants"
on public.friendships
for delete
to authenticated
using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own"
on public.notifications
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "notifications_insert_own" on public.notifications;
create policy "notifications_insert_own"
on public.notifications
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own"
on public.notifications
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own"
on public.notifications
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "activities_select_own" on public.activities;
create policy "activities_select_own"
on public.activities
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "activities_insert_own" on public.activities;
create policy "activities_insert_own"
on public.activities
for insert
to authenticated
with check (auth.uid() = user_id);

drop policy if exists "activities_update_own" on public.activities;
create policy "activities_update_own"
on public.activities
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "activities_delete_own" on public.activities;
create policy "activities_delete_own"
on public.activities
for delete
to authenticated
using (auth.uid() = user_id);

drop policy if exists "shared_items_select_participants" on public.shared_items;
create policy "shared_items_select_participants"
on public.shared_items
for select
to authenticated
using (auth.uid() = owner_id or auth.uid() = shared_with_id);

drop policy if exists "shared_items_insert_owner" on public.shared_items;
create policy "shared_items_insert_owner"
on public.shared_items
for insert
to authenticated
with check (auth.uid() = owner_id);

drop policy if exists "shared_items_update_owner" on public.shared_items;
create policy "shared_items_update_owner"
on public.shared_items
for update
to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

drop policy if exists "shared_items_delete_owner" on public.shared_items;
create policy "shared_items_delete_owner"
on public.shared_items
for delete
to authenticated
using (auth.uid() = owner_id);
