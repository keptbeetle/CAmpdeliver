-- Keep existing unlinked reports readable for earlier app releases.
begin;
alter table public.support_messages
  add column if not exists order_id uuid references public.orders(id) on delete set null;
do $$
begin
  if not exists (select from pg_constraint where conrelid = 'public.support_messages'::regclass and conname = 'support_message_order_kind') then
    alter table public.support_messages add constraint support_message_order_kind
      check (order_id is null or kind = 'report');
  end if;
end $$;
create index if not exists support_reports_created
  on public.support_messages (kind, created_at desc, id desc);
commit;
