// Après `vite build --mode demo` : place l'image du système de fichiers de PGlite
// (fichier .data) dans un module WebAssembly valide, sous forme de section
// personnalisée « pglite.data », afin que la démonstration ne contienne que des
// types de fichiers web courants (.html, .js, .css, .wasm, .svg).
import { readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const dir = join(import.meta.dirname, '..', 'dist-demo', 'assets')
const data = readdirSync(dir).find((f) => /^pglite-.*\.data$/.test(f))
if (!data) throw new Error('pglite .data introuvable dans dist-demo/assets')

const leb = (n) => { const out = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b) } while (n); return Buffer.from(out) }
const payload = readFileSync(join(dir, data))
const name = Buffer.from('pglite.data')
const body = Buffer.concat([leb(name.length), name, payload])
const wasm = Buffer.concat([Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x00]), leb(body.length), body])

await WebAssembly.compile(wasm) // vérifie que le module est valide
writeFileSync(join(dir, 'pgdata.wasm'), wasm)
rmSync(join(dir, data))
for (const f of ['_headers', '_redirects']) rmSync(join(dir, '..', f), { force: true })
console.log(`pgdata.wasm : ${(wasm.length / 1e6).toFixed(1)} Mo (depuis ${data})`)
