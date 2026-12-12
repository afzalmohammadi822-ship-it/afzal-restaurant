import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { db } from '../lib/supabase'
import { countStockAlerts } from '../services/alerts'

/** Nombre de produits en alerte, actualisé à chaque page et à chaque mouvement de stock. */
export function useAlertCount() {
  const [count, setCount] = useState<number | null>(null)
  const { pathname } = useLocation()

  useEffect(() => {
    countStockAlerts().then(setCount).catch(() => setCount(null))
  }, [pathname])

  useEffect(() => {
    const channel = db().channel('alert-count')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stock_movements' },
        () => countStockAlerts().then(setCount).catch(() => {}))
      .subscribe()
    return () => { db().removeChannel(channel) }
  }, [])

  return count
}
