import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // `npm run build:demo` : démonstration autonome (base PGlite dans le navigateur),
  // publiable comme simple dossier de fichiers statiques.
  ...(mode === 'demo' ? { base: './', build: { outDir: 'dist-demo', chunkSizeWarningLimit: 2000 } } : {}),
  // Build normal : le serveur de démonstration est remplacé par un module vide
  ...(mode === 'demo' ? {} : { resolve: { alias: [{ find: /^\.\.?\/(demo\/)?server$/, replacement: fileURLToPath(new URL('./src/demo/server.stub.ts', import.meta.url)) }] } }),
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
}))
