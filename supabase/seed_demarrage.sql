-- =====================================================================
-- OPTIONNEL – Catégories de départ pour un restaurant.
-- Ce ne sont pas des données fictives de stock : uniquement des
-- catégories usuelles que vous pouvez modifier ou supprimer.
-- =====================================================================
insert into public.categories (name, description, color) values
  ('Viandes & volailles', 'Bœuf, agneau, poulet…', '#7f1d1d'),
  ('Poissons & fruits de mer', null, '#1e3a8a'),
  ('Fruits & légumes', null, '#15803d'),
  ('Produits laitiers', 'Lait, crème, fromages, beurre', '#a16207'),
  ('Épicerie sèche', 'Riz, pâtes, farine, épices', '#78350f'),
  ('Boissons', null, '#0e7490'),
  ('Emballages & consommables', null, '#4b5563'),
  ('Produits d''entretien', null, '#6b21a8')
on conflict (name) do nothing;

-- Premier administrateur : après avoir créé votre compte, exécutez
-- update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'VOTRE_EMAIL');
