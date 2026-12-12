// Données d'exemple de la démonstration (fictives, recalculées à chaque ouverture).
import type { PGlite } from '@electric-sql/pglite'

export const DEMO_USER = { id: 'd0000000-0000-4000-8000-000000000001', email: 'demo@afzal-restaurant.ma' }
const USERS = [
  { ...DEMO_USER, name: 'Vous (démo)', role: 'admin' },
  { id: 'd0000000-0000-4000-8000-000000000002', email: 'gerant@afzal-restaurant.ma', name: 'Youssef (gérant)', role: 'admin' },
  { id: 'd0000000-0000-4000-8000-000000000003', email: 'chef@afzal-restaurant.ma', name: 'Karim (chef de cuisine)', role: 'gestionnaire' },
  { id: 'd0000000-0000-4000-8000-000000000004', email: 'compta@afzal-restaurant.ma', name: 'Sara (comptable)', role: 'lecteur' },
]
const CHEF = USERS[2].id, GERANT = USERS[1].id

const SUPPLIERS = [
  { key: 'volaille', name: 'Volailles Souss', contact: 'M. Idrissi', phone: '+212 6 12 34 56 78', email: 'commandes@volailles-souss.ma' },
  { key: 'boucherie', name: 'Boucherie Al Amal', contact: 'Hassan', phone: '+212 6 22 33 44 55', email: null },
  { key: 'marche', name: 'Marché de gros Casablanca', contact: 'Stand 14', phone: '+212 5 22 00 11 22', email: null },
  { key: 'atlas', name: 'Coopérative laitière Atlas', contact: 'Service client', phone: '+212 5 22 98 76 54', email: 'pro@atlas-lait.ma' },
  { key: 'epicerie', name: 'Distribution Maghreb Épicerie', contact: 'Nadia', phone: '+212 6 61 23 45 67', email: 'nadia@dme.ma' },
]

// nom, unité, catégorie, fournisseur, coût, seuil, conso/jour, stock de départ, livraison tous les n jours, quantité livrée, sku
type P = [string, string, string, string, number, number, number, number, number, number, string | null]
const PRODUCTS: P[] = [
  ['Poulet entier', 'kg', 'Viandes & volailles', 'volaille', 32, 15, 6, 40, 3, 20, 'VIA-01'],
  ['Blanc de poulet', 'kg', 'Viandes & volailles', 'volaille', 58, 8, 2.5, 15, 4, 10, 'VIA-02'],
  ['Viande hachée de bœuf', 'kg', 'Viandes & volailles', 'boucherie', 88, 6, 2.2, 12, 4, 9, 'VIA-03'],
  ['Épaule d\'agneau', 'kg', 'Viandes & volailles', 'boucherie', 110, 5, 1.4, 10, 7, 9, 'VIA-04'],
  ['Merlan', 'kg', 'Poissons & fruits de mer', 'marche', 45, 4, 1.2, 6, 3, 4, 'POI-01'],
  ['Tomates', 'kg', 'Fruits & légumes', 'marche', 6, 15, 7, 35, 2, 16, null],
  ['Oignons', 'kg', 'Fruits & légumes', 'marche', 4, 15, 5, 40, 4, 22, null],
  ['Pommes de terre', 'kg', 'Fruits & légumes', 'marche', 5, 20, 8, 60, 5, 45, null],
  ['Citrons', 'kg', 'Fruits & légumes', 'marche', 9, 3, 1, 8, 6, 6, null],
  ['Coriandre fraîche', 'botte', 'Fruits & légumes', 'marche', 2, 10, 4, 20, 2, 9, null],
  ['Lait entier', 'L', 'Produits laitiers', 'atlas', 8, 12, 5, 30, 3, 15, 'LAI-01'],
  ['Beurre doux', 'kg', 'Produits laitiers', 'atlas', 95, 2, 0.5, 5, 7, 3, 'LAI-02'],
  ['Fromage râpé', 'kg', 'Produits laitiers', 'atlas', 120, 2, 0.6, 5, 7, 4, 'LAI-03'],
  ['Riz basmati', 'kg', 'Épicerie sèche', 'epicerie', 14.5, 10, 2.5, 50, 14, 25, 'EPI-01'],
  ['Farine T55', 'kg', 'Épicerie sèche', 'epicerie', 7, 15, 3, 50, 14, 50, 'EPI-02'],
  ['Huile d\'olive', 'L', 'Épicerie sèche', 'epicerie', 62, 5, 1.1, 20, 14, 10, 'EPI-03'],
  ['Semoule fine', 'kg', 'Épicerie sèche', 'epicerie', 9, 8, 1.6, 25, 14, 15, 'EPI-04'],
  ['Épices ras el hanout', 'kg', 'Épicerie sèche', 'epicerie', 140, 1, 0.12, 2, 30, 1, 'EPI-05'],
  ['Eau minérale 1,5 L', 'bouteille', 'Boissons', 'epicerie', 3, 48, 22, 180, 7, 150, 'BOI-01'],
  ['Jus d\'orange 1 L', 'bouteille', 'Boissons', 'epicerie', 12, 12, 4, 40, 7, 24, 'BOI-02'],
  ['Barquettes à emporter', 'pièce', 'Emballages & consommables', 'epicerie', 1.2, 100, 35, 600, 14, 400, 'EMB-01'],
  ['Liquide vaisselle', 'L', 'Produits d\'entretien', 'epicerie', 18, 5, 0.6, 12, 30, 10, 'ENT-01'],
]

/** Générateur pseudo-aléatoire reproductible. */
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
}
const q = (s: string | null) => (s === null ? 'null' : `'${s.replace(/'/g, "''")}'`)
const r3 = (n: number) => Math.round(n * 1000) / 1000
const floor3 = (n: number) => Math.floor(n * 1000 + 1e-6) / 1000
const uuid = (rand: () => number) => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(rand() * 16).toString(16))

export async function seedDemo(db: PGlite) {
  const rand = rng(20261212)
  const sql: string[] = [`select set_config('demo.uid', '${GERANT}', false);`]

  // Comptes et profils
  for (const u of USERS) {
    sql.push(`insert into auth.users (id, email, raw_user_meta_data) values ('${u.id}', ${q(u.email)}, jsonb_build_object('full_name', ${q(u.name)}));`)
    sql.push(`update public.profiles set role = '${u.role}', created_at = now() - interval '45 days' where id = '${u.id}';`)
  }

  // Fournisseurs
  const supplierId: Record<string, string> = {}
  for (const s of SUPPLIERS) {
    supplierId[s.key] = uuid(rand)
    sql.push(`insert into public.suppliers (id, name, contact_name, phone, email) values ('${supplierId[s.key]}', ${q(s.name)}, ${q(s.contact)}, ${q(s.phone)}, ${q(s.email)});`)
  }

  // Produits (quantité forcée à 0 : le stock passe par les mouvements)
  const prod = PRODUCTS.map(([name, unit, cat, sup, cost, thr, daily, start, every, lot, sku]) => ({
    id: uuid(rand), name, unit, cat, sup, cost, thr, daily, start, every, lot, sku, stock: 0, avg: cost,
  }))
  for (const p of prod) {
    sql.push(`insert into public.products (id, name, sku, unit, unit_cost, min_threshold, category_id, supplier_id)
      values ('${p.id}', ${q(p.name)}, ${q(p.sku)}, ${q(p.unit)}, ${p.cost}, ${p.thr}, (select id from public.categories where name = ${q(p.cat)}), '${supplierId[p.sup]}');`)
  }

  // Mouvements sur 30 jours (heures locales plausibles)
  const DAYS = 30
  const at = (daysAgo: number, hour: number, min = 0) => {
    const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(hour, min, 0, 0)
    const latest = Date.now() - 5 * 60000 // jamais dans le futur
    return new Date(Math.min(d.getTime(), latest)).toISOString()
  }
  const move = (p: (typeof prod)[number], type: string, qty: number, cost: number | null, reason: string | null, ref: string | null, when: string, by: string, batch: string, supplier: string | null = null, note: string | null = null) => {
    sql.push(`insert into public.stock_movements (product_id, type, quantity, unit_cost, reason, reference, supplier_id, created_at, created_by, batch_id, note)
      values ('${p.id}', '${type}', ${r3(qty)}, ${cost === null ? 'null' : cost}, ${q(reason)}, ${q(ref)}, ${supplier ? `'${supplier}'` : 'null'}, '${when}', '${by}', '${batch}', ${q(note)});`)
  }

  // Stock initial (J-30)
  const initBatch = uuid(rand)
  for (const p of prod) { move(p, 'entree', p.start, p.cost, 'Stock initial', null, at(DAYS, 8), GERANT, initBatch); p.stock = p.start }

  let bl = 1040
  for (let d = DAYS - 1; d >= 0; d--) {
    // Livraisons du matin, groupées par fournisseur
    for (const s of SUPPLIERS) {
      const due = prod.filter((p) => p.sup === s.key && (DAYS - d) % p.every === 0 && d > 0)
      if (!due.length) continue
      const batch = uuid(rand), ref = `BL-${++bl}`
      for (const p of due) {
        const cost = Math.round(p.cost * (0.95 + rand() * 0.1) * 100) / 100
        const lot = r3(p.lot * (0.9 + rand() * 0.25))
        move(p, 'entree', lot, cost, null, ref, at(d, 8, 30), CHEF, batch, supplierId[s.key])
        p.avg = (p.avg * p.stock + cost * lot) / (p.stock + lot); p.stock = r3(p.stock + lot)
      }
    }
    // Inventaire validé à J-8
    if (d === 8) {
      const invId = uuid(rand), batch = uuid(rand)
      sql.push(`insert into public.inventories (id, name, status, note, created_by, created_at, closed_by, closed_at)
        values ('${invId}', 'Inventaire de mi-mois', 'en_cours', 'Comptage complet après le service du soir', '${GERANT}', '${at(d, 22)}', null, null);`)
      for (const p of prod) {
        const gap = rand() < 0.3 ? -r3(p.daily * (0.2 + rand() * 0.6)) : rand() < 0.1 ? r3(p.daily * 0.3) : 0
        const counted = Math.max(0, r3(p.stock + gap))
        const lineId = uuid(rand)
        let movement = 'null'
        if (counted !== r3(p.stock)) {
          const mid = uuid(rand); movement = `'${mid}'`
          sql.push(`insert into public.stock_movements (id, product_id, type, quantity, unit_cost, reason, reference, note, created_at, created_by, batch_id)
            values ('${mid}', '${p.id}', 'ajustement', ${r3(counted - p.stock)}, null, 'Inventaire', 'Inventaire de mi-mois', ${q(`Compté ${counted}, théorique ${r3(p.stock)}`)}, '${at(d, 23, 15)}', '${GERANT}', '${batch}');`)
          p.stock = counted
        }
        sql.push(`insert into public.inventory_lines (id, inventory_id, product_id, expected_qty, counted_qty, unit_cost, counted_by, counted_at, movement_id)
          values ('${lineId}', '${invId}', '${p.id}', ${r3(p.stock - (counted - p.stock === 0 ? 0 : 0))}, ${counted}, ${Math.round(p.avg * 100) / 100}, '${rand() < 0.5 ? CHEF : GERANT}', '${at(d, 22, 30)}', ${movement});`)
      }
      sql.push(`update public.inventory_lines il set expected_qty = coalesce((select m.quantity_before from public.stock_movements m where m.id = il.movement_id), il.counted_qty) where inventory_id = '${invId}';`)
      sql.push(`update public.inventories set status = 'valide', closed_by = '${GERANT}', closed_at = '${at(d, 23, 15)}' where id = '${invId}';`)
    }
    if (d === 0) break // aujourd'hui : seulement les livraisons du matin
    // Sorties du jour (service midi + soir), une opération par service
    for (const [hour, share] of [[15, 0.55], [23, 0.45]] as const) {
      const batch = uuid(rand)
      for (const p of prod) {
        // Certains produits s'épuisent volontairement pour illustrer les alertes
        const boost = ['Tomates', 'Lait entier', 'Coriandre fraîche'].includes(p.name) && d < 6 ? 1.6 : 1
        const qty = floor3(Math.min(p.stock, p.daily * share * boost * (0.7 + rand() * 0.6)))
        if (qty < 0.05) continue
        move(p, 'sortie', qty, null, 'Consommation cuisine', null, at(d, hour, 10), CHEF, batch)
        p.stock = r3(p.stock - qty)
      }
    }
    // Repas du personnel et pertes occasionnelles
    if (d % 3 === 0) {
      const p = prod[Math.floor(rand() * 10)], qty = floor3(Math.min(p.stock, p.daily * 0.15))
      if (qty > 0.05) { move(p, 'sortie', qty, null, 'Repas du personnel', null, at(d, 16, 5), CHEF, uuid(rand)); p.stock = r3(p.stock - qty) }
    }
    if (rand() < 0.35) {
      const p = prod[Math.floor(rand() * 13)], reason = ['Perte', 'Casse', 'Produit périmé'][Math.floor(rand() * 3)]
      const qty = floor3(Math.min(p.stock, p.daily * (0.2 + rand() * 0.4)))
      if (qty > 0.05) { move(p, 'sortie', qty, null, reason, null, at(d, 23, 40), CHEF, uuid(rand), null, reason === 'Produit périmé' ? 'Date dépassée' : null); p.stock = r3(p.stock - qty) }
    }
  }

  // Le coriandre est en rupture ce matin
  const cor = prod.find((p) => p.name === 'Coriandre fraîche')!
  if (cor.stock > 0) { move(cor, 'sortie', cor.stock, null, 'Consommation cuisine', null, at(0, 9, 30), CHEF, uuid(rand)); cor.stock = 0 }

  // Historique daté comme les opérations elles-mêmes
  sql.push(`update public.audit_log set changed_at = coalesce((coalesce(new_data, old_data)->>'created_at')::timestamptz, changed_at)
             where table_name in ('stock_movements', 'inventories');`)
  sql.push(`update public.audit_log set changed_at = now() - interval '31 days' where table_name in ('products', 'suppliers', 'categories', 'profiles');`)
  sql.push(`select set_config('demo.uid', '', false);`)
  await db.exec(sql.join('\n'))
}
