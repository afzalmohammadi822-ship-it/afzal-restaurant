-- =====================================================================
-- AFZAL RESTAURANT – Inventaire physique (V1.6)
-- À exécuter après 0006_parametres.sql (SQL Editor > New query > Run)
-- Idempotent : peut être relancé sans risque.
--
-- Principe :
--  1. On ouvre un inventaire (tous les produits actifs, ou une catégorie).
--  2. On saisit les quantités comptées. Au moment de la saisie, le stock
--     théorique du produit est mémorisé : l'écart = compté − théorique.
--     Les entrées / sorties faites pendant l'inventaire restent donc justes.
--  3. À la validation, chaque écart devient un mouvement « ajustement »
--     (motif « Inventaire »), en une seule transaction. Les produits non
--     comptés ne sont pas modifiés.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table if not exists public.inventories (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(trim(name)) between 1 and 120),
  status        text not null default 'en_cours' check (status in ('en_cours', 'valide', 'annule')),
  category_id   uuid references public.categories(id) on delete set null,
  note          text,
  created_by    uuid references auth.users(id) default auth.uid(),
  created_at    timestamptz not null default now(),
  closed_by     uuid references auth.users(id),
  closed_at     timestamptz,
  updated_at    timestamptz not null default now()
);
create index if not exists inventories_created_idx on public.inventories(created_at desc);
-- Un seul inventaire en cours à la fois
create unique index if not exists inventories_one_open_idx on public.inventories(status) where status = 'en_cours';

create table if not exists public.inventory_lines (
  id            uuid primary key default gen_random_uuid(),
  inventory_id  uuid not null references public.inventories(id) on delete cascade,
  product_id    uuid not null references public.products(id) on delete restrict,
  expected_qty  numeric(12,3) not null,          -- stock théorique (à l'ouverture, puis au moment du comptage)
  counted_qty   numeric(12,3) check (counted_qty is null or counted_qty >= 0),
  unit_cost     numeric(12,2) not null default 0, -- coût moyen au moment du comptage (valorisation de l'écart)
  note          text,
  counted_by    uuid references auth.users(id),
  counted_at    timestamptz,
  movement_id   uuid references public.stock_movements(id),
  unique (inventory_id, product_id)
);
create index if not exists inventory_lines_inventory_idx on public.inventory_lines(inventory_id);

-- ---------------------------------------------------------------------
-- 2. Saisie d'un comptage : mémorise le stock théorique du moment
-- ---------------------------------------------------------------------
create or replace function public.inventory_line_counted()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  st text;
  p  record;
begin
  select status into st from public.inventories where id = new.inventory_id;
  if st is distinct from 'en_cours' then
    raise exception 'Cet inventaire est clôturé : il ne peut plus être modifié.' using errcode = 'P0001';
  end if;
  new.note := nullif(trim(new.note), '');
  if new.counted_qty is distinct from old.counted_qty then
    if new.counted_qty is null then
      new.counted_by := null; new.counted_at := null;
    else
      select quantity, unit_cost into p from public.products where id = new.product_id;
      new.expected_qty := p.quantity;
      new.unit_cost    := p.unit_cost;
      new.counted_by   := auth.uid();
      new.counted_at   := now();
    end if;
  end if;
  return new;
end $$;

drop trigger if exists inventory_lines_counted on public.inventory_lines;
create trigger inventory_lines_counted before update on public.inventory_lines
  for each row execute function public.inventory_line_counted();

-- ---------------------------------------------------------------------
-- 3. Ouvrir un inventaire
-- ---------------------------------------------------------------------
create or replace function public.start_inventory(p_name text, p_category_id uuid default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  n    int;
begin
  if not public.can_write() then
    raise exception 'Vous n''avez pas les droits nécessaires pour cette action.' using errcode = '42501';
  end if;
  if exists (select 1 from public.inventories where status = 'en_cours') then
    raise exception 'Un inventaire est déjà en cours : validez-le ou annulez-le d''abord.' using errcode = 'P0001';
  end if;
  if nullif(trim(p_name), '') is null then
    raise exception 'Donnez un nom à l''inventaire.' using errcode = '22023';
  end if;

  insert into public.inventories (name, category_id, note, created_by)
  values (trim(p_name), p_category_id, nullif(trim(p_note), ''), auth.uid())
  returning id into v_id;

  insert into public.inventory_lines (inventory_id, product_id, expected_qty, unit_cost)
  select v_id, p.id, p.quantity, p.unit_cost
    from public.products p
   where p.is_active and (p_category_id is null or p.category_id = p_category_id);
  get diagnostics n = row_count;

  if n = 0 then
    raise exception 'Aucun produit actif à inventorier%.', case when p_category_id is not null then ' dans cette catégorie' else '' end
      using errcode = '22023';
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 4. Valider : écarts → mouvements « ajustement », en une transaction
-- ---------------------------------------------------------------------
create or replace function public.validate_inventory(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  inv     record;
  l       record;
  cur     numeric(12,3);
  delta   numeric(12,3);
  v_mid   uuid;
  v_batch uuid := gen_random_uuid();
  n_adj   int := 0;
  v_gain  numeric := 0;
  v_loss  numeric := 0;
begin
  if not public.can_write() then
    raise exception 'Vous n''avez pas les droits nécessaires pour cette action.' using errcode = '42501';
  end if;
  select * into inv from public.inventories where id = p_id for update;
  if not found then raise exception 'Inventaire introuvable.' using errcode = 'P0002'; end if;
  if inv.status <> 'en_cours' then
    raise exception 'Cet inventaire est déjà clôturé.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.inventory_lines where inventory_id = p_id and counted_qty is not null) then
    raise exception 'Aucun produit compté : saisissez au moins une quantité avant de valider.' using errcode = '22023';
  end if;

  for l in
    select il.*, p.name from public.inventory_lines il join public.products p on p.id = il.product_id
     where il.inventory_id = p_id and il.counted_qty is not null
     order by p.name
  loop
    delta := l.counted_qty - l.expected_qty;
    if delta = 0 then continue; end if;
    -- Le stock a pu bouger depuis le comptage : on applique l'écart au stock
    -- actuel, sans descendre sous zéro.
    select quantity into cur from public.products where id = l.product_id for update;
    if cur + delta < 0 then delta := -cur; end if;
    if delta = 0 then continue; end if;

    insert into public.stock_movements (product_id, type, quantity, unit_cost, reason, reference, note, batch_id, created_by)
    values (l.product_id, 'ajustement', delta, l.unit_cost, 'Inventaire', inv.name,
            concat_ws(' – ', 'Compté ' || trim_scale(l.counted_qty) || ', théorique ' || trim_scale(l.expected_qty), l.note),
            v_batch, auth.uid())
    returning id into v_mid;

    update public.inventory_lines set movement_id = v_mid where id = l.id;
    n_adj := n_adj + 1;
    if delta > 0 then v_gain := v_gain + delta * l.unit_cost; else v_loss := v_loss - delta * l.unit_cost; end if;
  end loop;

  update public.inventories set status = 'valide', closed_by = auth.uid(), closed_at = now() where id = p_id;
  return jsonb_build_object('adjustments', n_adj, 'gain_value', v_gain, 'loss_value', v_loss, 'batch_id', v_batch);
end $$;

-- ---------------------------------------------------------------------
-- 5. Annuler (aucun stock modifié)
-- ---------------------------------------------------------------------
create or replace function public.cancel_inventory(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_write() then
    raise exception 'Vous n''avez pas les droits nécessaires pour cette action.' using errcode = '42501';
  end if;
  update public.inventories set status = 'annule', closed_by = auth.uid(), closed_at = now()
   where id = p_id and status = 'en_cours';
  if not found then raise exception 'Cet inventaire n''est pas en cours.' using errcode = 'P0001'; end if;
end $$;

-- ---------------------------------------------------------------------
-- 6. Les ajustements ne passent que par un inventaire validé
--    (traçabilité : chaque correction de stock a un comptage derrière elle)
-- ---------------------------------------------------------------------
drop policy if exists stock_movements_insert on public.stock_movements;
create policy stock_movements_insert on public.stock_movements for insert to authenticated
  with check (public.can_write() and created_by = auth.uid() and type in ('entree', 'sortie'));

-- ---------------------------------------------------------------------
-- 7. Droits, historique, horodatage
-- ---------------------------------------------------------------------
alter table public.inventories     enable row level security;
alter table public.inventory_lines enable row level security;

drop policy if exists inventories_select on public.inventories;
create policy inventories_select on public.inventories for select to authenticated using (true);
drop policy if exists inventory_lines_select on public.inventory_lines;
create policy inventory_lines_select on public.inventory_lines for select to authenticated using (true);
drop policy if exists inventory_lines_update on public.inventory_lines;
create policy inventory_lines_update on public.inventory_lines for update to authenticated
  using (public.can_write()) with check (public.can_write());

-- Création / validation / annulation uniquement par les fonctions ci-dessus ;
-- seuls la quantité comptée et la remarque d'une ligne se modifient directement.
revoke all on public.inventories, public.inventory_lines from anon, authenticated;
grant select on public.inventories, public.inventory_lines to authenticated;
grant update (counted_qty, note) on public.inventory_lines to authenticated;

revoke execute on function public.start_inventory(text, uuid, text), public.validate_inventory(uuid), public.cancel_inventory(uuid) from public, anon;
grant execute on function public.start_inventory(text, uuid, text), public.validate_inventory(uuid), public.cancel_inventory(uuid) to authenticated;

drop trigger if exists inventories_audit on public.inventories;
create trigger inventories_audit after insert or update or delete on public.inventories
  for each row execute function public.log_changes();
drop trigger if exists inventories_touch on public.inventories;
create trigger inventories_touch before update on public.inventories
  for each row execute function public.touch_updated_at();

-- Temps réel : plusieurs personnes peuvent compter en même temps
do $$
begin
  alter publication supabase_realtime add table public.inventory_lines;
exception when duplicate_object or undefined_object then null;
end $$;
