// Tests de la base de données AFZAL RESTAURANT.
// Exécute toutes les migrations dans un PostgreSQL embarqué (PGlite), avec
// une émulation minimale de Supabase (rôles, auth.uid()), puis vérifie les
// règles métier et la sécurité (RLS) avec les trois rôles.
//
// Lancer : npm run test:db
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDir = join(root, 'supabase', 'migrations')
const migrations = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()

const ADMIN = '00000000-0000-0000-0000-00000000000a'
const GEST = '00000000-0000-0000-0000-00000000000b'
const LECT = '00000000-0000-0000-0000-00000000000c'
const ADMIN2 = '00000000-0000-0000-0000-00000000000d'

const db = new PGlite()

// --- Émulation Supabase ------------------------------------------------
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  create publication supabase_realtime;
`)

/** Exécute une requête en tant qu'utilisateur connecté (RLS active). */
async function as(uid, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid])
    await tx.exec('set local role authenticated')
    return (await tx.query(sql, params)).rows
  })
}
const su = async (sql, params = []) => (await db.query(sql, params)).rows
const rejects = (p, re) => assert.rejects(p, (e) => { assert.match(e.message, re); return true })

// ------------------------------------------------------------------------
test('les migrations s’appliquent dans l’ordre, puis une seconde fois (idempotence)', async () => {
  for (const f of migrations) await db.exec(readFileSync(join(migrationsDir, f), 'utf8'))
  await db.exec(readFileSync(join(root, 'supabase', 'seed_demarrage.sql'), 'utf8'))
  for (const f of migrations) await db.exec(readFileSync(join(migrationsDir, f), 'utf8'))
  assert.ok(migrations.length >= 6)
})

test('un nouveau compte reçoit un profil « lecteur » avec son email', async () => {
  await su(`insert into auth.users (id, email, raw_user_meta_data) values
    ($1, 'admin@exemple.ma', '{"full_name":"Admin"}'), ($2, 'gest@exemple.ma', '{}'),
    ($3, 'lect@exemple.ma', '{}'), ($4, 'admin2@exemple.ma', '{}')`, [ADMIN, GEST, LECT, ADMIN2])
  const rows = await su(`select id, full_name, email, role from profiles order by email`)
  assert.equal(rows.length, 4)
  assert.ok(rows.every((r) => r.role === 'lecteur'))
  assert.equal(rows.find((r) => r.id === ADMIN).full_name, 'Admin')
  assert.equal(rows.find((r) => r.id === GEST).email, 'gest@exemple.ma')
  // Premier administrateur (commande documentée dans le README)
  await su(`update profiles set role = 'admin' where id = (select id from auth.users where email = 'admin@exemple.ma')`)
  await su(`update profiles set role = 'gestionnaire' where id = $1`, [GEST])
  await su(`update auth.users set email = 'gestion@exemple.ma' where id = $1`, [GEST])
  assert.equal((await su(`select email from profiles where id = $1`, [GEST]))[0].email, 'gestion@exemple.ma')
})

test('visiteur non connecté (clé publique seule) : aucune donnée', async () => {
  const rows = await db.transaction(async (tx) => {
    await tx.exec('set local role anon')
    return (await tx.query('select * from categories')).rows
  })
  assert.equal(rows.length, 0)
  await rejects(db.transaction(async (tx) => { await tx.exec('set local role anon'); await tx.query(`select save_settings('{}')`) }), /administrateur|permission denied/)
})

test('lecteur : consultation seulement', async () => {
  assert.ok((await as(LECT, `select * from categories`)).length >= 8)
  await rejects(as(LECT, `insert into categories (name) values ('Test')`), /row-level security/)
  await rejects(as(LECT, `select save_settings('{"currency":"EUR"}')`), /administrateur/)
  await rejects(as(LECT, `update profiles set role = 'admin' where id = $1`, [LECT]), /row-level security/)
  const r = await as(LECT, `update categories set name = 'X' returning id`)
  assert.equal(r.length, 0, 'aucune ligne modifiée')
})

let riz, lait, fournisseur
test('gestionnaire : produits, entrées (CMUP), sorties atomiques', async () => {
  fournisseur = (await as(GEST, `insert into suppliers (name) values ('Marché central') returning id`))[0].id
  riz = (await as(GEST, `select create_product('Riz', 'RIZ-1', null, $1, 'kg', 10, 5, 20) as id`, [fournisseur]))[0].id
  lait = (await as(GEST, `select create_product('Lait', null, null, null, 'L', 8, 4, 0) as id`))[0].id
  await as(GEST, `select record_stock_operation('entree', $1::jsonb, $2, 'BL-1', null, null)`,
    [JSON.stringify([{ product_id: riz, quantity: 10, unit_cost: 13 }, { product_id: lait, quantity: 12, unit_cost: 8 }]), fournisseur])
  let [p] = await su(`select quantity, unit_cost from products where id = $1`, [riz])
  assert.equal(Number(p.quantity), 30)
  assert.equal(Number(p.unit_cost), 11, 'coût moyen pondéré (20×10 + 10×13) / 30')

  await rejects(as(GEST, `select record_stock_operation('sortie', $1::jsonb, null, null, 'Consommation cuisine', null)`,
    [JSON.stringify([{ product_id: riz, quantity: 5 }, { product_id: lait, quantity: 999 }])]), /Lait/)
  ;[p] = await su(`select quantity from products where id = $1`, [riz])
  assert.equal(Number(p.quantity), 30, 'la sortie entière est annulée')

  await as(GEST, `select record_stock_operation('sortie', $1::jsonb, null, null, 'Casse', null)`,
    [JSON.stringify([{ product_id: lait, quantity: 10 }])])
  await rejects(as(GEST, `update products set quantity = 100 where id = $1`, [riz]), /mouvement/i)
  await rejects(as(GEST, `select record_stock_operation('sortie', $1::jsonb, null, null, null, null)`,
    [JSON.stringify([{ product_id: riz, quantity: 1 }])]), /motif/i)
  const del = await as(GEST, `delete from products where id = $1 returning id`, [riz])
  assert.equal(del.length, 0, 'suppression réservée à l’administrateur')
})

test('gestionnaire : peut modifier son nom, pas son rôle ni son email', async () => {
  await as(GEST, `update profiles set full_name = 'Karim' where id = $1`, [GEST])
  assert.equal((await su(`select full_name from profiles where id = $1`, [GEST]))[0].full_name, 'Karim')
  await rejects(as(GEST, `update profiles set role = 'admin' where id = $1`, [GEST]), /row-level security/)
  await rejects(as(GEST, `update profiles set email = 'x@y.z' where id = $1`, [GEST]), /permission denied/)
  await rejects(as(GEST, `update profiles set full_name = '  ' where id = $1`, [GEST]), /vide/)
  const other = await as(GEST, `update profiles set full_name = 'Pirate' where id = $1 returning id`, [LECT])
  assert.equal(other.length, 0)
  await rejects(as(GEST, `insert into profiles (id, full_name) values (gen_random_uuid(), 'X')`), /permission denied/)
  await rejects(as(GEST, `select save_settings('{"currency":"EUR"}')`), /administrateur/)
})

test('administrateur : paramètres validés, tout ou rien', async () => {
  await as(ADMIN, `select save_settings($1::jsonb)`, [JSON.stringify({
    restaurant_name: '  AFZAL RESTAURANT Casablanca ', currency: 'eur', timezone: 'Europe/Paris',
    alert_horizon_days: 5, consumption_window_days: 14, reorder_target_factor: 1.5,
    default_low_stock_threshold: 3,
    exit_reasons: ['Consommation cuisine', ' Perte ', 'Perte', '', 'Don'], loss_reasons: ['Perte', 'Casse'],
  })])
  const s = Object.fromEntries((await su(`select key, value from settings`)).map((r) => [r.key, r.value]))
  assert.equal(s.restaurant_name, 'AFZAL RESTAURANT Casablanca')
  assert.equal(s.currency, 'EUR')
  assert.deepEqual(s.exit_reasons, ['Consommation cuisine', 'Perte', 'Don'])
  assert.equal(Number((await su(`select setting_numeric('alert_horizon_days', 3) v`))[0].v), 5)

  for (const bad of [{ currency: 'EURO' }, { timezone: 'Mars/Olympus' }, { inconnu: 1 }, { alert_horizon_days: -1 },
    { consumption_window_days: 2 }, { exit_reasons: [] }, { restaurant_name: '' }, { reorder_target_factor: '2' }]) {
    await rejects(as(ADMIN, `select save_settings($1::jsonb)`, [JSON.stringify({ restaurant_name: 'Ne doit pas passer', ...bad })]), /./)
  }
  assert.equal((await su(`select value #>> '{}' v from settings where key = 'restaurant_name'`))[0].v, 'AFZAL RESTAURANT Casablanca')
  await as(ADMIN, `select save_settings($1::jsonb)`, [JSON.stringify({ currency: 'MAD', timezone: 'Africa/Casablanca', alert_horizon_days: 3, consumption_window_days: 30, reorder_target_factor: 2 })])
})

test('administrateur : rôles, et il reste toujours un administrateur', async () => {
  await rejects(as(ADMIN, `update profiles set role = 'gestionnaire' where id = $1`, [ADMIN]), /au moins un administrateur/)
  await rejects(su(`delete from profiles where id = $1`, [ADMIN]), /au moins un administrateur/)
  await as(ADMIN, `update profiles set role = 'admin', full_name = 'Second admin' where id = $1`, [ADMIN2])
  await as(ADMIN, `update profiles set role = 'lecteur' where id = $1`, [ADMIN2])
  await rejects(as(ADMIN, `update profiles set role = 'chef' where id = $1`, [LECT]), /check/)
  // Les comptes se suppriment depuis le tableau de bord Supabase, pas depuis l’application
  await rejects(as(ADMIN, `delete from profiles where id = $1`, [LECT]), /permission denied/)
})

test('historique : chaque modification est tracée avec son auteur', async () => {
  const rows = await as(LECT, `select table_name, action, changed_by from audit_log where table_name in ('settings','profiles') order by id`)
  assert.ok(rows.some((r) => r.table_name === 'settings' && r.action === 'UPDATE' && r.changed_by === ADMIN))
  assert.ok(rows.some((r) => r.table_name === 'profiles' && r.changed_by === GEST))
  for (const sql of [`delete from audit_log`, `update audit_log set action = 'DELETE'`,
    `insert into audit_log (table_name, action) values ('products', 'DELETE')`]) {
    await rejects(as(ADMIN, sql), /permission denied/)
  }
})

test('tableau de bord, alertes et rapports lisibles par tous', async () => {
  const [stats] = await as(LECT, `select * from dashboard_stats`)
  assert.equal(Number(stats.total_products), 2)
  const alerts = await as(LECT, `select name, level from stock_alerts where level is not null`)
  assert.deepEqual(alerts.map((a) => a.name), ['Lait'])
  const [{ r }] = await as(LECT, `select report_period(current_date - 7, current_date) r`)
  assert.equal(Number(r.totals.entrees_value), 10 * 13 + 12 * 8, 'achats hors stock initial')
  assert.equal(Number(r.totals.pertes_value), 80)
})

// ------------------------------------------------------------------------
// Inventaire physique (0007)
// ------------------------------------------------------------------------
const qty = async (id) => Number((await su(`select quantity from products where id = $1`, [id]))[0].quantity)

test('inventaire : ouverture, droits, un seul en cours', async () => {
  await rejects(as(LECT, `select start_inventory('Test')`), /droits/)
  await rejects(as(GEST, `insert into stock_movements (product_id, type, quantity, created_by) values ($1, 'ajustement', 5, $2)`, [riz, GEST]), /row-level security/)
  const [{ id }] = await as(GEST, `select start_inventory('Inventaire de décembre') as id`)
  const lines = await su(`select product_id, expected_qty, counted_qty from inventory_lines where inventory_id = $1`, [id])
  assert.equal(lines.length, 2, 'tous les produits actifs')
  assert.ok(lines.every((l) => l.counted_qty === null))
  await rejects(as(GEST, `select start_inventory('Deuxième')`), /déjà en cours/)
  await rejects(as(LECT, `update inventory_lines set counted_qty = 1 where inventory_id = $1 returning id`, [id]).then((r) => { if (!r.length) throw new Error('row-level security') }), /row-level/)
  await rejects(as(GEST, `update inventory_lines set expected_qty = 0 where inventory_id = $1`, [id]), /permission denied/)
  await rejects(as(GEST, `update inventories set status = 'valide' where id = $1`, [id]), /permission denied/)
  await rejects(as(GEST, `select validate_inventory($1)`, [id]), /Aucun produit compté/)
  await as(GEST, `select cancel_inventory($1)`, [id])
  await rejects(as(GEST, `update inventory_lines set counted_qty = 1 where inventory_id = $1`, [id]), /clôturé/)
})

test('inventaire : écarts appliqués, mouvements pendant le comptage pris en compte', async () => {
  const rizAvant = await qty(riz), laitAvant = await qty(lait) // 30 kg, 2 L
  const [{ id }] = await as(GEST, `select start_inventory('Inventaire complet', null, 'Fin de mois') as id`)
  // Une sortie a lieu AVANT le comptage du riz : le théorique suit
  await as(GEST, `select record_stock_operation('sortie', $1::jsonb, null, null, 'Consommation cuisine', null)`, [JSON.stringify([{ product_id: riz, quantity: 4 }])])
  await as(GEST, `update inventory_lines set counted_qty = 24.5, note = ' sac entamé ' where inventory_id = $1 and product_id = $2`, [id, riz])
  const [l] = await su(`select expected_qty, counted_by, note from inventory_lines where inventory_id = $1 and product_id = $2`, [id, riz])
  assert.equal(Number(l.expected_qty), rizAvant - 4, 'théorique mémorisé au comptage')
  assert.equal(l.counted_by, GEST)
  assert.equal(l.note, 'sac entamé')
  // Une sortie APRÈS le comptage : l'écart reste −1,5 et s'applique au stock actuel
  await as(GEST, `select record_stock_operation('sortie', $1::jsonb, null, null, 'Consommation cuisine', null)`, [JSON.stringify([{ product_id: riz, quantity: 2 }])])
  // Lait non compté : inchangé
  const [{ r }] = await as(GEST, `select validate_inventory($1) as r`, [id])
  assert.equal(r.adjustments, 1)
  assert.equal(await qty(riz), rizAvant - 4 - 2 - 1.5)
  assert.equal(await qty(lait), laitAvant)
  const [m] = await su(`select type, quantity, reason, reference, unit_cost, created_by from stock_movements where type = 'ajustement'`)
  assert.equal(m.reason, 'Inventaire'); assert.equal(m.reference, 'Inventaire complet'); assert.equal(Number(m.quantity), -1.5)
  assert.equal(m.created_by, GEST)
  assert.equal(Number(r.loss_value), 1.5 * Number(m.unit_cost))
  assert.equal((await su(`select status from inventories where id = $1`, [id]))[0].status, 'valide')
  await rejects(as(GEST, `select validate_inventory($1)`, [id]), /déjà clôturé/)
})

test('inventaire par catégorie, surplus et stock jamais négatif', async () => {
  const cat = (await su(`select id from categories where name = 'Produits laitiers'`))[0].id
  await su(`update products set category_id = $1 where id = $2`, [cat, lait])
  const [{ id }] = await as(GEST, `select start_inventory('Laitiers', $1) as id`, [cat])
  assert.equal((await su(`select count(*)::int n from inventory_lines where inventory_id = $1`, [id]))[0].n, 1)
  await as(GEST, `update inventory_lines set counted_qty = 0 where inventory_id = $1`, [id])
  // Tout le lait est consommé après le comptage, puis on valide : pas de stock négatif
  await as(GEST, `select record_stock_operation('sortie', $1::jsonb, null, null, 'Consommation cuisine', null)`, [JSON.stringify([{ product_id: lait, quantity: await qty(lait) }])])
  await as(GEST, `select validate_inventory($1)`, [id])
  assert.equal(await qty(lait), 0)
  // Surplus
  const [{ id: id2 }] = await as(GEST, `select start_inventory('Laitiers bis', $1) as id`, [cat])
  await as(GEST, `update inventory_lines set counted_qty = 6 where inventory_id = $1`, [id2])
  const [{ r }] = await as(GEST, `select validate_inventory($1) as r`, [id2])
  assert.equal(await qty(lait), 6); assert.ok(Number(r.gain_value) > 0)
  await rejects(as(GEST, `select start_inventory('Vide', $1)`, [(await su(`select id from categories where name = 'Boissons'`))[0].id]), /Aucun produit/)
  assert.ok((await su(`select count(*)::int n from audit_log where table_name = 'inventories'`))[0].n >= 4)
})
