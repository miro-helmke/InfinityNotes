create table if not exists public.canvas_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  source_item_id uuid not null references public.canvas_items(id) on delete cascade,
  target_item_id uuid not null references public.canvas_items(id) on delete cascade,
  label text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source_item_id <> target_item_id)
);

create unique index if not exists canvas_connections_workspace_pair_unique
  on public.canvas_connections (workspace_id, source_item_id, target_item_id);

create index if not exists canvas_connections_workspace_idx
  on public.canvas_connections (workspace_id, updated_at desc);

create index if not exists canvas_connections_owner_idx
  on public.canvas_connections (owner_id, updated_at desc);

alter table public.canvas_connections enable row level security;

drop trigger if exists set_canvas_connections_updated_at on public.canvas_connections;
create trigger set_canvas_connections_updated_at
before update on public.canvas_connections
for each row execute function public.set_updated_at();

drop policy if exists "canvas_connections_select_own" on public.canvas_connections;
create policy "canvas_connections_select_own"
on public.canvas_connections
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "canvas_connections_insert_own" on public.canvas_connections;
create policy "canvas_connections_insert_own"
on public.canvas_connections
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

drop policy if exists "canvas_connections_update_own" on public.canvas_connections;
create policy "canvas_connections_update_own"
on public.canvas_connections
for update
to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

drop policy if exists "canvas_connections_delete_own" on public.canvas_connections;
create policy "canvas_connections_delete_own"
on public.canvas_connections
for delete
to authenticated
using (auth.uid() = owner_id);
