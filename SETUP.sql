-- Aricee takeaway: complete Supabase setup (safe to run more than once)

create table if not exists menu_items (
  id text primary key, category text, name text, price numeric, sort_order integer default 0
);
alter table menu_items add column if not exists brand text not null default 'Aricee';

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigserial,
  created_at timestamptz default now(),
  brand text, items jsonb, subtotal numeric, discount_amt numeric, total numeric,
  status text default 'pending', customer_note text
);

create table if not exists bills (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  order_no text, brand text, bill_date text, bill_time text,
  items jsonb default '[]'::jsonb,
  subtotal numeric default 0, discount_amt numeric default 0,
  cgst_amt numeric default 0, sgst_amt numeric default 0, total numeric default 0,
  created_by uuid default auth.uid()
);

alter table menu_items enable row level security;
alter table orders enable row level security;
alter table bills enable row level security;

drop policy if exists "anyone can read menu" on menu_items;
create policy "anyone can read menu" on menu_items for select to public using (true);
drop policy if exists "staff manage menu" on menu_items;
create policy "staff manage menu" on menu_items for all to authenticated using (true) with check (true);

drop policy if exists "staff can read orders" on orders;
create policy "staff can read orders" on orders for select to authenticated using (true);
drop policy if exists "staff can update orders" on orders;
create policy "staff can update orders" on orders for update to authenticated using (true) with check (true);
drop policy if exists "staff can insert orders" on orders;
create policy "staff can insert orders" on orders for insert to authenticated with check (true);

drop policy if exists "staff manage bills" on bills;
create policy "staff manage bills" on bills for all to authenticated using (true) with check (true);

-- customers (not logged in) place and track orders only through these two functions
create or replace function place_order(p_brand text, p_items jsonb, p_subtotal numeric, p_discount_amt numeric, p_total numeric)
returns table(id uuid, order_no bigint) language plpgsql security definer set search_path to 'public' as $$
begin
  return query
  insert into orders (brand, items, subtotal, discount_amt, total, status)
  values (p_brand, p_items, p_subtotal, p_discount_amt, p_total, 'pending')
  returning orders.id, orders.order_no;
end; $$;

create or replace function get_order_status(p_id uuid)
returns text language sql security definer set search_path to 'public' as $$
  select status from orders where id = p_id;
$$;

grant execute on function place_order(text, jsonb, numeric, numeric, numeric) to anon, authenticated;
grant execute on function get_order_status(uuid) to anon, authenticated;

-- live new-order alerts for staff
do $$ begin
  begin alter publication supabase_realtime add table orders; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table bills;  exception when duplicate_object then null; end;
end $$;

-- Then: Authentication -> Users -> Add user (email + password) for each staff member.

-- Separate order numbers per outlet (Aricee and Harlur each count 1, 2, 3...)
create table if not exists order_counters (brand text primary key, last_no bigint not null default 0);
alter table order_counters enable row level security;
insert into order_counters (brand, last_no)
select coalesce(brand, 'Aricee'), max(order_no) from orders group by coalesce(brand, 'Aricee')
on conflict (brand) do update set last_no = greatest(order_counters.last_no, excluded.last_no);
create or replace function assign_outlet_order_no() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare n bigint;
begin
  insert into order_counters (brand, last_no) values (coalesce(new.brand, 'Aricee'), 1)
  on conflict (brand) do update set last_no = order_counters.last_no + 1
  returning last_no into n;
  new.order_no := n;
  return new;
end; $$;
drop trigger if exists trg_assign_outlet_order_no on orders;
create trigger trg_assign_outlet_order_no before insert on orders
for each row execute function assign_outlet_order_no();

-- one link, two outlets: profiles.outlet decides which staff page a login opens (null = either)
alter table profiles add column if not exists outlet text check (outlet in ('Aricee','Harlur'));

-- security hardening (applied live): outlet-scoped staff access, no public inserts, no browser access to place_order
alter table orders add column if not exists client_ip text;
create or replace function my_outlet() returns text language sql stable security definer set search_path=public as $$
  select case when role='owner' then 'ALL' else coalesce(outlet,'NONE') end from profiles where id = auth.uid() $$;
revoke execute on function my_outlet() from public, anon; grant execute on function my_outlet() to authenticated;
drop policy if exists "customers can place orders" on orders;
-- orders/bills policies: select/update/insert only when my_outlet()='ALL' or coalesce(brand,'Aricee')=my_outlet()
revoke execute on function place_order(text, jsonb, numeric, numeric, numeric) from public, anon, authenticated;

-- customer details, coupon, owner-only menu edits (applied live)
alter table orders add column if not exists customer_name text, add column if not exists customer_phone text, add column if not exists coupon_code text;
-- menu_items insert/update/delete policies: only when my_outlet() = 'ALL' (owner)

-- owner console (applied live)
alter table orders add column if not exists coupon_type text, add column if not exists coupon_value numeric, add column if not exists refunded_amount numeric default 0;
alter table menu_items add column if not exists brand text default 'Aricee', add column if not exists description text, add column if not exists photo text, add column if not exists food_type text, add column if not exists hidden_outlets text[] default '{}';
create table if not exists outlet_settings (brand text primary key, happy_hour_enabled boolean default false, hh_start int default 16, hh_end int default 19, hh_pct int default 50, student_enabled boolean default false, student_pct int default 15, manual_discount_enabled boolean default true, updated_at timestamptz default now());
create table if not exists coupons (code text primary key, kind text check (kind in ('percent','flat')), value numeric not null, outlets text[] not null, starts_at timestamptz, ends_at timestamptz, max_uses int, per_phone_limit int, min_order numeric default 0, active boolean default true, created_at timestamptz default now());
alter table outlet_settings enable row level security; alter table coupons enable row level security;
-- policies: outlet_settings select for anon+authenticated, write only when my_outlet()='ALL'; coupons all operations only when my_outlet()='ALL'
-- verified by JWT simulation: owner can write; both staff logins denied on coupons, outlet_settings, menu_items writes
alter table bills add column if not exists customer_name text, add column if not exists customer_phone text; -- counter customer details (applied live)
alter table outlet_settings add column if not exists gst_enabled boolean not null default false, add column if not exists gst_pct numeric not null default 5, add column if not exists gstin text; alter table orders add column if not exists gst_amt numeric not null default 0; -- GST per outlet, owner-controlled (applied live)

-- Per-outlet menu (Dec 2026): menu_items.outlets text[]  (NULL = sold at every outlet; {Harlur} = Harlur only; {Aricee} = Electronic City only).
-- Different from hidden_outlets, which means 'sold out right now'.
-- alter table public.menu_items add column if not exists outlets text[];
-- Harlur-only items: h1-h14 (Mushroom Pepper bowls, Chicken/Paneer Papdi, lassis, lemonade). Removed from Harlur: n9 n12 n15 n18 n25 n26 m102.

-- Staff attendance DISABLED (Dec 2026) until the attendance app gets a login. Public access removed:
--   dropped policies: staff_attendance "allow insert" (anon, INSERT, check true), staff_attendance "allow read" (anon, SELECT, true), attendance "Enable read access for all users" (SELECT, true)
--   revoked all privileges on view staff_daily_breaks and on staff_attendance from anon. Data is untouched.
-- To switch it back on later, re-add logged-in-only policies (do not restore the public ones).

-- Coupon guessing limit (Dec 2026): server-only table coupon_attempts(ip, created_at); check-coupon and create-order allow 10 coupon tries / 10 min per network address.
-- create table if not exists public.coupon_attempts (id bigint generated always as identity primary key, ip text not null, created_at timestamptz not null default now());
-- alter table public.coupon_attempts enable row level security;  revoke all on public.coupon_attempts from anon, authenticated;

-- Walk-in bills use the same counter as online orders (staff pages call this)
-- function public.next_walkin_no(p_brand text): staff/owner only, own outlet; increments order_counters.

-- Manual / missed sales: bills.note text, bills.pay_mode text, bills.manual boolean (default false).
-- Staff History tab -> "+ Add a missed / manual sale" inserts a bills row with created_at = chosen date/time.

-- Customer reviews: table public.reviews (order_id unique, brand, order_no, rating 1-5, comment<=500). RLS on; only owner (and that outlet's staff) can SELECT.
-- Customers submit via RPC public.submit_review(p_id, p_rating, p_comment): only for orders with status 'billed', one review per order.
