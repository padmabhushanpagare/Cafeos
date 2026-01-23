
-- ==========================================
-- VERVE SAAS - DATABASE SCHEMA
-- ==========================================

-- Enable UUID extension for generating unique IDs
create extension if not exists "uuid-ossp";

-- 1. Tenants (Workspaces)
-- Stores the Cafe/Restaurant metadata. The 'config' column enables multi-outlet/brand features.
create table if not exists public.tenants (
  id uuid default uuid_generate_v4() primary key,
  name text not null,
  type text default 'Cafe',
  theme_color text default 'orange',
  config jsonb default '{}'::jsonb, -- Stores subOutlets configuration
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Employees (Users linked to Tenants)
-- Maps Supabase Auth Users to specific Tenants with roles.
create table if not exists public.employees (
  id uuid default uuid_generate_v4() primary key,
  tenant_id uuid references public.tenants(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  role text not null check (role in ('owner', 'manager', 'staff', 'kitchen', 'counter')),
  pin text,
  hourly_rate numeric default 0,
  is_clocked_in boolean default false,
  last_clock_in bigint,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique(user_id)
);

-- 3. Menu Items
create table if not exists public.menu_items (
  id uuid default uuid_generate_v4() primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  name text not null,
  description text,
  price numeric not null,
  category text not null,
  image text,
  in_stock boolean default true,
  modifier_groups jsonb default '[]'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 4. Inventory
create table if not exists public.inventory (
  id uuid default uuid_generate_v4() primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  name text not null,
  quantity numeric default 0,
  unit text not null,
  threshold numeric default 5,
  cost_per_unit numeric default 0,
  category text,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 5. Recipe Linking (Many-to-Many)
-- Links Menu Items to Inventory Items for auto-deduction.
create table if not exists public.item_recipes (
  id uuid default uuid_generate_v4() primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  menu_item_id uuid references public.menu_items(id) on delete cascade not null,
  inventory_item_id uuid references public.inventory(id) on delete cascade not null,
  quantity_required numeric not null
);

-- 6. Customers
create table if not exists public.customers (
  id text primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  name text,
  phone text,
  total_visits numeric default 0,
  total_spent numeric default 0,
  loyalty_points numeric default 0,
  last_visit bigint
);

-- 7. Orders
create table if not exists public.orders (
  id uuid default uuid_generate_v4() primary key,
  order_number text, -- Readable ID (e.g. ORD-123)
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  user_id uuid references auth.users(id),
  customer_id text references public.customers(id),
  customer_name text,
  table_id text,
  status text default 'pending',
  payment_method text,
  order_type text default 'dine-in',
  order_source text default 'direct',
  items jsonb not null,
  total numeric not null,
  tendered_amount numeric,
  change numeric,
  discount jsonb,
  points_earned numeric default 0,
  points_redeemed numeric default 0,
  timestamp bigint not null
);

-- 8. Inventory Logs
create table if not exists public.inventory_logs (
  id bigserial primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  item_name text not null,
  qty numeric not null,
  type text not null check (type in ('in', 'out', 'waste')),
  user_name text,
  supplier text,
  timestamp timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 9. Shifts
create table if not exists public.shifts (
  id text primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  opened_by text not null,
  start_time bigint not null,
  end_time bigint,
  opening_float numeric default 0,
  cash_sales numeric default 0,
  expected_cash numeric default 0,
  actual_cash numeric,
  variance numeric,
  status text default 'open',
  notes text
);

-- 10. Expenses
create table if not exists public.expenses (
  id uuid default uuid_generate_v4() primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  shift_id text references public.shifts(id),
  amount numeric not null,
  reason text,
  category text,
  user_name text,
  timestamp bigint not null
);

-- 11. Reservations
create table if not exists public.reservations (
  id uuid default uuid_generate_v4() primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  customer_name text not null,
  phone text,
  guests int default 2,
  time bigint not null,
  table_id text,
  notes text,
  status text default 'confirmed'
);

-- 12. Time Entries (Staff Clock)
create table if not exists public.time_entries (
  id uuid default uuid_generate_v4() primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  employee_id uuid references public.employees(id) on delete cascade not null,
  employee_name text,
  clock_in bigint not null,
  clock_out bigint,
  duration numeric,
  earned numeric
);

-- 13. Table Layouts
create table if not exists public.table_layouts (
  tenant_id uuid references public.tenants(id) on delete cascade primary key,
  layout_json jsonb not null,
  updated_at timestamp with time zone default timezone('utc'::text, now())
);

-- ==========================================
-- ROW LEVEL SECURITY (RLS) & POLICIES
-- ==========================================

alter table public.tenants enable row level security;
alter table public.employees enable row level security;
alter table public.menu_items enable row level security;
alter table public.inventory enable row level security;
alter table public.orders enable row level security;
alter table public.customers enable row level security;
alter table public.inventory_logs enable row level security;
alter table public.shifts enable row level security;
alter table public.expenses enable row level security;
alter table public.reservations enable row level security;
alter table public.time_entries enable row level security;
alter table public.item_recipes enable row level security;
alter table public.table_layouts enable row level security;

-- Helper: Get current user's tenant ID
create or replace function public.get_current_tenant_id()
returns uuid as $$
  select tenant_id from public.employees where user_id = auth.uid() limit 1;
$$ language sql security definer;

-- Policies (Re-run safe)
drop policy if exists "Tenant Isolation" on public.menu_items;
create policy "Tenant Isolation" on public.menu_items using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.inventory;
create policy "Tenant Isolation" on public.inventory using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.orders;
create policy "Tenant Isolation" on public.orders using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.customers;
create policy "Tenant Isolation" on public.customers using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.employees;
create policy "Tenant Isolation" on public.employees using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.inventory_logs;
create policy "Tenant Isolation" on public.inventory_logs using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.shifts;
create policy "Tenant Isolation" on public.shifts using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.expenses;
create policy "Tenant Isolation" on public.expenses using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.reservations;
create policy "Tenant Isolation" on public.reservations using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.time_entries;
create policy "Tenant Isolation" on public.time_entries using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.item_recipes;
create policy "Tenant Isolation" on public.item_recipes using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

drop policy if exists "Tenant Isolation" on public.table_layouts;
create policy "Tenant Isolation" on public.table_layouts using (tenant_id = get_current_tenant_id()) with check (tenant_id = get_current_tenant_id());

-- Tenant Access Policies
drop policy if exists "Enable insert for authenticated users only" on public.tenants;
create policy "Enable insert for authenticated users only" on public.tenants for insert to authenticated with check (true);

drop policy if exists "Enable read for own tenant" on public.tenants;
create policy "Enable read for own tenant" on public.tenants for select using (id = get_current_tenant_id());

-- NEW: Allow users to update their own tenant (Required for saving Sub-Outlets config)
drop policy if exists "Enable update for own tenant" on public.tenants;
create policy "Enable update for own tenant" on public.tenants for update using (id = get_current_tenant_id()) with check (id = get_current_tenant_id());

-- ==========================================
-- TRIGGERS & FUNCTIONS
-- ==========================================

-- Trigger: Handle New User Signup (Auto-create Tenant & Employee)
create or replace function public.handle_new_user()
returns trigger as $$
declare
  new_tenant_id uuid;
begin
  -- 1. Create a new Tenant for the user
  insert into public.tenants (name)
  values (coalesce(new.raw_user_meta_data->>'workspaceName', 'My Cafe'))
  returning id into new_tenant_id;

  -- 2. Create Employee record linked to the user and tenant
  insert into public.employees (tenant_id, user_id, name, role, pin)
  values (
    new_tenant_id,
    new.id,
    coalesce(new.raw_user_meta_data->>'name', 'Owner'),
    coalesce(new.raw_user_meta_data->>'role', 'owner'),
    '1234'
  );

  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- RPC: Repair Profile (Self-Healing if trigger fails)
create or replace function public.initialize_user_profile(
  p_name text,
  p_workspace_name text,
  p_role text
)
returns jsonb as $$
declare
  current_user_id uuid;
  new_tenant_id uuid;
begin
  current_user_id := auth.uid();
  
  -- Check if employee already exists
  if exists (select 1 from public.employees where user_id = current_user_id) then
    return jsonb_build_object('status', 'exists');
  end if;

  -- Create Tenant
  insert into public.tenants (name)
  values (coalesce(p_workspace_name, 'My Cafe'))
  returning id into new_tenant_id;

  -- Create Employee
  insert into public.employees (tenant_id, user_id, name, role, pin)
  values (
    new_tenant_id,
    current_user_id,
    coalesce(p_name, 'Owner'),
    coalesce(p_role, 'owner'),
    '1234'
  );

  return jsonb_build_object('status', 'created', 'tenant_id', new_tenant_id);
end;
$$ language plpgsql security definer;

-- RPC: Place Order Transaction (Atomic)
create or replace function place_order_v2(
  p_org_id uuid,
  p_user_id uuid,
  p_table_number text,
  p_items jsonb,
  p_total numeric,
  p_payment_method text,
  p_order_source text,
  p_shift_id text
) returns jsonb as $$
declare
  new_order_id uuid;
  new_readable_id text;
begin
  new_order_id := uuid_generate_v4();
  -- Readable ID: ORD-YYMMDD-XXX
  new_readable_id := 'ORD-' || to_char(now(), 'YYMMDD') || '-' || floor(random() * 1000)::text;

  insert into public.orders (
    id, tenant_id, user_id, table_id, items, total, payment_method, order_source, timestamp, status, order_number
  ) values (
    new_order_id, p_org_id, p_user_id, p_table_number, p_items, p_total, p_payment_method, p_order_source, (extract(epoch from now()) * 1000)::bigint, 'pending', new_readable_id
  );

  return jsonb_build_object('order_id', new_order_id, 'order_number', new_readable_id, 'status', 'success');
end;
$$ language plpgsql security definer;

-- RPC: Weekly Sales Analytics
create or replace function get_weekly_sales(p_tenant_id uuid)
returns table (day text, revenue numeric) as $$
begin
  return query
  select 
    to_char(to_timestamp(timestamp / 1000), 'Dy') as day,
    sum(total) as revenue
  from orders
  where tenant_id = p_tenant_id
    and timestamp > (extract(epoch from (now() - interval '7 days')) * 1000)
    and status not in ('cancelled', 'refunded')
  group by 1, to_timestamp(timestamp / 1000)::date
  order by to_timestamp(timestamp / 1000)::date;
end;
$$ language plpgsql security definer;
