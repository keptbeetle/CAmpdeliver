begin;

-- Existing dishes stay unclassified until reviewed by a canteen administrator.
alter table public.menu_items add column if not exists diet text;
alter table public.menu_items drop constraint if exists menu_items_diet_check;
alter table public.menu_items add constraint menu_items_diet_check
  check (diet in ('veg', 'nonVeg'));

alter table public.support_messages drop constraint if exists support_messages_kind_check;
alter table public.support_messages add constraint support_messages_kind_check
  check (kind in ('message', 'report', 'feedback', 'reply'));

commit;
