-- =====================================================================
-- AFZAL RESTAURANT – V1.3 : Alertes de stock
-- À exécuter APRÈS 0003_fournisseurs_mouvements.sql
-- =====================================================================

-- Paramètres des alertes (modifiables plus tard dans le module Paramètres)
insert into public.settings (key, value) values
  ('alert_horizon_days', '3'),          -- alerte « bientôt en rupture » si moins de N jours de stock
  ('consumption_window_days', '30'),    -- période de calcul de la consommation moyenne
  ('reorder_target_factor', '2')        -- suggestion : réapprovisionner jusqu'à N × le seuil
on conflict (key) do nothing;

create or replace function public.setting_numeric(p_key text, p_default numeric)
returns numeric language sql stable security invoker set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from public.settings where key = p_key), p_default);
$$;

-- ---------------------------------------------------------------------
-- Vue des alertes : un enregistrement par produit actif, avec
--  * consommation moyenne journalière (sorties « consommation » sur la période)
--  * nombre de jours de stock restants estimé
--  * niveau d'alerte : rupture / faible / bientot / null
--  * quantité suggérée à commander
-- ---------------------------------------------------------------------
create or replace view public.stock_alerts
with (security_invoker = true) as
with cfg as (
  select public.setting_numeric('alert_horizon_days', 3)       as horizon,
         public.setting_numeric('consumption_window_days', 30) as window_days,
         public.setting_numeric('reorder_target_factor', 2)    as factor
),
consumption as (
  select m.product_id, sum(m.quantity) as qty_out, max(m.created_at) as last_out
    from public.stock_movements m, cfg
   where m.type = 'sortie'
     and m.created_at >= now() - make_interval(days => cfg.window_days::int)
   group by m.product_id
),
last_in as (
  select product_id, max(created_at) as last_in
    from public.stock_movements where type = 'entree' group by product_id
)
select
  p.id, p.name, p.sku, p.unit, p.quantity, p.min_threshold, p.unit_cost,
  p.category_id, c.name as category_name, c.color as category_color,
  p.supplier_id, s.name as supplier_name, s.phone as supplier_phone,
  round(coalesce(co.qty_out, 0) / cfg.window_days, 3)                       as avg_daily_out,
  case when coalesce(co.qty_out, 0) > 0
       then round(p.quantity / (co.qty_out / cfg.window_days), 1) end       as days_left,
  co.last_out, li.last_in,
  case
    when p.quantity <= 0               then 'rupture'
    when p.quantity <= p.min_threshold then 'faible'
    when coalesce(co.qty_out, 0) > 0
         and p.quantity / (co.qty_out / cfg.window_days) <= cfg.horizon then 'bientot'
  end as level,
  greatest(
    -- au moins de quoi revenir à N × le seuil…
    p.min_threshold * cfg.factor - p.quantity,
    -- … et au moins de quoi couvrir l'horizon d'alerte au rythme actuel
    ceil(coalesce(co.qty_out, 0) / cfg.window_days * cfg.horizon * cfg.factor) - p.quantity,
    0
  )::numeric(12,3) as suggested_qty
from public.products p
cross join cfg
left join consumption co on co.product_id = p.id
left join last_in li     on li.product_id = p.id
left join public.categories c on c.id = p.category_id
left join public.suppliers  s on s.id = p.supplier_id
where p.is_active;

grant select on public.stock_alerts to authenticated;
grant execute on function public.setting_numeric(text, numeric) to authenticated;
