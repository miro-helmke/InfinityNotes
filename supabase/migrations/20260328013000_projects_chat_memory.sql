create table if not exists public.migration_warnings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists migration_warnings_owner_idx
  on public.migration_warnings (owner_id, created_at desc);

alter table public.folders
  add column if not exists project_id uuid references public.workspaces(id) on delete cascade;

alter table public.notes
  add column if not exists project_id uuid references public.workspaces(id) on delete cascade;

alter table public.tasks
  add column if not exists project_id uuid references public.workspaces(id) on delete cascade;

drop index if exists folders_owner_title_unique;
create unique index if not exists folders_owner_project_title_unique
  on public.folders (owner_id, project_id, lower(title));

with owner_default_projects as (
  select distinct on (w.owner_id)
    w.owner_id,
    w.id as project_id
  from public.workspaces w
  order by w.owner_id, w.is_default desc, w.created_at asc
),
note_workspace_counts as (
  select
    n.id as note_id,
    n.owner_id,
    count(distinct ci.workspace_id) as workspace_count,
    (array_agg(distinct ci.workspace_id order by ci.workspace_id))[1] as workspace_id
  from public.notes n
  left join public.canvas_items ci
    on ci.type = 'note'
   and ci.meta->>'note_id' = n.id::text
  group by n.id, n.owner_id
),
task_workspace_counts as (
  select
    t.id as task_id,
    t.owner_id,
    count(distinct ci.workspace_id) as workspace_count,
    (array_agg(distinct ci.workspace_id order by ci.workspace_id))[1] as workspace_id
  from public.tasks t
  left join public.canvas_items ci
    on ci.type = 'task'
   and ci.meta->>'task_id' = t.id::text
  group by t.id, t.owner_id
)
update public.notes n
set project_id = case
  when nw.workspace_count = 1 then nw.workspace_id
  else odp.project_id
end
from note_workspace_counts nw
join owner_default_projects odp on odp.owner_id = nw.owner_id
where n.id = nw.note_id
  and n.project_id is null;

with note_workspace_counts as (
  select
    n.id as note_id,
    n.owner_id,
    count(distinct ci.workspace_id) as workspace_count
  from public.notes n
  left join public.canvas_items ci
    on ci.type = 'note'
   and ci.meta->>'note_id' = n.id::text
  group by n.id, n.owner_id
)
insert into public.migration_warnings (owner_id, entity_type, entity_id, message)
select
  nw.owner_id,
  'note',
  nw.note_id,
  'Note was linked to multiple projects during migration and was assigned to the default project.'
from note_workspace_counts nw
where nw.workspace_count > 1
on conflict do nothing;

with owner_default_projects as (
  select distinct on (w.owner_id)
    w.owner_id,
    w.id as project_id
  from public.workspaces w
  order by w.owner_id, w.is_default desc, w.created_at asc
),
task_workspace_counts as (
  select
    t.id as task_id,
    t.owner_id,
    count(distinct ci.workspace_id) as workspace_count,
    (array_agg(distinct ci.workspace_id order by ci.workspace_id))[1] as workspace_id
  from public.tasks t
  left join public.canvas_items ci
    on ci.type = 'task'
   and ci.meta->>'task_id' = t.id::text
  group by t.id, t.owner_id
)
update public.tasks t
set project_id = case
  when tw.workspace_count = 1 then tw.workspace_id
  else odp.project_id
end
from task_workspace_counts tw
join owner_default_projects odp on odp.owner_id = tw.owner_id
where t.id = tw.task_id
  and t.project_id is null;

with task_workspace_counts as (
  select
    t.id as task_id,
    t.owner_id,
    count(distinct ci.workspace_id) as workspace_count
  from public.tasks t
  left join public.canvas_items ci
    on ci.type = 'task'
   and ci.meta->>'task_id' = t.id::text
  group by t.id, t.owner_id
)
insert into public.migration_warnings (owner_id, entity_type, entity_id, message)
select
  tw.owner_id,
  'task',
  tw.task_id,
  'Task was linked to multiple projects during migration and was assigned to the default project.'
from task_workspace_counts tw
where tw.workspace_count > 1
on conflict do nothing;

with owner_default_projects as (
  select distinct on (w.owner_id)
    w.owner_id,
    w.id as project_id
  from public.workspaces w
  order by w.owner_id, w.is_default desc, w.created_at asc
),
folder_project_counts as (
  select
    f.id as folder_id,
    f.owner_id,
    count(distinct entity_project_id) filter (where entity_project_id is not null) as project_count,
    (array_agg(distinct entity_project_id order by entity_project_id)
      filter (where entity_project_id is not null))[1] as project_id
  from public.folders f
  left join (
    select folder_id, project_id as entity_project_id
    from public.notes
    union all
    select folder_id, project_id as entity_project_id
    from public.tasks
  ) linked on linked.folder_id = f.id
  group by f.id, f.owner_id
)
update public.folders f
set project_id = case
  when fp.project_count = 1 then fp.project_id
  else odp.project_id
end
from folder_project_counts fp
join owner_default_projects odp on odp.owner_id = fp.owner_id
where f.id = fp.folder_id
  and f.project_id is null;

insert into public.migration_warnings (owner_id, entity_type, entity_id, message)
select
  fp.owner_id,
  'folder',
  fp.folder_id,
  'Folder contained entities from multiple projects during migration and was assigned to the default project.'
from (
  select
    f.id as folder_id,
    f.owner_id,
    count(distinct entity_project_id) filter (where entity_project_id is not null) as project_count
  from public.folders f
  left join (
    select folder_id, project_id as entity_project_id
    from public.notes
    union all
    select folder_id, project_id as entity_project_id
    from public.tasks
  ) linked on linked.folder_id = f.id
  group by f.id, f.owner_id
) fp
where fp.project_count > 1
on conflict do nothing;

alter table public.folders
  alter column project_id set not null;

alter table public.notes
  alter column project_id set not null;

alter table public.tasks
  alter column project_id set not null;

create index if not exists folders_project_idx on public.folders (project_id, created_at desc);
create index if not exists notes_project_idx on public.notes (project_id, updated_at desc);
create index if not exists tasks_project_idx on public.tasks (project_id, updated_at desc);
create index if not exists tasks_search_idx
  on public.tasks
  using gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '')));

create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.workspaces(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (btrim(title) <> ''),
  summary text not null default '',
  last_active_at timestamptz not null default now(),
  archived_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists chat_threads_project_idx
  on public.chat_threads (project_id, last_active_at desc);

create index if not exists chat_threads_owner_idx
  on public.chat_threads (owner_id, last_active_at desc);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  project_id uuid not null references public.workspaces(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('assistant', 'system', 'tool', 'user')),
  content text not null default '',
  tool_calls jsonb not null default '[]'::jsonb,
  tool_results jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(tool_calls) = 'array'),
  check (jsonb_typeof(tool_results) = 'array')
);

create index if not exists chat_messages_thread_idx
  on public.chat_messages (thread_id, created_at asc);

create index if not exists chat_messages_project_idx
  on public.chat_messages (project_id, created_at desc);

create index if not exists chat_messages_search_idx
  on public.chat_messages
  using gin (to_tsvector('simple', coalesce(content, '')));

create table if not exists public.chat_context_pins (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  project_id uuid not null references public.workspaces(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  entity_type text not null,
  entity_id uuid not null,
  created_at timestamptz not null default now()
);

create unique index if not exists chat_context_pins_unique
  on public.chat_context_pins (thread_id, entity_type, entity_id);

create index if not exists chat_context_pins_project_idx
  on public.chat_context_pins (project_id, created_at desc);

create table if not exists public.project_overviews (
  project_id uuid primary key references public.workspaces(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  vision text not null default '',
  current_status text not null default '',
  next_milestones text[] not null default '{}',
  key_risks text[] not null default '{}',
  open_questions text[] not null default '{}',
  recent_decisions text[] not null default '{}',
  active_tasks text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists project_overviews_owner_idx
  on public.project_overviews (owner_id, updated_at desc);

create table if not exists public.project_memories (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.workspaces(id) on delete cascade,
  thread_id uuid null references public.chat_threads(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  scope text not null,
  kind text not null,
  content text not null,
  source_entity_type text null,
  source_entity_id uuid null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(metadata) = 'object')
);

create index if not exists project_memories_project_idx
  on public.project_memories (project_id, updated_at desc);

create index if not exists project_memories_thread_idx
  on public.project_memories (thread_id, updated_at desc);

create index if not exists project_memories_search_idx
  on public.project_memories
  using gin (to_tsvector('simple', coalesce(content, '')));

alter table public.migration_warnings enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_context_pins enable row level security;
alter table public.project_overviews enable row level security;
alter table public.project_memories enable row level security;

drop trigger if exists set_chat_threads_updated_at on public.chat_threads;
create trigger set_chat_threads_updated_at
before update on public.chat_threads
for each row execute function public.set_updated_at();

drop trigger if exists set_project_overviews_updated_at on public.project_overviews;
create trigger set_project_overviews_updated_at
before update on public.project_overviews
for each row execute function public.set_updated_at();

drop trigger if exists set_project_memories_updated_at on public.project_memories;
create trigger set_project_memories_updated_at
before update on public.project_memories
for each row execute function public.set_updated_at();

create or replace function public.ensure_workspace_project_state()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.project_overviews (project_id, owner_id)
  values (new.id, new.owner_id)
  on conflict (project_id) do nothing;

  insert into public.chat_threads (project_id, owner_id, title, summary)
  values (new.id, new.owner_id, 'General', '')
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists ensure_workspace_project_state on public.workspaces;
create trigger ensure_workspace_project_state
after insert on public.workspaces
for each row execute function public.ensure_workspace_project_state();

insert into public.project_overviews (project_id, owner_id)
select w.id, w.owner_id
from public.workspaces w
on conflict (project_id) do nothing;

insert into public.chat_threads (project_id, owner_id, title, summary)
select w.id, w.owner_id, 'General', ''
from public.workspaces w
where not exists (
  select 1
  from public.chat_threads t
  where t.project_id = w.id
);

create or replace function public.search_project_context(
  p_project_id uuid,
  p_query text,
  p_limit integer default 8
)
returns table (
  entity_type text,
  entity_id uuid,
  title text,
  snippet text,
  rank real
)
language sql
security definer
set search_path = public
as $$
  with ranked_notes as (
    select
      'note'::text as entity_type,
      n.id as entity_id,
      n.title,
      left(coalesce(n.content, ''), 280) as snippet,
      ts_rank(
        to_tsvector('simple', coalesce(n.title, '') || ' ' || coalesce(n.content, '')),
        plainto_tsquery('simple', p_query)
      ) as rank
    from public.notes n
    where n.project_id = p_project_id
      and to_tsvector('simple', coalesce(n.title, '') || ' ' || coalesce(n.content, ''))
        @@ plainto_tsquery('simple', p_query)
  ),
  ranked_tasks as (
    select
      'task'::text as entity_type,
      t.id as entity_id,
      t.title,
      left(coalesce(t.description, ''), 280) as snippet,
      ts_rank(
        to_tsvector('simple', coalesce(t.title, '') || ' ' || coalesce(t.description, '')),
        plainto_tsquery('simple', p_query)
      ) as rank
    from public.tasks t
    where t.project_id = p_project_id
      and to_tsvector('simple', coalesce(t.title, '') || ' ' || coalesce(t.description, ''))
        @@ plainto_tsquery('simple', p_query)
  ),
  ranked_memories as (
    select
      'memory'::text as entity_type,
      pm.id as entity_id,
      pm.kind as title,
      left(pm.content, 280) as snippet,
      ts_rank(
        to_tsvector('simple', coalesce(pm.content, '')),
        plainto_tsquery('simple', p_query)
      ) as rank
    from public.project_memories pm
    where pm.project_id = p_project_id
      and to_tsvector('simple', coalesce(pm.content, ''))
        @@ plainto_tsquery('simple', p_query)
  ),
  ranked_messages as (
    select
      'chat_message'::text as entity_type,
      cm.id as entity_id,
      ct.title,
      left(cm.content, 280) as snippet,
      ts_rank(
        to_tsvector('simple', coalesce(cm.content, '')),
        plainto_tsquery('simple', p_query)
      ) as rank
    from public.chat_messages cm
    join public.chat_threads ct on ct.id = cm.thread_id
    where cm.project_id = p_project_id
      and to_tsvector('simple', coalesce(cm.content, ''))
        @@ plainto_tsquery('simple', p_query)
  )
  select *
  from (
    select * from ranked_notes
    union all
    select * from ranked_tasks
    union all
    select * from ranked_memories
    union all
    select * from ranked_messages
  ) results
  order by rank desc, title asc
  limit greatest(coalesce(p_limit, 8), 1);
$$;

drop policy if exists "migration_warnings_select_own" on public.migration_warnings;
create policy "migration_warnings_select_own"
on public.migration_warnings
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "chat_threads_select_own" on public.chat_threads;
create policy "chat_threads_select_own"
on public.chat_threads
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "chat_threads_insert_own" on public.chat_threads;
create policy "chat_threads_insert_own"
on public.chat_threads
for insert
to authenticated
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.workspaces w
    where w.id = project_id
      and w.owner_id = auth.uid()
  )
);

drop policy if exists "chat_threads_update_own" on public.chat_threads;
create policy "chat_threads_update_own"
on public.chat_threads
for update
to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

drop policy if exists "chat_threads_delete_own" on public.chat_threads;
create policy "chat_threads_delete_own"
on public.chat_threads
for delete
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "chat_messages_select_own" on public.chat_messages;
create policy "chat_messages_select_own"
on public.chat_messages
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "chat_messages_insert_own" on public.chat_messages;
create policy "chat_messages_insert_own"
on public.chat_messages
for insert
to authenticated
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.chat_threads t
    where t.id = thread_id
      and t.owner_id = auth.uid()
      and t.project_id = project_id
  )
);

drop policy if exists "chat_messages_update_own" on public.chat_messages;
create policy "chat_messages_update_own"
on public.chat_messages
for update
to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

drop policy if exists "chat_context_pins_select_own" on public.chat_context_pins;
create policy "chat_context_pins_select_own"
on public.chat_context_pins
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "chat_context_pins_insert_own" on public.chat_context_pins;
create policy "chat_context_pins_insert_own"
on public.chat_context_pins
for insert
to authenticated
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.chat_threads t
    where t.id = thread_id
      and t.owner_id = auth.uid()
      and t.project_id = project_id
  )
);

drop policy if exists "chat_context_pins_delete_own" on public.chat_context_pins;
create policy "chat_context_pins_delete_own"
on public.chat_context_pins
for delete
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "project_overviews_select_own" on public.project_overviews;
create policy "project_overviews_select_own"
on public.project_overviews
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "project_overviews_insert_own" on public.project_overviews;
create policy "project_overviews_insert_own"
on public.project_overviews
for insert
to authenticated
with check (auth.uid() = owner_id);

drop policy if exists "project_overviews_update_own" on public.project_overviews;
create policy "project_overviews_update_own"
on public.project_overviews
for update
to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

drop policy if exists "project_memories_select_own" on public.project_memories;
create policy "project_memories_select_own"
on public.project_memories
for select
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "project_memories_insert_own" on public.project_memories;
create policy "project_memories_insert_own"
on public.project_memories
for insert
to authenticated
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.workspaces w
    where w.id = project_id
      and w.owner_id = auth.uid()
  )
);

drop policy if exists "project_memories_update_own" on public.project_memories;
create policy "project_memories_update_own"
on public.project_memories
for update
to authenticated
using (auth.uid() = owner_id)
with check (auth.uid() = owner_id);

drop policy if exists "project_memories_delete_own" on public.project_memories;
create policy "project_memories_delete_own"
on public.project_memories
for delete
to authenticated
using (auth.uid() = owner_id);

drop policy if exists "folders_insert_own" on public.folders;
create policy "folders_insert_own"
on public.folders
for insert
to authenticated
with check (
  auth.uid() = owner_id
  and exists (
    select 1
    from public.workspaces w
    where w.id = project_id
      and w.owner_id = auth.uid()
  )
  and (parent_id is null or exists (
    select 1
    from public.folders parent_folder
    where parent_folder.id = parent_id
      and parent_folder.owner_id = auth.uid()
      and parent_folder.project_id = project_id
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
  and exists (
    select 1
    from public.workspaces w
    where w.id = project_id
      and w.owner_id = auth.uid()
  )
  and (parent_id is null or exists (
    select 1
    from public.folders parent_folder
    where parent_folder.id = parent_id
      and parent_folder.owner_id = auth.uid()
      and parent_folder.project_id = project_id
  ))
);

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
      and folder.project_id = project_id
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
      and folder.project_id = project_id
  )
);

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
      and folder.project_id = project_id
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
      and folder.project_id = project_id
  )
);
