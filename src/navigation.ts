import {
  LayoutDashboard, Package, Tags, ArrowDownToLine, ArrowUpFromLine,
  BellRing, Truck, FileBarChart, Settings, ClipboardCheck, type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  description: string
  /** false = module prévu dans une prochaine version */
  ready: boolean
}

/** Menu principal – source unique pour la barre latérale et le routage. */
export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Tableau de bord', icon: LayoutDashboard, ready: true,
    description: 'Vue d\'ensemble de l\'état du stock.' },
  { path: '/produits', label: 'Produits', icon: Package, ready: true,
    description: 'Créer et gérer les articles du stock : unité, coût, seuil d\'alerte.' },
  { path: '/categories', label: 'Catégories', icon: Tags, ready: true,
    description: 'Organiser les produits par familles (viandes, épicerie, boissons…).' },
  { path: '/entrees', label: 'Entrées de stock', icon: ArrowDownToLine, ready: true,
    description: 'Enregistrer les réceptions de marchandises et livraisons fournisseurs.' },
  { path: '/sorties', label: 'Sorties de stock', icon: ArrowUpFromLine, ready: true,
    description: 'Enregistrer la consommation cuisine, les pertes et la casse.' },
  { path: '/inventaires', label: 'Inventaire', icon: ClipboardCheck, ready: true,
    description: 'Compter le stock réel et corriger les écarts.' },
  { path: '/alertes', label: 'Alertes', icon: BellRing, ready: true,
    description: 'Suivre les produits en stock faible ou en rupture.' },
  { path: '/fournisseurs', label: 'Fournisseurs', icon: Truck, ready: true,
    description: 'Gérer le carnet des fournisseurs et leurs coordonnées.' },
  { path: '/rapports', label: 'Rapports', icon: FileBarChart, ready: true,
    description: 'Analyser la valeur du stock, la consommation et l\'historique.' },
  { path: '/parametres', label: 'Paramètres', icon: Settings, ready: true,
    description: 'Configurer l\'établissement, les utilisateurs et les seuils.' },
]
