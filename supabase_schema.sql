
-- ==========================================
-- VERVE SAAS - DATABASE SCHEMA & PERMISSIONS
-- ==========================================

-- 1. Enable UUID extension
create extension if not exists "uuid-ossp";

-- 2. Create Tables (Safe to run multiple times)

-- Tenants (Workspaces)
create table if not exists public.tenants (
  id uuid default uuid_generate_v4() primary key,
  name text not null,
  type text default 'Cafe',
  theme_color text default 'orange',
  config jsonb default '{}'::jsonb, -- Stores subOutlets configuration
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Employees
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

-- Menu Items
create table if not exists public.menu_items (
  id uuid default uuid_generate_v4() primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  outlet_id text, -- NEW: Link item to specific outlet (null = global/main)
  name text not null,
  description text,
  price numeric not null,
  category text not null,
  image text,
  in_stock boolean default true,
  modifier_groups jsonb default '[]'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Inventory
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

-- Recipe Linking
create table if not exists public.item_recipes (
  id uuid default uuid_generate_v4() primary key,
  tenant_id uuid references public.tenants(id) on delete cascade not null,
  menu_item_id uuid references public.menu_items(id) on delete cascade not null,
  inventory_item_id uuid references public.inventory(id) on delete cascade not null,
  quantity_required numeric not null
);

-- Customers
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

-- Orders
create table if not exists public.orders (
  id uuid default uuid_generate_v4() primary key,
  order_