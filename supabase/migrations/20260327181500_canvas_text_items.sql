alter table public.canvas_items
drop constraint if exists canvas_items_type_check;

alter table public.canvas_items
add constraint canvas_items_type_check
check (type in ('note', 'task', 'ai_result', 'folder', 'board', 'text'));
