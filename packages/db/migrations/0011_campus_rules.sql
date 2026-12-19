begin;
alter table public.menu_items add column if not exists max_quantity integer not null default 20 check (max_quantity > 0);
alter table public.canteens add column if not exists opens_at text, add column if not exists closes_at text;
alter table public.canteens drop constraint if exists campus_hours;
alter table public.canteens add constraint campus_hours check (
 (opens_at is null and closes_at is null) or
 (opens_at is not null and closes_at is not null and opens_at <> closes_at and
 opens_at ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and closes_at ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'));
alter table public.orders add column if not exists checkout_id uuid,
 add column if not exists purchase_authorized_at timestamptz,
 add column if not exists last_failed_attempt_id uuid,
 add column if not exists requires_approval boolean not null default false;
create unique index if not exists orders_checkout_once on public.orders(buyer_id,checkout_id) where checkout_id is not null;
create index if not exists orders_buyer_progress on public.orders(buyer_id,status,created_at);
create table if not exists public.campus_actions (
 user_id uuid not null references public.profiles(id) on delete cascade,
 category text not null, occurred_at timestamptz not null default now()
);
create index if not exists campus_actions_window on public.campus_actions(user_id,category,occurred_at);
alter table public.campus_actions enable row level security;
revoke all on public.campus_actions from public,anon,authenticated;
create table if not exists public.campus_auth_windows (
  bucket text primary key,
  expires_at timestamptz not null,
  attempts integer not null
);
alter table public.campus_auth_windows enable row level security;
revoke all on public.campus_auth_windows from public,anon,authenticated;
create index if not exists campus_auth_expiry on public.campus_auth_windows(expires_at);
commit;
