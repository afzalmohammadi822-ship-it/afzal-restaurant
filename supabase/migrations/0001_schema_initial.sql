-- =====================================================================
-- AFZAL RESTAURANT – Gestion des stocks – Schéma initial (V1)
-- À exécuter dans Supabase : SQL Editor > New query > Run
-- =====================================================================

-- gen_random_uuid() est natif depuis PostgreSQL 13 (aucune extension requise)

-- ---------------------------------------------------------------------
-- Profils utilisateurs (liés à auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  role        text not null default 'gestionnaire'
              check (role in ('admin', 'gestionnaire', 'lecteur')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Crée automatiquement un profil à l'inscription
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Catégories
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  description text,
  color       text default '#14532d',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Fournisseurs
-- ---------------------------------------------------------------------
create table if not exists public.suppliers (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  contact_name text,
  phone        text,
  email        text,
  address      text,
  notes        text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Produits
-- quantity est mise à jour UNIQUEMENT par les mouvements de stock.
-- ---------------------------------------------------------------------
create table if not exists public.products (
  id             uuid primary key default gen_random_uuid(),
  sku            text unique,
  name           text not null,
  category_id    uuid references public.categories(id) on delete set null,
  supplier_id    uuid references public.suppliers(id) on delete set null,
  unit           text not null default 'unité',   -- kg, L, pièce, carton…
  unit_cost      numeric(12,2) not null default 0 check (unit_cost >= 0),
  quantity       numeric(12,3) not null default 0 check (quantity >= 0),
  min_threshold  numeric(12,3) not null default 0 check (min_threshold >= 0),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists products_category_idx on public.products(category_id);
create index if not exists products_supplier_idx on public.products(supplier_id);

-- ---------------------------------------------------------------------
-- Mouvements de stock (entrées / sorties / ajustements)
-- Les mouvements sont immuables : aucune modification ni suppression.
-- ---------------------------------------------------------------------
create table if not exists public.stock_movements (
  id           uuid primary key default gen_random_uuid(),
  product_id   uuid not null references public.products(id) on delete restrict,
  type         text not null check (type in ('entree', 'sortie', 'ajustement')),
  quantity     numeric(12,3) not null check (quantity <> 0),
  unit_cost    numeric(12,2),
  supplier_id  uuid references public.suppliers(id) on delete set null,
  reason       text,           -- ex : consommation cuisine, perte, casse, inventaire
  reference    text,           -- n° de bon de livraison / facture
  quantity_before numeric(12,3),
  quantity_after  numeric(12,3),
  created_by   uuid references auth.users(id) default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists stock_movements_product_idx on public.stock_movements(product_id);
create index if not exists stock_movements_created_idx on public.stock_movements(created_at desc);

-- Application automatique du mouvement sur la quantité du produit
create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  current_qty numeric(12,3);
  delta       numeric(12,3);
begin
  select quantity into current_qty from public.products
   where id = new.product_id for update;

  if not found then
    raise exception 'Produit introuvable';
  end if;

  if new.type = 'entree' then
    if new.quantity <= 0 then raise exception 'La quantité d''une entrée doit être positive'; end if;
    delta := new.quantity;
  elsif new.type = 'sortie' then
    if new.quantity <= 0 then raise exception 'La quantité d''une sortie doit être positive'; end if;
    delta := -new.quantity;
  else -- ajustement : quantité signée
    delta := new.quantity;
  end if;

  if current_qty + delta < 0 then
    raise exception 'Stock insuffisant (disponible : %, demandé : %)', current_qty, abs(delta);
  end if;

  new.quantity_before := current_qty;
  new.quantity_after  := current_qty + delta;

  update public.products
     set quantity  = current_qty + delta,
         unit_cost = case when new.type = 'entree' and new.unit_cost is not null
                          then new.unit_cost else unit_cost end,
         updated_at = now()
   where id = new.product_id;

  return new;
end $$;

drop trigger if exists stock_movements_apply on public.stock_movements;
create trigger stock_movements_apply
  before insert on public.stock_movements
  for each row execute function public.apply_stock_movement();

-- Interdit la modification directe de la quantité (hors trigger de mouvement)
create or replace function public.protect_product_quantity()
returns trigger language plpgsql as $$
begin
  if new.quantity is distinct from old.quantity and pg_trigger_depth() < 2 then
    raise exception 'La quantité ne peut être modifiée que par un mouvement de stock';
  end if;
  return new;
end $$;

drop trigger if exists products_protect_quantity on public.products;
create trigger products_protect_quantity
  before update on public.products
  for each row execute function public.protect_product_quantity();

-- Un produit est créé avec une quantité nulle (le stock initial passe par une entrée)
create or replace function public.force_zero_initial_quantity()
returns trigger language plpgsql as $$
begin
  new.quantity := 0;
  return new;
end $$;

drop trigger if exists products_zero_initial on public.products;
create trigger products_zero_initial
  before insert on public.products
  for each row execute function public.force_zero_initial_quantity();

-- ---------------------------------------------------------------------
-- Paramètres de l'établissement (clé / valeur)
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

insert into public.settings (key, value) values
  ('restaurant_name', '"AFZAL RESTAURANT"'),
  ('currency', '"MAD"'),
  ('default_low_stock_threshold', '5')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Historique des modifications (journal d'audit)
-- ---------------------------------------------------------------------
create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   text,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_data    jsonb,
  new_data    jsonb,
  changed_by  uuid default auth.uid(),
  changed_at  timestamptz not null default now()
);
create index if not exists audit_log_table_idx on public.audit_log(table_name, changed_at desc);

create or replace function public.log_changes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (table_name, record_id, action, old_data, new_data)
  values (
    tg_table_name,
    coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id',
             (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'key'),
    tg_op,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

-- updated_at automatique
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['categories','suppliers','products','stock_movements','settings','profiles'] loop
    execute format('drop trigger if exists %I_audit on public.%I', t, t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I
                    for each row execute function public.log_changes()', t, t);
  end loop;
  foreach t in array array['categories','suppliers','products','settings','profiles'] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I
                    for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Vues pour le tableau de bord
-- ---------------------------------------------------------------------
create or replace view public.product_stock_status
with (security_invoker = true) as
select
  p.*,
  c.name  as category_name,
  s.name  as supplier_name,
  (p.quantity * p.unit_cost)::numeric(14,2) as stock_value,
  case
    when p.quantity <= 0               then 'rupture'
    when p.quantity <= p.min_threshold then 'faible'
    else 'disponible'
  end as status
from public.products p
left join public.categories c on c.id = p.category_id
left join public.suppliers  s on s.id = p.supplier_id
where p.is_active;

create or replace view public.dashboard_stats
with (security_invoker = true) as
select
  count(*)                                         as total_products,
  coalesce(sum(stock_value), 0)::numeric(14,2)     as total_value,
  count(*) filter (where status = 'disponible')    as available_count,
  count(*) filter (where status = 'faible')        as low_count,
  count(*) filter (where status = 'rupture')       as out_count
from public.product_stock_status;

-- Mouvements agrégés par jour (pour le graphique)
create or replace function public.stock_movements_daily(days int default 30)
returns table (day date, entrees numeric, sorties numeric)
language sql stable security invoker set search_path = public as $$
  select d::date as day,
         coalesce(sum(m.quantity) filter (where m.type = 'entree'), 0) as entrees,
         coalesce(sum(m.quantity) filter (where m.type = 'sortie'), 0) as sorties
  from generate_series(current_date - (days - 1), current_date, interval '1 day') d
  left join public.stock_movements m on m.created_at::date = d::date
  group by d
  order by d;
$$;

-- ---------------------------------------------------------------------
-- Sécurité : Row Level Security
-- Seuls les utilisateurs authentifiés accèdent aux données.
-- Les rôles 'lecteur' sont en lecture seule.
-- ---------------------------------------------------------------------
create or replace function public.can_write()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                  where id = auth.uid() and role in ('admin','gestionnaire'));
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

alter table public.profiles        enable row level security;
alter table public.categories      enable row level security;
alter table public.suppliers       enable row level security;
alter table public.products        enable row level security;
alter table public.stock_movements enable row level security;
alter table public.settings        enable row level security;
alter table public.audit_log       enable row level security;

-- Profils
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (true);
drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.is_admin() or id = auth.uid())
  with check (public.is_admin() or (id = auth.uid() and role = public.current_user_role()));

-- Données de référence : lecture pour tous les authentifiés, écriture pour admin/gestionnaire
do $$
declare t text;
begin
  foreach t in array array['categories','suppliers','products'] loop
    execute format('drop policy if exists %I_select on public.%I', t, t);
    execute format('create policy %I_select on public.%I for select to authenticated using (true)', t, t);
    execute format('drop policy if exists %I_insert on public.%I', t, t);
    execute format('create policy %I_insert on public.%I for insert to authenticated with check (public.can_write())', t, t);
    execute format('drop policy if exists %I_update on public.%I', t, t);
    execute format('create policy %I_update on public.%I for update to authenticated using (public.can_write()) with check (public.can_write())', t, t);
    execute format('drop policy if exists %I_delete on public.%I', t, t);
    execute format('create policy %I_delete on public.%I for delete to authenticated using (public.is_admin())', t, t);
  end loop;
end $$;

-- Mouvements : lecture + insertion uniquement (immuables)
drop policy if exists stock_movements_select on public.stock_movements;
create policy stock_movements_select on public.stock_movements for select to authenticated using (true);
drop policy if exists stock_movements_insert on public.stock_movements;
create policy stock_movements_insert on public.stock_movements for insert to authenticated
  with check (public.can_write() and created_by = auth.uid());

-- Paramètres : lecture pour tous, écriture admin
drop policy if exists settings_select on public.settings;
create policy settings_select on public.settings for select to authenticated using (true);
drop policy if exists settings_write on public.settings;
create policy settings_write on public.settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Journal d'audit : lecture seule (alimenté par triggers)
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated using (true);

grant select on public.product_stock_status, public.dashboard_stats to authenticated;
grant execute on function public.stock_movements_daily(int) to authenticated;

-- Temps réel : le tableau de bord se met à jour à chaque mouvement
do $$
begin
  alter publication supabase_realtime add table public.stock_movements;
exception when duplicate_object or undefined_object then null;
end $$;
