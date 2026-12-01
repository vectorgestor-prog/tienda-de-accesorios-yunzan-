-- ============================================================================
-- ADORNOS ELEGANTES YUNZAN — Esquema Completo Supabase (PostgreSQL + Auth + RLS)
-- ============================================================================
-- Ejecuta este archivo completo en el SQL Editor de tu proyecto Supabase.
-- ============================================================================

-- 1. Extensiones
create extension if not exists "pgcrypto";

-- 2. Tabla de perfiles de usuario (vinculada a auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Función helper para verificar rol administrador sin recursión RLS
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Trigger: crear perfil automáticamente al registrarse en Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    case
      when lower(coalesce(new.email, '')) = 'vectorgestor@gmail.com' then 'admin'
      else 'customer'
    end
  )
  on conflict (id) do update
    set role = case
      when lower(excluded.email) = 'vectorgestor@gmail.com' then 'admin'
      else public.profiles.role
    end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 3. Configuración global de la tienda
create table if not exists public.store_settings (
  id integer primary key default 1 check (id = 1),
  store_name text not null default 'Adornos Elegantes Yunzan',
  tagline text not null default 'Mayorista de Pelucas, Extensiones y Accesorios para el Cabello',
  logo_url text not null default './assets/aistudio/WhatsApp_Image_2026-12-01_at_10.29.53_fe13b54d.jpeg',
  whatsapp_number text not null default '584245088648',
  partner_code text not null default 'smith solutions',
  currency_symbol text not null default '$',
  shipping_cost numeric(10,2) not null default 5.00,
  free_shipping_enabled boolean not null default false,
  free_shipping_threshold numeric(10,2) not null default 0.00,
  primary_color text not null default '#C9A962',
  secondary_color text not null default '#18181B',
  background_color text not null default '#FAF7F2',
  store_address text not null default 'Av. Principal de Sabana Grande, Centro Comercial Yunzan, Local 12, Caracas, Venezuela',
  store_lat double precision not null default 10.4959,
  store_lng double precision not null default -66.8781,
  store_hours text not null default 'Lunes a Sábado: 9:00 AM – 6:30 PM',
  flash_sale_end timestamptz not null default (now() + interval '48 hours'),
  fiscal_razon_social text not null default 'Adornos Elegantes Yunzan C.A.',
  fiscal_rif text not null default 'J-50482910-3',
  iva_percent numeric(5,2) not null default 16.00,
  igtf_percent numeric(5,2) not null default 3.00,
  enable_igtf boolean not null default true,
  bcv_rate numeric(12,2) not null default 930.00,
  binance_usdt_rate numeric(12,2) not null default 1068.50,
  rates_updated_at timestamptz not null default now(),
  auto_update_rates boolean not null default true,
  payment_methods jsonb not null default '[]'::jsonb,
  turnstile_enabled boolean not null default false,
  turnstile_site_key text not null default '',
  turnstile_verify_url text not null default '',
  turnstile_theme text not null default 'dark',
  updated_at timestamptz not null default now()
);

alter table public.store_settings
  add column if not exists free_shipping_enabled boolean not null default false,
  add column if not exists fiscal_razon_social text not null default 'Adornos Elegantes Yunzan C.A.',
  add column if not exists fiscal_rif text not null default 'J-50482910-3',
  add column if not exists iva_percent numeric(5,2) not null default 16.00,
  add column if not exists igtf_percent numeric(5,2) not null default 3.00,
  add column if not exists enable_igtf boolean not null default true,
  add column if not exists bcv_rate numeric(12,2) not null default 930.00,
  add column if not exists binance_usdt_rate numeric(12,2) not null default 1068.50,
  add column if not exists rates_updated_at timestamptz not null default now(),
  add column if not exists auto_update_rates boolean not null default true,
  add column if not exists payment_methods jsonb not null default '[]'::jsonb,
  add column if not exists turnstile_enabled boolean not null default false,
  add column if not exists turnstile_site_key text not null default '',
  add column if not exists turnstile_verify_url text not null default '',
  add column if not exists turnstile_theme text not null default 'dark';

insert into public.store_settings (id) values (1) on conflict (id) do nothing;

-- 4. Categorías
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  icon text not null default 'Sparkles',
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 5. Banners promocionales rotativos
create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subtitle text not null default '',
  cta_text text not null default 'Explorar Colección',
  cta_link text not null default '#catalogo',
  image_url text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 6. Productos
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  category_slug text not null references public.categories(slug) on update cascade,
  price numeric(10,2) not null check (price >= 0),
  sale_price numeric(10,2) check (sale_price is null or sale_price >= 0),
  stock integer not null default 0 check (stock >= 0),
  images jsonb not null default '[]'::jsonb,
  variants jsonb not null default '{"colors":[],"sizes":[]}'::jsonb,
  featured boolean not null default false,
  best_seller boolean not null default false,
  flash_deal boolean not null default false,
  active boolean not null default true,
  sales_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_category on public.products(category_slug);
create index if not exists idx_products_active on public.products(active);

-- 7. Clientes CRM & Verificación KYC
create table if not exists public.crm_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  business_name text not null default '',
  phone text not null default '',
  address text not null default '',
  city text not null default '',
  document_type text not null default 'V' check (document_type in ('V', 'E', 'J', 'Pasaporte')),
  document_number text not null default '',
  segment text not null default 'Minorista' check (segment in ('Minorista', 'Mayorista', 'VIP')),
  kyc_status text not null default 'unsubmitted' check (kyc_status in ('unsubmitted', 'pending', 'verified', 'rejected')),
  kyc_rejection_reason text not null default '',
  kyc_id_front_path text not null default '',
  kyc_selfie_path text not null default '',
  kyc_submitted_at timestamptz,
  kyc_verified_at timestamptz,
  credit_limit numeric(10,2) not null default 0,
  discount_percent integer not null default 0 check (discount_percent between 0 and 60),
  tags jsonb not null default '[]'::jsonb,
  internal_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Evita que un cliente no-admin modifique campos privilegiados de su propio registro CRM
create or replace function public.protect_crm_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    new.segment := old.segment;
    new.credit_limit := old.credit_limit;
    new.discount_percent := old.discount_percent;
    new.internal_notes := old.internal_notes;
    new.tags := old.tags;
    new.kyc_verified_at := old.kyc_verified_at;
    new.kyc_rejection_reason := old.kyc_rejection_reason;
    -- El cliente solo puede pasar su estado a 'pending' al enviar documentos
    if new.kyc_status is distinct from old.kyc_status and new.kyc_status <> 'pending' then
      new.kyc_status := old.kyc_status;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_crm_fields on public.crm_customers;
create trigger trg_protect_crm_fields
  before update on public.crm_customers
  for each row execute procedure public.protect_crm_privileged_fields();

-- 8. Pedidos con código único secuencial YZ-00001
create sequence if not exists public.order_code_seq start 123;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  partner_code text not null default 'smith solutions',
  order_source text not null default 'Web Oficial',
  customer_user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_document text not null default '',
  customer_phone text not null,
  customer_address text not null,
  customer_notes text not null default '',
  internal_notes text not null default '',
  payment_method text not null default 'pago_movil',
  payment_method_label text not null default 'Pago Móvil (Bs. a tasa BCV)',
  payment_reference text not null default '',
  bcv_rate numeric(12,2) not null default 930.00,
  binance_rate numeric(12,2) not null default 1068.50,
  igtf_amount numeric(10,2) not null default 0,
  total_ves numeric(14,2) not null default 0,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(10,2) not null,
  shipping_cost numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  status text not null default 'Recibido' check (status in ('Recibido', 'Confirmado', 'Preparando', 'Enviado', 'Entregado', 'Cancelado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders
  add column if not exists customer_document text not null default '',
  add column if not exists payment_method text not null default 'pago_movil',
  add column if not exists payment_method_label text not null default 'Pago Móvil (Bs. a tasa BCV)',
  add column if not exists payment_reference text not null default '',
  add column if not exists bcv_rate numeric(12,2) not null default 930.00,
  add column if not exists binance_rate numeric(12,2) not null default 1068.50,
  add column if not exists igtf_amount numeric(10,2) not null default 0,
  add column if not exists total_ves numeric(14,2) not null default 0;

create index if not exists idx_orders_code on public.orders(order_code);
create index if not exists idx_orders_customer on public.orders(customer_user_id);

-- 8a. Facturas Digitales (Normativa República Bolivariana de Venezuela — SENIAT SNAT/2011/0071)
create sequence if not exists public.invoice_seq start 124;

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  control_number text not null unique,
  order_id uuid unique references public.orders(id) on delete cascade,
  order_code text not null,
  partner_code text not null default 'smith solutions',
  order_source text not null default 'Web Oficial',
  issuer_razon_social text not null,
  issuer_rif text not null,
  issuer_address text not null,
  issuer_phone text not null,
  customer_user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_document text not null default '',
  customer_phone text not null,
  customer_address text not null,
  items jsonb not null default '[]'::jsonb,
  taxable_base_usd numeric(10,2) not null,
  iva_percent numeric(5,2) not null default 16.00,
  iva_amount_usd numeric(10,2) not null,
  exempt_amount_usd numeric(10,2) not null default 0,
  shipping_cost_usd numeric(10,2) not null default 0,
  igtf_percent numeric(5,2) not null default 0,
  igtf_amount_usd numeric(10,2) not null default 0,
  total_usd numeric(10,2) not null,
  bcv_rate numeric(12,2) not null,
  binance_rate numeric(12,2) not null,
  iva_amount_ves numeric(14,2) not null,
  total_ves_bcv numeric(14,2) not null,
  total_ves_binance numeric(14,2) not null,
  payment_method text not null,
  payment_method_label text not null,
  payment_reference text not null default '',
  status text not null default 'Emitida' check (status in ('Emitida', 'Pagada', 'Anulada')),
  issued_at timestamptz not null default now()
);

create index if not exists idx_invoices_customer on public.invoices(customer_user_id);
create index if not exists idx_invoices_order_code on public.invoices(order_code);

-- 8b. Historial inmutable de transacciones completadas (al marcar Entregado)
create table if not exists public.completed_transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_ref text not null unique,
  order_id uuid unique references public.orders(id) on delete cascade,
  order_code text not null,
  partner_code text not null default 'smith solutions',
  order_source text not null default 'Web Oficial',
  customer_user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(10,2) not null,
  shipping_cost numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  completed_at timestamptz not null default now()
);

create or replace function public.log_completed_transaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'Entregado' and (tg_op = 'INSERT' or old.status is distinct from 'Entregado') then
    insert into public.completed_transactions (
      transaction_ref, order_id, order_code, partner_code, order_source,
      customer_user_id, customer_name, customer_phone, items,
      subtotal, shipping_cost, total, completed_at
    ) values (
      'TXN-' || new.order_code,
      new.id,
      new.order_code,
      new.partner_code,
      new.order_source,
      new.customer_user_id,
      new.customer_name,
      new.customer_phone,
      new.items,
      new.subtotal,
      new.shipping_cost,
      new.total,
      now()
    )
    on conflict (order_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_log_completed_transaction on public.orders;
create trigger trg_log_completed_transaction
  after insert or update on public.orders
  for each row execute procedure public.log_completed_transaction();

-- RPC segura para crear pedido, generar código YZ-XXXXX y emitir Factura Digital SENIAT atómicamente
create or replace function public.place_store_order(
  p_customer_name text,
  p_customer_phone text,
  p_customer_address text,
  p_customer_notes text,
  p_items jsonb,
  p_customer_document text default '',
  p_payment_method text default 'pago_movil',
  p_payment_reference text default '',
  p_bcv_rate numeric default null,
  p_binance_rate numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq bigint;
  v_inv_seq bigint;
  v_code text;
  v_inv_num text;
  v_ctrl_num text;
  v_order_id uuid;
  v_invoice_id uuid;
  v_partner text := 'smith solutions';
  v_razon text := 'Adornos Elegantes Yunzan C.A.';
  v_rif text := 'J-50482910-3';
  v_store_addr text := '';
  v_store_phone text := '584245088648';
  v_iva_pct numeric(5,2) := 16.00;
  v_igtf_pct numeric(5,2) := 3.00;
  v_enable_igtf boolean := true;
  v_bcv numeric(12,2) := 930.00;
  v_binance numeric(12,2) := 1068.50;
  v_apply_igtf boolean := false;
  v_payment_methods jsonb := '[]'::jsonb;
  v_pm_obj jsonb := null;
  v_pm_label text := '';
  v_subtotal numeric(10,2) := 0;
  v_shipping numeric(10,2) := 0;
  v_free_shipping_enabled boolean := false;
  v_threshold numeric(10,2) := 0;
  v_base_ship numeric(10,2) := 5;
  v_taxable_base numeric(10,2) := 0;
  v_iva_usd numeric(10,2) := 0;
  v_igtf_usd numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_iva_ves numeric(14,2) := 0;
  v_total_ves_bcv numeric(14,2) := 0;
  v_total_ves_binance numeric(14,2) := 0;
  v_item jsonb;
  v_prod record;
  v_unit_price numeric(10,2);
  v_qty integer;
  v_clean_items jsonb := '[]'::jsonb;
begin
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'El carrito está vacío';
  end if;

  select
    shipping_cost,
    free_shipping_enabled,
    free_shipping_threshold,
    coalesce(nullif(trim(partner_code), ''), 'smith solutions'),
    fiscal_razon_social,
    fiscal_rif,
    store_address,
    whatsapp_number,
    iva_percent,
    igtf_percent,
    enable_igtf,
    bcv_rate,
    binance_usdt_rate,
    payment_methods
  into
    v_base_ship, v_free_shipping_enabled, v_threshold, v_partner, v_razon, v_rif, v_store_addr,
    v_store_phone, v_iva_pct, v_igtf_pct, v_enable_igtf, v_bcv, v_binance, v_payment_methods
  from public.store_settings where id = 1;

  if p_bcv_rate is not null and p_bcv_rate > 0 then
    v_bcv := round(p_bcv_rate, 2);
  end if;
  if p_binance_rate is not null and p_binance_rate > 0 then
    v_binance := round(p_binance_rate, 2);
  end if;

  select elem
    into v_pm_obj
    from jsonb_array_elements(coalesce(v_payment_methods, '[]'::jsonb)) as elem
   where elem->>'id' = trim(coalesce(p_payment_method, ''))
     and coalesce((elem->>'active')::boolean, true) = true
   limit 1;

  if v_pm_obj is null then
    raise exception 'Método de pago no disponible o no configurado por la tienda';
  end if;

  v_pm_label := coalesce(nullif(trim(v_pm_obj->>'name'), ''), trim(p_payment_method));
  v_apply_igtf := v_enable_igtf and coalesce((v_pm_obj->>'apply_igtf')::boolean, false);

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(1, least(100, (v_item->>'quantity')::integer));
    select id, name, price, sale_price, stock, images
      into v_prod
      from public.products
      where id = (v_item->>'product_id')::uuid and active = true
      for update;

    if not found then
      raise exception 'Producto no disponible';
    end if;

    if v_prod.stock < v_qty then
      raise exception 'Stock insuficiente para %', v_prod.name;
    end if;

    v_unit_price := coalesce(v_prod.sale_price, v_prod.price);
    v_subtotal := v_subtotal + (v_unit_price * v_qty);

    v_clean_items := v_clean_items || jsonb_build_object(
      'product_id', v_prod.id,
      'name', v_prod.name,
      'quantity', v_qty,
      'unit_price', v_unit_price,
      'color', coalesce(v_item->>'color', ''),
      'size', coalesce(v_item->>'size', ''),
      'image', coalesce(v_prod.images->>0, '')
    );

    update public.products
      set stock = greatest(0, stock - v_qty),
          sales_count = sales_count + v_qty,
          updated_at = now()
      where id = v_prod.id;
  end loop;

  if v_free_shipping_enabled and (coalesce(v_threshold, 0) <= 0 or v_subtotal >= v_threshold) then
    v_shipping := 0;
  else
    v_shipping := greatest(0, coalesce(v_base_ship, 0));
  end if;

  v_taxable_base := round((v_subtotal + v_shipping) / (1 + v_iva_pct / 100.0), 2);
  v_iva_usd := round((v_subtotal + v_shipping) - v_taxable_base, 2);
  v_igtf_usd := case when v_apply_igtf then round((v_subtotal + v_shipping) * (v_igtf_pct / 100.0), 2) else 0 end;
  v_total := round((v_subtotal + v_shipping + v_igtf_usd), 2);

  v_iva_ves := round(v_iva_usd * v_bcv, 2);
  v_total_ves_bcv := round(v_total * v_bcv, 2);
  v_total_ves_binance := round(v_total * v_binance, 2);

  v_seq := nextval('public.order_code_seq');
  v_code := 'YZ-' || lpad(v_seq::text, 5, '0');
  v_inv_seq := nextval('public.invoice_seq');
  v_inv_num := lpad(v_inv_seq::text, 8, '0');
  v_ctrl_num := '00-' || v_inv_num;

  insert into public.orders (
    order_code, partner_code, order_source, customer_user_id, customer_name, customer_document,
    customer_phone, customer_address, customer_notes, payment_method, payment_method_label,
    payment_reference, bcv_rate, binance_rate, igtf_amount, total_ves,
    items, subtotal, shipping_cost, total, status
  ) values (
    v_code, v_partner, 'Web Oficial', auth.uid(), trim(p_customer_name), coalesce(trim(p_customer_document), ''),
    trim(p_customer_phone), trim(p_customer_address), coalesce(trim(p_customer_notes), ''),
    coalesce(nullif(trim(p_payment_method), ''), 'pago_movil'), v_pm_label,
    coalesce(trim(p_payment_reference), ''), v_bcv, v_binance, v_igtf_usd, v_total_ves_bcv,
    v_clean_items, v_subtotal, v_shipping, v_total, 'Recibido'
  )
  returning id into v_order_id;

  insert into public.invoices (
    invoice_number, control_number, order_id, order_code, partner_code, order_source,
    issuer_razon_social, issuer_rif, issuer_address, issuer_phone,
    customer_user_id, customer_name, customer_document, customer_phone, customer_address,
    items, taxable_base_usd, iva_percent, iva_amount_usd, exempt_amount_usd, shipping_cost_usd,
    igtf_percent, igtf_amount_usd, total_usd, bcv_rate, binance_rate,
    iva_amount_ves, total_ves_bcv, total_ves_binance,
    payment_method, payment_method_label, payment_reference, status
  ) values (
    v_inv_num, v_ctrl_num, v_order_id, v_code, v_partner, 'Web Oficial',
    v_razon, v_rif, v_store_addr, v_store_phone,
    auth.uid(), trim(p_customer_name), coalesce(trim(p_customer_document), ''), trim(p_customer_phone), trim(p_customer_address),
    v_clean_items, v_taxable_base, v_iva_pct, v_iva_usd, 0, v_shipping,
    case when v_apply_igtf then v_igtf_pct else 0 end, v_igtf_usd, v_total, v_bcv, v_binance,
    v_iva_ves, v_total_ves_bcv, v_total_ves_binance,
    coalesce(nullif(trim(p_payment_method), ''), 'pago_movil'), v_pm_label, coalesce(trim(p_payment_reference), ''), 'Emitida'
  )
  returning id into v_invoice_id;

  return jsonb_build_object(
    'order_id', v_order_id,
    'order_code', v_code,
    'invoice_id', v_invoice_id,
    'invoice_number', v_inv_num,
    'control_number', v_ctrl_num,
    'partner_code', v_partner,
    'order_source', 'Web Oficial',
    'payment_method_label', v_pm_label,
    'subtotal', v_subtotal,
    'shipping_cost', v_shipping,
    'taxable_base_usd', v_taxable_base,
    'iva_percent', v_iva_pct,
    'iva_amount_usd', v_iva_usd,
    'igtf_amount_usd', v_igtf_usd,
    'total', v_total,
    'bcv_rate', v_bcv,
    'binance_rate', v_binance,
    'iva_amount_ves', v_iva_ves,
    'total_ves_bcv', v_total_ves_bcv,
    'total_ves_binance', v_total_ves_binance,
    'status', 'Recibido'
  );
end;
$$;

-- RPC pública segura para "Seguir mi pedido" sin exponer datos sensibles de otros clientes
create or replace function public.track_store_order(p_order_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
begin
  select order_code, partner_code, order_source, status, subtotal, shipping_cost, total, items, created_at, updated_at,
         left(split_part(customer_name, ' ', 1), 1) || '***' as masked_first_name
    into v_order
    from public.orders
    where upper(order_code) = upper(trim(p_order_code));

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'order_code', v_order.order_code,
    'partner_code', v_order.partner_code,
    'order_source', v_order.order_source,
    'status', v_order.status,
    'subtotal', v_order.subtotal,
    'shipping_cost', v_order.shipping_cost,
    'total', v_order.total,
    'items', v_order.items,
    'customer_first_name', v_order.masked_first_name,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at
  );
end;
$$;

-- 9. Reseñas de clientes
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  city text not null default '',
  rating integer not null default 5 check (rating between 1 and 5),
  comment text not null,
  featured boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- POLÍTICAS ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.store_settings enable row level security;
alter table public.categories enable row level security;
alter table public.banners enable row level security;
alter table public.products enable row level security;
alter table public.crm_customers enable row level security;
alter table public.orders enable row level security;
alter table public.invoices enable row level security;
alter table public.completed_transactions enable row level security;
alter table public.reviews enable row level security;

-- Profiles
create policy "Usuario ve su perfil o admin ve todos"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "Solo admin actualiza roles de perfil"
  on public.profiles for update
  using (public.is_admin())
  with check (public.is_admin());

-- Store settings (lectura pública, escritura solo admin)
create policy "Lectura pública de configuración"
  on public.store_settings for select
  using (true);

create policy "Solo admin actualiza configuración"
  on public.store_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- Categories (lectura pública activas, escritura solo admin)
create policy "Lectura pública de categorías"
  on public.categories for select
  using (active = true or public.is_admin());

create policy "Solo admin gestiona categorías"
  on public.categories for all
  using (public.is_admin())
  with check (public.is_admin());

-- Banners (lectura pública activos, escritura solo admin)
create policy "Lectura pública de banners"
  on public.banners for select
  using (active = true or public.is_admin());

create policy "Solo admin gestiona banners"
  on public.banners for all
  using (public.is_admin())
  with check (public.is_admin());

-- Products (lectura pública activos, escritura solo admin)
create policy "Lectura pública de productos"
  on public.products for select
  using (active = true or public.is_admin());

create policy "Solo admin gestiona productos"
  on public.products for all
  using (public.is_admin())
  with check (public.is_admin());

-- CRM Customers (cliente gestiona su propio registro, admin gestiona todos)
create policy "Cliente ve su propio CRM o admin ve todos"
  on public.crm_customers for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Cliente crea su propio registro CRM"
  on public.crm_customers for insert
  with check (auth.uid() = user_id or public.is_admin());

create policy "Cliente actualiza su CRM o admin actualiza todos"
  on public.crm_customers for update
  using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());

create policy "Solo admin elimina clientes CRM"
  on public.crm_customers for delete
  using (public.is_admin());

-- Orders (cliente ve sus pedidos, admin ve y gestiona todos)
create policy "Cliente ve sus pedidos o admin ve todos"
  on public.orders for select
  using (auth.uid() = customer_user_id or public.is_admin());

create policy "Solo admin actualiza o elimina pedidos"
  on public.orders for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Solo admin elimina pedidos"
  on public.orders for delete
  using (public.is_admin());

-- Invoices (cliente dueño ve sus facturas; admin ve y actualiza estado; emisión vía RPC SECURITY DEFINER)
create policy "Cliente ve sus facturas o admin ve todas"
  on public.invoices for select
  using (auth.uid() = customer_user_id or public.is_admin());

create policy "Solo admin actualiza facturas"
  on public.invoices for update
  using (public.is_admin())
  with check (public.is_admin());

-- Completed Transactions (historial inmutable: lectura para cliente dueño o admin; escritura solo vía trigger SECURITY DEFINER)
create policy "Cliente ve sus transacciones o admin ve todas"
  on public.completed_transactions for select
  using (auth.uid() = customer_user_id or public.is_admin());

-- Reviews
create policy "Lectura pública de reseñas"
  on public.reviews for select
  using (true);

create policy "Solo admin gestiona reseñas"
  on public.reviews for all
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================================
-- STORAGE BUCKETS Y POLÍTICAS (WebP Imágenes de Productos + Documentos KYC)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kyc-docs',
  'kyc-docs',
  false,
  2097152,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'];

-- Product images: lectura pública, escritura solo admin
create policy "Lectura pública imágenes de productos"
  on storage.objects for select
  using (bucket_id = 'product-images');

create policy "Solo admin sube imágenes de productos"
  on storage.objects for insert
  with check (bucket_id = 'product-images' and public.is_admin());

create policy "Solo admin actualiza/elimina imágenes de productos"
  on storage.objects for delete
  using (bucket_id = 'product-images' and public.is_admin());

-- KYC docs: privado por carpeta de usuario (auth.uid()/archivo.webp) + acceso admin
create policy "Usuario y admin leen documentos KYC"
  on storage.objects for select
  using (
    bucket_id = 'kyc-docs'
    and (public.is_admin() or auth.uid()::text = (storage.foldername(name))[1])
  );

create policy "Usuario sube sus propios documentos KYC"
  on storage.objects for insert
  with check (
    bucket_id = 'kyc-docs'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Usuario o admin elimina documentos KYC"
  on storage.objects for delete
  using (
    bucket_id = 'kyc-docs'
    and (public.is_admin() or auth.uid()::text = (storage.foldername(name))[1])
  );
