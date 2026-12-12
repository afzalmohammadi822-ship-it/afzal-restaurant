-- =====================================================================
-- AFZAL RESTAURANT – V1.4 : Rapports
-- À exécuter APRÈS 0004_alertes.sql
-- =====================================================================

insert into public.settings (key, value) values
  ('timezone', '"Africa/Casablanca"'),                              -- fuseau pour le découpage par jour
  ('loss_reasons', '["Perte", "Casse", "Produit périmé"]')          -- motifs comptés comme pertes
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Rapport d'une période [p_from ; p_to] (dates incluses, fuseau de l'établissement).
-- Toutes les valeurs sont en monnaie (quantité × coût unitaire mémorisé sur le mouvement).
-- ---------------------------------------------------------------------
create or replace function public.report_period(p_from date, p_to date)
returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  tz       text  := coalesce((select value #>> '{}' from public.settings where key = 'timezone'), 'Africa/Casablanca');
  losses   text[] := coalesce((select array(select jsonb_array_elements_text(value)) from public.settings where key = 'loss_reasons'),
                              array['Perte', 'Casse', 'Produit périmé']);
  t_from   timestamptz;
  t_to     timestamptz;
  result   jsonb;
begin
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Période invalide';
  end if;
  if p_to - p_from > 366 then
    raise exception 'La période ne peut pas dépasser un an';
  end if;
  t_from := p_from::timestamp at time zone tz;
  t_to   := (p_to + 1)::timestamp at time zone tz;

  with m as (
    select sm.*, (sm.quantity * coalesce(sm.unit_cost, 0)) as value,
           (sm.created_at at time zone tz)::date as day
      from public.stock_movements sm
     where sm.created_at >= t_from and sm.created_at < t_to
       and sm.type in ('entree', 'sortie')
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to, 'timezone', tz, 'loss_reasons', to_jsonb(losses),

    'totals', (select jsonb_build_object(
        'entrees_value', coalesce(sum(value) filter (where type = 'entree' and coalesce(reason, '') <> 'Stock initial'), 0),
        'initial_value', coalesce(sum(value) filter (where type = 'entree' and reason = 'Stock initial'), 0),
        'sorties_value', coalesce(sum(value) filter (where type = 'sortie'), 0),
        'pertes_value',  coalesce(sum(value) filter (where type = 'sortie' and reason = any(losses)), 0),
        'entrees_ops',   count(distinct coalesce(batch_id, id)) filter (where type = 'entree' and coalesce(reason, '') <> 'Stock initial'),
        'sorties_ops',   count(distinct coalesce(batch_id, id)) filter (where type = 'sortie')
      ) from m),

    'stock_value', (select coalesce(sum(quantity * unit_cost), 0) from public.products where is_active),

    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'entrees', coalesce(x.e, 0), 'sorties', coalesce(x.s, 0)) order by d.day), '[]')
        from (select generate_series(p_from, p_to, interval '1 day')::date as day) d
        left join (select day,
                          sum(value) filter (where type = 'entree' and coalesce(reason, '') <> 'Stock initial') e,
                          sum(value) filter (where type = 'sortie') s
                     from m group by day) x on x.day = d.day),

    'by_category', (select coalesce(jsonb_agg(r order by r.value desc), '[]') from (
        select coalesce(c.name, 'Sans catégorie') as name, c.color, sum(m.value) as value, count(*) as lines
          from m join public.products p on p.id = m.product_id
          left join public.categories c on c.id = p.category_id
         where m.type = 'sortie'
         group by c.name, c.color) r),

    'by_reason', (select coalesce(jsonb_agg(r order by r.value desc), '[]') from (
        select coalesce(reason, 'Non précisé') as name, sum(value) as value, count(*) as lines,
               coalesce(reason, '') = any(losses) as is_loss
          from m where type = 'sortie' group by reason) r),

    'top_products', (select coalesce(jsonb_agg(r order by r.value desc), '[]') from (
        select p.id, p.name, p.unit, coalesce(c.name, 'Sans catégorie') as category,
               sum(m.quantity) as quantity, sum(m.value) as value,
               sum(m.value) filter (where m.reason = any(losses)) as loss_value
          from m join public.products p on p.id = m.product_id
          left join public.categories c on c.id = p.category_id
         where m.type = 'sortie'
         group by p.id, p.name, p.unit, c.name
         order by sum(m.value) desc
         limit 15) r),

    'by_supplier', (select coalesce(jsonb_agg(r order by r.value desc), '[]') from (
        select coalesce(s.name, 'Non précisé') as name, sum(m.value) as value,
               count(distinct coalesce(m.batch_id, m.id)) as deliveries, count(*) as lines
          from m left join public.suppliers s on s.id = m.supplier_id
         where m.type = 'entree' and coalesce(m.reason, '') <> 'Stock initial'
         group by s.name) r),

    'stock_by_category', (select coalesce(jsonb_agg(r order by r.value desc), '[]') from (
        select coalesce(c.name, 'Sans catégorie') as name, c.color,
               sum(p.quantity * p.unit_cost) as value, count(*) as products
          from public.products p left join public.categories c on c.id = p.category_id
         where p.is_active
         group by c.name, c.color) r)
  ) into result;

  return result;
end $$;

grant execute on function public.report_period(date, date) to authenticated;
