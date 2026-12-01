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
  free_shipping_threshold numeric(10,2) not null default 60.00,
  primary_color text not null default '#C9A962',
  secondary_color text not null default '#18181B',
  background_color text not null default '#FAF7F2',
  store_address text not null default 'Av. Principal de Sabana Grande, Centro Comercial Yunzan, Local 12, Caracas, Venezuela',
  store_lat double precision not null default 10.4959,
  store_lng double precision not null default -66.8781,
  store_hours text not null default 'Lunes a Sábado: 9:00 AM – 6:30 PM',
  flash_sale_end timestamptz not null default (now() + interval '48 hours'),
  updated_at timestamptz not null default now()
);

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
  customer_phone text not null,
  customer_address text not null,
  customer_notes text not null default '',
  internal_notes text not null default '',
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(10,2) not null,
  shipping_cost numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  status text not null default 'Recibido' check (status in ('Recibido', 'Confirmado', 'Preparando', 'Enviado', 'Entregado', 'Cancelado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_code on public.orders(order_code);
create index if not exists idx_orders_customer on public.orders(customer_user_id);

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

-- RPC segura para crear pedido desde el checkout y generar código YZ-XXXXX
create or replace function public.place_store_order(
  p_customer_name text,
  p_customer_phone text,
  p_customer_address text,
  p_customer_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seq bigint;
  v_code text;
  v_partner text := 'smith solutions';
  v_subtotal numeric(10,2) := 0;
  v_shipping numeric(10,2) := 0;
  v_threshold numeric(10,2) := 60;
  v_base_ship numeric(10,2) := 5;
  v_total numeric(10,2) := 0;
  v_item jsonb;
  v_prod record;
  v_unit_price numeric(10,2);
  v_qty integer;
  v_clean_items jsonb := '[]'::jsonb;
begin
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'El carrito está vacío';
  end if;

  select shipping_cost, free_shipping_threshold, coalesce(nullif(trim(partner_code), ''), 'smith solutions')
    into v_base_ship, v_threshold, v_partner
    from public.store_settings where id = 1;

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

  if v_subtotal >= v_threshold then
    v_shipping := 0;
  else
    v_shipping := v_base_ship;
  end if;

  v_total := v_subtotal + v_shipping;
  v_seq := nextval('public.order_code_seq');
  v_code := 'YZ-' || lpad(v_seq::text, 5, '0');

  insert into public.orders (
    order_code, partner_code, order_source, customer_user_id, customer_name, customer_phone,
    customer_address, customer_notes, items, subtotal, shipping_cost, total, status
  ) values (
    v_code, v_partner, 'Web Oficial', auth.uid(), trim(p_customer_name), trim(p_customer_phone),
    trim(p_customer_address), coalesce(trim(p_customer_notes), ''),
    v_clean_items, v_subtotal, v_shipping, v_total, 'Recibido'
  );

  return jsonb_build_object(
    'order_code', v_code,
    'partner_code', v_partner,
    'order_source', 'Web Oficial',
    'subtotal', v_subtotal,
    'shipping_cost', v_shipping,
    'total', v_total,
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
