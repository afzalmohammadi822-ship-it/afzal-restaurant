-- =====================================================================
-- AFZAL RESTAURANT – V1.2 : Fournisseurs, Entrées et Sorties de stock
-- À exécuter APRÈS 0002_produits_categories.sql
-- =====================================================================

-- Regroupement des lignes d'une même opération (un bon de livraison = plusieurs produits)
alter table public.stock_movements add column if not exists batch_id uuid;
alter table public.stock_movements add column if not exists note text;
create index if not exists stock_movements_batch_idx on public.stock_movements(batch_id);
create index if not exists stock_movements_type_created_idx on public.stock_movements(type, created_at desc);

-- Un fournisseur ayant des mouvements ne peut pas être supprimé (les mouvements sont immuables) :
-- il doit être désactivé.
alter table public.stock_movements drop constraint if exists stock_movements_supplier_id_fkey;
alter table public.stock_movements
  add constraint stock_movements_supplier_id_fkey
  foreign key (supplier_id) references public.suppliers(id) on delete restrict;

-- ---------------------------------------------------------------------
-- Application d'un mouvement (remplace la version 0001)
--  * Entrée : coût unitaire du produit recalculé au COÛT MOYEN PONDÉRÉ (CMUP)
--  * Sortie : valorisée au coût moyen du moment (unit_cost mémorisé sur le mouvement)
--  * Messages d'erreur avec le nom du produit
-- ---------------------------------------------------------------------
create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p          record;
  delta      numeric(12,3);
  new_cost   numeric(12,2);
begin
  select id, name, unit, quantity, unit_cost, is_active into p
    from public.products where id = new.product_id for update;

  if not found then
    raise exception 'Produit introuvable';
  end if;

  if new.type = 'entree' then
    if new.quantity <= 0 then raise exception 'La quantité d''une entrée doit être positive (%).', p.name; end if;
    if new.unit_cost is not null and new.unit_cost < 0 then raise exception 'Le coût unitaire ne peut pas être négatif (%).', p.name; end if;
    delta := new.quantity;
    if new.unit_cost is null then
      new.unit_cost := p.unit_cost;
    end if;
    new_cost := case when p.quantity > 0
                     then round((p.quantity * p.unit_cost + new.quantity * new.unit_cost) / (p.quantity + new.quantity), 2)
                     else new.unit_cost end;
  elsif new.type = 'sortie' then
    if new.quantity <= 0 then raise exception 'La quantité d''une sortie doit être positive (%).', p.name; end if;
    delta := -new.quantity;
    new.unit_cost := p.unit_cost;
    new_cost := p.unit_cost;
  else -- ajustement : quantité signée, coût inchangé
    delta := new.quantity;
    if new.unit_cost is null then new.unit_cost := p.unit_cost; end if;
    new_cost := p.unit_cost;
  end if;

  if p.quantity + delta < 0 then
    raise exception 'Stock insuffisant pour « % » : disponible % %, demandé % %.',
      p.name, trim_scale(p.quantity), p.unit, trim_scale(abs(delta)), p.unit;
  end if;

  new.quantity_before := p.quantity;
  new.quantity_after  := p.quantity + delta;

  update public.products
     set quantity = p.quantity + delta,
         unit_cost = new_cost
   where id = new.product_id;

  return new;
end $$;

-- ---------------------------------------------------------------------
-- Enregistrement atomique d'une opération multi-lignes.
-- p_lines : [{ "product_id": uuid, "quantity": number, "unit_cost": number|null }, …]
-- Toutes les lignes passent, ou aucune.
-- ---------------------------------------------------------------------
create or replace function public.record_stock_operation(
  p_type        text,
  p_lines       jsonb,
  p_supplier_id uuid default null,
  p_reference   text default null,
  p_reason      text default null,
  p_note        text default null
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_batch uuid := gen_random_uuid();
  v_line  jsonb;
begin
  if p_type not in ('entree', 'sortie') then
    raise exception 'Type d''opération invalide';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'Ajoutez au moins un produit.';
  end if;
  if p_type = 'sortie' and coalesce(trim(p_reason), '') = '' then
    raise exception 'Le motif de la sortie est obligatoire.';
  end if;
  if (select count(*) from jsonb_array_elements(p_lines)) <>
     (select count(distinct value->>'product_id') from jsonb_array_elements(p_lines)) then
    raise exception 'Un même produit apparaît sur plusieurs lignes.';
  end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    insert into public.stock_movements
      (product_id, type, quantity, unit_cost, supplier_id, reference, reason, note, batch_id)
    values (
      (v_line->>'product_id')::uuid,
      p_type,
      (v_line->>'quantity')::numeric,
      case when p_type = 'entree' then nullif(v_line->>'unit_cost', '')::numeric end,
      case when p_type = 'entree' then p_supplier_id end,
      nullif(trim(p_reference), ''),
      coalesce(nullif(trim(p_reason), ''), case when p_type = 'entree' then 'Réception' end),
      nullif(trim(p_note), ''),
      v_batch
    );
  end loop;

  return v_batch;
end $$;

grant execute on function public.record_stock_operation(text, jsonb, uuid, text, text, text) to authenticated;
