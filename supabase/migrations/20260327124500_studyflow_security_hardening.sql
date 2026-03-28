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
