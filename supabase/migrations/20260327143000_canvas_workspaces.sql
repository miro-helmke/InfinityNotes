create or replace function public.ensure_default_workspace(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  existing_workspace_id uuid;
begin
  select w.id
  into existing_workspace_id
  from public.workspaces w
  where w.owner_id = p_user_id
    and w.is_default = true
  limit 1;

  if existing_workspace_id is not null then
    return existing_workspace_id;
  end if;

  insert into public.workspaces (owner_id, title, is_default)
  values (p_user_id, 'Research Canvas', true)
  returning id into existing_workspace_id;

  return existing_workspace_id;
end;
$$;

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (btrim(title) <> ''),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists workspaces_owner_default_unique
  on public.workspaces (owner_id)
  where is_default = true;

create index if not exists workspaces_owner_idx on public.workspaces (owner_id, updated_at desc);

create table if not exists public.canvas_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('note', 'task', 'ai_result', 'folder', 'board')),
  title text not null default '',
  content text not null default '',
  position_x double precision not null default 0,
  position_y double precision not null default 0,
  width double precision not null default 280,
  height double precision not null default 220,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(meta) = 'object')
);

create index if not exists canvas_items_workspace_idx
  on public.canvas_items (workspace_id, updated_at desc);
create index if not exists canvas_items_owner_idx
  on public.canvas_items (owner_id, updated_at desc);
create index if not exists canvas_items_type_idx
  on public.canvas_items (type);
create unique index if not exists canvas_items_workspace_note_unique
  on public.canvas_items (workspace_id, ((meta->>'note_id')))
  where type = 'note' and meta ? 'note_id';
create unique index if not exists canvas_items_workspace_task_unique
  on public.canvas_items (workspace_id, ((meta->>'task_id')))
  where type = 'task' and meta ? 'task_id';

create table if not exists public.prompts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  prompt_text text not null check (btrim(prompt_text) <> ''),
  target_item_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(target_item_ids) = 'array')
);

create index if not exists prompts_workspace_idx on public.prompts (workspace_id, created_at desc);
create index if not exists prompts_user_idx on public.prompts (user_id, created_at desc);

alter table public.workspaces enable row level security;
alter table public.canvas_items enable row level security;
alter table public.prompts enable row level security;

drop trigger if exists set_workspaces_updated_at on public.workspaces;
create trigger set_workspaces_updated_at
before update on public.workspaces
for each row execute function public.set_updated_at();

drop trigger if exists set_canvas_items_updated_at on public.canvas_items;
create trigger set_canvas_items_updated_at
before update on public.canvas_items
for each row execute function public.set_updated_at();

drop policy if exists "workspaces_select_own" on public.workspaces;
create policy "workspaces_select_own"
on public.workspaces
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "workspaces_insert_own" on public.workspaces;
create policy "workspaces_insert_own"
on public.workspaces
for insert
to authenticated
with check (auth.uid() = owner_id);

drop policy if exists "workspaces_update_own" on public.workspaces;
create policy "workspaces_update_own"
on public.workspaces
for update
to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

drop policy if exists "workspaces_delete_own" on public.workspaces;
create policy "workspaces_delete_own"
on public.workspaces
for delete
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "canvas_items_select_own" on public.canvas_items;
create policy "canvas_items_select_own"
on public.canvas_items
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "canvas_items_insert_own" on public.canvas_items;
create policy "canvas_items_insert_own"
on public.canvas_items
for insert
to authenticated
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.workspaces w
    where w.id = workspace_id
      and w.owner_id = auth.uid()
  )
);

drop policy if exists "canvas_items_update_own" on public.canvas_items;
create policy "canvas_items_update_own"
on public.canvas_items
for update
to authenticated
using (auth.uid() = owner_id)
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.workspaces w
    where w.id = workspace_id
      and w.owner_id = auth.uid()
  )
);

drop policy if exists "canvas_items_delete_own" on public.canvas_items;
create policy "canvas_items_delete_own"
on public.canvas_items
for delete
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "prompts_select_own" on public.prompts;
create policy "prompts_select_own"
on public.prompts
for select
to authenticated
using (auth.uid() = user_id);

drop policy if exists "prompts_insert_own" on public.prompts;
create policy "prompts_insert_own"
on public.prompts
for insert
to authenticated
with check (
  auth.uid() = user_id
  and exists (
    select 1
    from public.workspaces w
    where w.id = workspace_id
      and w.owner_id = auth.uid()
  )
);

insert into public.workspaces (owner_id, title, is_default)
select p.id, 'Research Canvas', true
from public.profiles p
where not exists (
  select 1
  from public.workspaces w
  where w.owner_id = p.id
    and w.is_default = true
);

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
  perform public.ensure_default_workspace(new.id);

  return new;
end;
$$;
