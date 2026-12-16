-- Apply with the database owner before enabling the support routes.
begin;
create table if not exists public.support_messages (
  id uuid primary key,
  student_id uuid not null references public.profiles(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('message','report','reply')),
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint support_messages_direction check ((kind = 'reply') = (sender_id <> student_id))
);
create index if not exists support_student_created on public.support_messages (student_id, created_at desc);
alter table public.support_messages enable row level security;
revoke all on public.support_messages from public, anon, authenticated;
commit;
