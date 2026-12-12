import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { isDemo, supabase } from './lib/supabase'

const root = createRoot(document.getElementById('root')!)
const render = () => root.render(<StrictMode><App /></StrictMode>)

if (import.meta.env.VITE_DEMO === '1' && isDemo && supabase) {
  // Démonstration : préparer la base embarquée, puis ouvrir une session de démo
  const status = document.getElementById('demo-status')
  import('./demo/server').then(async ({ initDemoDb, demoSession }) => {
    await initDemoDb((label) => { if (status) status.textContent = label })
    const s = demoSession()
    await supabase!.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token })
    render()
  }).catch((e) => {
    if (status) status.textContent = `La démonstration n'a pas pu démarrer : ${(e as Error).message}`
  })
} else {
  render()
}
