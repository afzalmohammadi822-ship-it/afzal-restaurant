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
