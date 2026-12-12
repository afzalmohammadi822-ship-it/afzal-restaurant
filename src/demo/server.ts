// =====================================================================
// MODE DÉMONSTRATION UNIQUEMENT (build `npm run build:demo`).
// La vraie base (toutes les migrations SQL) tourne dans le navigateur
// grâce à PGlite. Ce fichier imite le sous-ensemble de PostgREST et de
// Supabase Auth utilisé par l'application. Aucune donnée ne sort du
// navigateur ; tout est remis à zéro au rechargement.
// =====================================================================
import { PGlite, type Transaction } from '@electric-sql/pglite'
import { seedDemo, DEMO_USER } from './seed'

const migrations = import.meta.glob('../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const starter = import.meta.glob('../../supabase/seed_demarrage.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

let dbPromise: Promise<PGlite> | null = null
let currentUser: string | null = DEMO_USER.id

/**
 * Image du système de fichiers Postgres. Dans la démonstration publiée, elle est
 * livrée dans un module WebAssembly (section personnalisée « pglite.data »,
 * voir scripts/demo-pack.mjs) ; sinon PGlite charge son fichier habituel.
 */
async function loadFsBundle(): Promise<Blob | undefined> {
  if (!import.meta.env.PROD) return undefined
  try {
    const res = await fetch(new URL('./' + 'pgdata.wasm', import.meta.url))
    if (!res.ok) return undefined
    const mod = await WebAssembly.compile(await res.arrayBuffer())
    const [section] = WebAssembly.Module.customSections(mod, 'pglite.data')
    return section ? new Blob([section]) : undefined
  } catch {
    return undefined
  }
}

export function initDemoDb(onStep?: (label: string) => void): Promise<PGlite> {
  if (!dbPromise) {
    dbPromise = (async () => {
      onStep?.('Démarrage de la base de données…')
      const fsBundle = await loadFsBundle()
      const db = await PGlite.create(fsBundle ? { fsBundle } : {})
      await db.exec(`
        create role anon nologin; create role authenticated nologin;
        create schema auth;
        create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('demo.uid', true), '')::uuid $$;
        grant usage on schema public, auth to anon, authenticated;
        grant execute on function auth.uid() to anon, authenticated;
        alter default privileges in schema public grant all on tables to anon, authenticated;
        alter default privileges in schema public grant all on functions to anon, authenticated;
        alter default privileges in schema public grant all on sequences to anon, authenticated;
        create publication supabase_realtime;`)
      onStep?.('Création des tables (migrations 0001 à 0007)…')
      for (const key of Object.keys(migrations).sort()) await db.exec(migrations[key])
      for (const sql of Object.values(starter)) await db.exec(sql)
      onStep?.('Ajout des données d\'exemple…')
      await seedDemo(db)
      return db
    })()
  }
  return dbPromise
}

export const setDemoUser = (id: string | null) => { currentUser = id }

/** Change le rôle du compte de démonstration (bandeau « Votre rôle »). */
export async function setDemoRole(role: 'admin' | 'gestionnaire' | 'lecteur') {
  const db = await initDemoDb()
  await db.query(`update public.profiles set role = $1 where id = $2`, [role, DEMO_USER.id])
}

// ---------------------------------------------------------------------
// Relations utilisées par les sélections imbriquées
// ---------------------------------------------------------------------
const MANY_TO_ONE: Record<string, Record<string, string>> = {
  products: { categories: 'category_id', suppliers: 'supplier_id' },
  stock_movements: { products: 'product_id', suppliers: 'supplier_id' },
  inventories: { categories: 'category_id' },
  inventory_lines: { products: 'product_id' },
}
const ONE_TO_MANY: Record<string, Record<string, string>> = {
  suppliers: { products: 'supplier_id', stock_movements: 'supplier_id' },
  categories: { products: 'category_id' },
  inventories: { inventory_lines: 'inventory_id' },
}

const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw httpError(400, 'PGRST100', `Identifiant invalide : ${s}`)
  return `"${s}"`
}

interface SelItem { name: string; children?: SelItem[] }

function parseSelect(src: string): SelItem[] {
  const items: SelItem[] = []
  let depth = 0, cur = ''
  const push = () => {
    const t = cur.trim(); cur = ''
    if (!t) return
    const m = t.match(/^([a-z_*][a-z0-9_]*)\s*\((.*)\)$/s)
    items.push(m ? { name: m[1], children: parseSelect(m[2]) } : { name: t })
  }
  for (const ch of src) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) push(); else cur += ch
  }
  push()
  return items
}

let aliasN = 0
function objectExpr(table: string, alias: string, items: SelItem[]): string {
  const cols: string[] = []
  let star = false
  for (const it of items) {
    if (!it.children) {
      if (it.name === '*') star = true
      else cols.push(`'${it.name}', ${alias}.${ident(it.name)}`)
      continue
    }
    const sub = `t${++aliasN}`
    const fk = MANY_TO_ONE[table]?.[it.name]
    const back = ONE_TO_MANY[table]?.[it.name]
    if (fk) {
      cols.push(`'${it.name}', (select ${objectExpr(it.name, sub, it.children)} from public.${ident(it.name)} ${sub} where ${sub}.id = ${alias}.${ident(fk)})`)
    } else if (back) {
      if (it.children.length === 1 && it.children[0].name === 'count') {
        cols.push(`'${it.name}', jsonb_build_array(jsonb_build_object('count', (select count(*) from public.${ident(it.name)} ${sub} where ${sub}.${ident(back)} = ${alias}.id)))`)
      } else {
        cols.push(`'${it.name}', coalesce((select jsonb_agg(${objectExpr(it.name, sub, it.children)}) from public.${ident(it.name)} ${sub} where ${sub}.${ident(back)} = ${alias}.id), '[]'::jsonb)`)
      }
    } else {
      throw httpError(400, 'PGRST200', `Relation inconnue : ${table} → ${it.name}`)
    }
  }
  const obj = cols.length ? `jsonb_build_object(${cols.join(', ')})` : `'{}'::jsonb`
  return star ? `(to_jsonb(${alias}) || ${obj})` : obj
}

// ---------------------------------------------------------------------
// Filtres  ?col=op.valeur
// ---------------------------------------------------------------------
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'])
const OPS: Record<string, string> = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' }

function buildWhere(params: URLSearchParams, alias: string, values: unknown[]): string {
  const parts: string[] = []
  for (const [col, raw] of params) {
    if (RESERVED.has(col)) continue
    let expr = raw, not = false
    if (expr.startsWith('not.')) { not = true; expr = expr.slice(4) }
    const dot = expr.indexOf('.')
    const op = expr.slice(0, dot), val = expr.slice(dot + 1)
    const c = `${alias}.${ident(col)}`
    let sql: string
    if (op === 'is') {
      const v = val.toLowerCase()
      if (!['null', 'true', 'false'].includes(v)) throw httpError(400, 'PGRST100', 'Filtre is invalide')
      sql = `${c} is ${v}`
    } else if (op === 'in') {
      const list = val.replace(/^\(|\)$/g, '').split(',').map((s) => s.trim().replace(/^"(.*)"$/, '$1'))
      values.push(list); sql = `${c}::text = any($${values.length}::text[])`
    } else if (OPS[op]) {
      values.push(val.replace(/\*/g, '%')); sql = `${c} ${OPS[op]} $${values.length}`
    } else throw httpError(400, 'PGRST100', `Opérateur non pris en charge : ${op}`)
    parts.push(not ? `not (${sql})` : sql)
  }
  return parts.length ? `where ${parts.join(' and ')}` : ''
}

function buildOrder(params: URLSearchParams, alias: string): string {
  const o = params.get('order')
  if (!o) return ''
  return 'order by ' + o.split(',').map((p) => {
    const [col, ...mods] = p.split('.')
    const dir = mods.includes('desc') ? 'desc' : 'asc'
    const nulls = mods.includes('nullsfirst') ? ' nulls first' : mods.includes('nullslast') ? ' nulls last' : ''
    return `${alias}.${ident(col)} ${dir}${nulls}`
  }).join(', ')
}

// ---------------------------------------------------------------------
// Réponses
// ---------------------------------------------------------------------
class HttpError extends Error {
  status: number
  body: Record<string, unknown>
  constructor(status: number, body: Record<string, unknown>) { super(String(body.message)); this.status = status; this.body = body }
}
const httpError = (status: number, code: string, message: string) => new HttpError(status, { code, message, details: null, hint: null })

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

function pgError(e: unknown): HttpError {
  if (e instanceof HttpError) return e
  const err = e as { code?: string; message?: string; detail?: string; hint?: string }
  const status = err.code === '42501' ? 403 : err.code === 'P0002' ? 404 : 400
  return new HttpError(status, { code: err.code ?? 'XX000', message: err.message ?? 'Erreur', details: err.detail ?? null, hint: err.hint ?? null })
}

async function asUser<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const db = await initDemoDb()
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('demo.uid', $1, true)`, [currentUser ?? ''])
    await tx.exec(currentUser ? 'set local role authenticated' : 'set local role anon')
    return fn(tx)
  })
}

// ---------------------------------------------------------------------
// PostgREST
// ---------------------------------------------------------------------
const procCache = new Map<string, { names: string[]; types: string[]; set: boolean; ret: string }>()

async function rest(method: string, url: URL, headers: Headers, body: string | null): Promise<Response> {
  const path = url.pathname.replace(/^\/rest\/v1\//, '')
  const prefer = headers.get('Prefer') ?? ''
  const wantObject = (headers.get('Accept') ?? '').includes('vnd.pgrst.object')

  // --- Fonctions (RPC) ---
  if (path.startsWith('rpc/')) {
    const fn = path.slice(4)
    ident(fn)
    const args = method === 'GET' || method === 'HEAD' ? Object.fromEntries(url.searchParams) : JSON.parse(body || '{}')
    const db = await initDemoDb()
    if (!procCache.has(fn)) {
      const r = await db.query<{ names: string[] | null; types: string; set: boolean; ret: string }>(
        `select proargnames as names, array_to_string(proargtypes::regtype[], ',') as types, proretset as set, prorettype::regtype::text as ret
           from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace limit 1`, [fn])
      if (!r.rows.length) throw httpError(404, 'PGRST202', `Fonction introuvable : ${fn}`)
      const row = r.rows[0]
      procCache.set(fn, { names: row.names ?? [], types: row.types ? row.types.split(',') : [], set: row.set, ret: row.ret })
    }
    const proc = procCache.get(fn)!
    const values: unknown[] = []
    const list = Object.entries(args).map(([k, v]) => {
      const i = proc.names.indexOf(k)
      if (i < 0) throw httpError(404, 'PGRST202', `Paramètre inconnu : ${k}`)
      values.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v)
      return `${ident(k)} => $${values.length}::${proc.types[i]}`
    })
    const call = `public.${ident(fn)}(${list.join(', ')})`
    try {
      return await asUser(async (tx) => {
        if (proc.set) {
          const r = await tx.query(`select coalesce(jsonb_agg(to_jsonb(x)), '[]') as r from ${call} x`, values)
          return json(200, (r.rows[0] as { r: unknown }).r)
        }
        const r = await tx.query(`select to_jsonb(${call}) as r`, values)
        const v = (r.rows[0] as { r: unknown }).r
        return proc.ret === 'void' ? new Response(null, { status: 204 }) : json(200, v)
      })
    } catch (e) { throw pgError(e) }
  }

  // --- Tables et vues ---
  const table = path
  ident(table)
  const params = url.searchParams
  const values: unknown[] = []
  aliasN = 0
  const where = buildWhere(params, 't0', values)
  const items = parseSelect(params.get('select') ?? '*')
  const obj = objectExpr(table, 't0', items)
  const returning = prefer.includes('return=representation')

  try {
    return await asUser(async (tx) => {
      let rows: unknown[] = []
      let total: number | null = null
      if (method === 'GET' || method === 'HEAD') {
        const limit = params.get('limit'), offset = params.get('offset')
        const sql = `select ${obj} as r from public.${ident(table)} t0 ${where} ${buildOrder(params, 't0')}`
          + (limit ? ` limit ${Number(limit) | 0}` : '') + (offset ? ` offset ${Number(offset) | 0}` : '')
        rows = (await tx.query<{ r: unknown }>(sql, values)).rows.map((x) => x.r)
        if (/count=exact/.test(prefer)) {
          total = Number((await tx.query<{ n: number }>(`select count(*)::int as n from public.${ident(table)} t0 ${where}`, values)).rows[0].n)
        }
      } else if (method === 'POST') {
        const payload = JSON.parse(body || '[]')
        const list = Array.isArray(payload) ? payload : [payload]
        const keys = [...new Set(list.flatMap((o: Record<string, unknown>) => Object.keys(o)))].map(ident)
        values.push(JSON.stringify(list))
        const sql = `with t0 as (insert into public.${ident(table)} (${keys.join(', ')})
            select ${keys.join(', ')} from jsonb_populate_recordset(null::public.${ident(table)}, $${values.length}::jsonb) returning *)
          select ${obj} as r from t0`
        rows = (await tx.query<{ r: unknown }>(sql, values)).rows.map((x) => x.r)
      } else if (method === 'PATCH') {
        const payload = JSON.parse(body || '{}') as Record<string, unknown>
        const keys = Object.keys(payload).map(ident)
        values.push(JSON.stringify(payload))
        const sql = `with t0 as (update public.${ident(table)} t0 set ${keys.map((k) => `${k} = s.${k}`).join(', ')}
            from (select * from jsonb_populate_record(null::public.${ident(table)}, $${values.length}::jsonb)) s ${where} returning t0.*)
          select ${obj} as r from t0`
        rows = (await tx.query<{ r: unknown }>(sql, values)).rows.map((x) => x.r)
      } else if (method === 'DELETE') {
        const sql = `with t0 as (delete from public.${ident(table)} t0 ${where} returning t0.*) select ${obj} as r from t0`
        rows = (await tx.query<{ r: unknown }>(sql, values)).rows.map((x) => x.r)
      } else {
        throw httpError(405, 'PGRST000', 'Méthode non prise en charge')
      }

      const range = `0-${Math.max(rows.length - 1, 0)}/${total ?? '*'}`
      if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'Content-Range': range } })
      if (method !== 'GET' && !returning) return new Response(null, { status: method === 'POST' ? 201 : 204, headers: { 'Content-Range': range } })
      if (wantObject) {
        if (rows.length !== 1) throw httpError(406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned')
        return json(200, rows[0], { 'Content-Range': range })
      }
      return json(method === 'POST' ? 201 : 200, rows, { 'Content-Range': range })
    })
  } catch (e) { throw pgError(e) }
}

// ---------------------------------------------------------------------
// Supabase Auth (comptes de démonstration, aucun mot de passe vérifié)
// ---------------------------------------------------------------------
export function demoSession(userId = DEMO_USER.id, email = DEMO_USER.email) {
  const now = Math.floor(Date.now() / 1000)
  // Jeton au format JWT (non signé, local uniquement) : supabase-js lit son expiration
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: userId, email, role: 'authenticated', aud: 'authenticated', iat: now, exp: now + 3600 * 24 * 365 })}.demo`
  return {
    access_token: token, token_type: 'bearer', expires_in: 3600 * 24 * 365, expires_at: now + 3600 * 24 * 365, refresh_token: 'demo',
    user: { id: userId, aud: 'authenticated', role: 'authenticated', email, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  }
}

async function auth(method: string, url: URL, body: string | null): Promise<Response> {
  const path = url.pathname.replace(/^\/auth\/v1\//, '')
  if (path === 'token') {
    const { email } = JSON.parse(body || '{}') as { email?: string }
    const db = await initDemoDb()
    const r = await db.query<{ id: string; email: string }>(`select id, email from auth.users where lower(email) = lower($1)`, [email ?? ''])
    const user = r.rows[0] ?? { id: DEMO_USER.id, email: DEMO_USER.email }
    currentUser = user.id
    return json(200, demoSession(user.id, user.email))
  }
  if (path === 'logout') { currentUser = null; return new Response(null, { status: 204 }) }
  if (path === 'user') {
    if (method === 'PUT') {
      const { password } = JSON.parse(body || '{}') as { password?: string }
      if (password && password.length < 6) return json(422, { code: 'weak_password', msg: 'Password should be at least 6 characters', message: 'Password should be at least 6 characters' })
    }
    return json(200, demoSession(currentUser ?? DEMO_USER.id).user)
  }
  if (path === 'recover') return json(200, {})
  return json(200, {})
}

/** Remplace window.fetch pour le client Supabase de la démonstration. */
export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const req = new Request(input, init)
  const url = new URL(req.url)
  const body = req.method === 'GET' || req.method === 'HEAD' ? null : await req.text()
  try {
    if (url.pathname.startsWith('/rest/v1/')) return await rest(req.method, url, req.headers, body)
    if (url.pathname.startsWith('/auth/v1/')) return await auth(req.method, url, body)
    return json(404, { message: 'Introuvable' })
  } catch (e) {
    const err = pgError(e)
    return json(err.status, err.body)
  }
}
