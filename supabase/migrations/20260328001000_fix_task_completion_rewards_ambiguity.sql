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
  profile_current_streak integer;
  profile_longest_streak integer;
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
    into profile_current_streak, profile_longest_streak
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
      new_streak := coalesce(profile_current_streak, 0) + 1;
    else
      new_streak := 1;
    end if;

    update public.profiles
    set current_streak = new_streak,
        longest_streak = greatest(coalesce(profile_longest_streak, 0), new_streak),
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
