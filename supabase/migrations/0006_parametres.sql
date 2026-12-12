-- =====================================================================
-- AFZAL RESTAURANT – Module Paramètres (V1.5)
-- À exécuter après 0005_rapports.sql (SQL Editor > New query > Run)
-- Idempotent : peut être relancé sans risque.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Profils : email visible par l'équipe, rôle par défaut « lecteur »
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists email text;

update public.profiles p set email = u.email
  from auth.users u where u.id = p.id and p.email is distinct from u.email;

-- Sécurité : un nouveau compte ne peut que consulter tant qu'un
-- administrateur ne lui a pas attribué un rôle.
alter table public.profiles alter column role set default 'lecteur';

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), new.email), new.email, 'lecteur')
  on conflict (id) do nothing;
  return new;
end $$;

-- Garde l'email du profil aligné sur celui du compte
create or replace function public.sync_profile_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id and email is distinct from new.email;
  return new;
end $$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- Seuls le nom et le rôle sont modifiables depuis l'application
-- (la RLS décide ensuite qui peut modifier quoi).
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, role) on public.profiles to authenticated;

-- Le nom ne peut pas être vide
create or replace function public.validate_profile()
returns trigger language plpgsql as $$
begin
  new.full_name := nullif(trim(new.full_name), '');
  if new.full_name is null then
    raise exception 'Le nom ne peut pas être vide.' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists profiles_validate on public.profiles;
create trigger profiles_validate before update of full_name on public.profiles
  for each row execute function public.validate_profile();

-- L'établissement garde toujours au moins un administrateur
create or replace function public.protect_last_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    perform 1 from public.profiles where role = 'admin' for update;
    if not exists (select 1 from public.profiles where role = 'admin' and id <> old.id) then
      raise exception 'Impossible : il doit rester au moins un administrateur.' using errcode = 'P0001';
    end if;
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists profiles_protect_last_admin on public.profiles;
create trigger profiles_protect_last_admin before update of role or delete on public.profiles
  for each row execute function public.protect_last_admin();

-- ---------------------------------------------------------------------
-- 2. Paramètres : motifs de sortie modifiables
-- ---------------------------------------------------------------------
insert into public.settings (key, value) values
  ('exit_reasons', '["Consommation cuisine", "Repas du personnel", "Perte", "Casse", "Produit périmé", "Transfert", "Autre"]')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 3. Enregistrement validé des paramètres (administrateur uniquement)
--    Tout est enregistré ou rien (une seule transaction).
-- ---------------------------------------------------------------------
create or replace function public.save_settings(p_values jsonb)
returns void language plpgsql security invoker set search_path = public as $$
declare
  k   text;
  v   jsonb;
  n   numeric;
  arr text[];
begin
  if not public.is_admin() then
    raise exception 'Seul un administrateur peut modifier les paramètres.' using errcode = '42501';
  end if;
  if p_values is null or jsonb_typeof(p_values) <> 'object' then
    raise exception 'Paramètres invalides.' using errcode = '22023';
  end if;

  for k, v in select * from jsonb_each(p_values) loop
    case k
      when 'restaurant_name' then
        if jsonb_typeof(v) <> 'string' or length(trim(v #>> '{}')) not between 1 and 80 then
          raise exception 'Le nom de l''établissement doit contenir entre 1 et 80 caractères.' using errcode = '22023';
        end if;
        v := to_jsonb(trim(v #>> '{}'));

      when 'currency' then
        if jsonb_typeof(v) <> 'string' or upper(trim(v #>> '{}')) !~ '^[A-Z]{3}$' then
          raise exception 'La devise doit être un code à 3 lettres (ex. MAD, EUR).' using errcode = '22023';
        end if;
        v := to_jsonb(upper(trim(v #>> '{}')));

      when 'timezone' then
        if jsonb_typeof(v) <> 'string' or not exists (select 1 from pg_timezone_names where name = v #>> '{}') then
          raise exception 'Fuseau horaire inconnu : %.', v #>> '{}' using errcode = '22023';
        end if;

      when 'default_low_stock_threshold', 'alert_horizon_days', 'consumption_window_days', 'reorder_target_factor' then
        if jsonb_typeof(v) <> 'number' then
          raise exception 'Valeur numérique attendue pour %.', k using errcode = '22023';
        end if;
        n := (v #>> '{}')::numeric;
        if (k = 'default_low_stock_threshold' and (n < 0 or n > 100000))
          or (k = 'alert_horizon_days' and (n < 0 or n > 60 or n <> trunc(n)))
          or (k = 'consumption_window_days' and (n < 7 or n > 365 or n <> trunc(n)))
          or (k = 'reorder_target_factor' and (n < 1 or n > 10)) then
          raise exception 'Valeur hors limites pour % : %.', k, n using errcode = '22023';
        end if;

      when 'exit_reasons', 'loss_reasons' then
        if jsonb_typeof(v) <> 'array' or exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'string') then
          raise exception 'Liste de motifs invalide.' using errcode = '22023';
        end if;
        select coalesce(array_agg(distinct_r order by first_pos), '{}') into arr from (
          select trim(e) as distinct_r, min(pos) as first_pos
            from jsonb_array_elements_text(v) with ordinality as t(e, pos)
           where trim(e) <> ''
           group by trim(e)
        ) s;
        if k = 'exit_reasons' and cardinality(arr) = 0 then
          raise exception 'Il faut au moins un motif de sortie.' using errcode = '22023';
        end if;
        if exists (select 1 from unnest(arr) r where length(r) > 60) then
          raise exception 'Un motif ne peut pas dépasser 60 caractères.' using errcode = '22023';
        end if;
        v := to_jsonb(arr);

      else
        raise exception 'Paramètre inconnu : %.', k using errcode = '22023';
    end case;

    insert into public.settings (key, value) values (k, v)
      on conflict (key) do update set value = excluded.value
      where public.settings.value is distinct from excluded.value;
  end loop;
end $$;

revoke execute on function public.save_settings(jsonb) from public, anon;
grant execute on function public.save_settings(jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Historique : lecture seule, même pour un administrateur
--    (alimenté uniquement par les triggers, en security definer)
-- ---------------------------------------------------------------------
revoke insert, update, delete, truncate on public.audit_log from anon, authenticated;
create index if not exists audit_log_changed_at_idx on public.audit_log(changed_at desc);
create index if not exists audit_log_changed_by_idx on public.audit_log(changed_by, changed_at desc);
