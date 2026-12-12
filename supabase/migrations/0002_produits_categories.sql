-- =====================================================================
-- AFZAL RESTAURANT – V1.1 : module Produits & Catégories
-- À exécuter APRÈS 0001_schema_initial.sql
-- =====================================================================

-- Création d'un produit avec son stock initial, en une seule transaction.
-- Le stock initial est enregistré comme un mouvement d'entrée (traçabilité).
-- SECURITY INVOKER : les règles RLS de l'utilisateur s'appliquent.
create or replace function public.create_product(
  p_name          text,
  p_sku           text default null,
  p_category_id   uuid default null,
  p_supplier_id   uuid default null,
  p_unit          text default 'unité',
  p_unit_cost     numeric default 0,
  p_min_threshold numeric default 0,
  p_initial_qty   numeric default 0
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  new_id uuid;
begin
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Le nom du produit est obligatoire';
  end if;
  if p_initial_qty < 0 then
    raise exception 'Le stock initial ne peut pas être négatif';
  end if;

  insert into public.products (name, sku, category_id, supplier_id, unit, unit_cost, min_threshold)
  values (trim(p_name), nullif(trim(p_sku), ''), p_category_id, p_supplier_id,
          coalesce(nullif(trim(p_unit), ''), 'unité'), coalesce(p_unit_cost, 0), coalesce(p_min_threshold, 0))
  returning id into new_id;

  if p_initial_qty > 0 then
    insert into public.stock_movements (product_id, type, quantity, unit_cost, supplier_id, reason)
    values (new_id, 'entree', p_initial_qty, p_unit_cost, p_supplier_id, 'Stock initial');
  end if;

  return new_id;
end $$;

grant execute on function public.create_product(text, text, uuid, uuid, text, numeric, numeric, numeric) to authenticated;

-- Index pour le tri / la recherche par nom
create index if not exists products_name_idx on public.products (lower(name));
