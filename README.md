# AFZAL RESTAURANT – Gestion des stocks (V1.6)

Application web de gestion des stocks pour restaurant. React + TypeScript + Vite + Tailwind CSS, données dans **Supabase** (PostgreSQL + authentification).

> Modules livrés : Tableau de bord, Produits, Catégories, Entrées, Sorties, **Inventaire**, Alertes, Fournisseurs, Rapports, Paramètres.
>
> **Mise en ligne pas à pas : voir [DEPLOIEMENT.md](DEPLOIEMENT.md).**

![Tableau de bord](docs/apercu-tableau-de-bord.png)

*(Les chiffres de la capture sont des exemples ; l'application n'affiche que les données réelles de votre base.)*

## Installation

1. Créer un projet sur [supabase.com](https://supabase.com).
2. **SQL Editor** › exécuter dans l'ordre `supabase/migrations/0001_schema_initial.sql` puis `0002_produits_categories.sql`, puis `0003_fournisseurs_mouvements.sql`, puis `0004_alertes.sql`, puis `0005_rapports.sql`, puis `0006_parametres.sql`, puis `0007_inventaires.sql`.
3. (Optionnel) exécuter `supabase/seed_demarrage.sql` pour créer les catégories usuelles.
4. **Authentication › Users › Add user** : créer le premier compte, puis le passer administrateur :
   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'votre@email.com');
   ```
   Conseil : désactivez les inscriptions publiques (Authentication › Providers › Email › *Allow new users to sign up*).
5. Copier `.env.example` en `.env` et renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (Project Settings › API).
6. Lancer :
   ```bash
   npm install
   npm run dev      # développement
   npm run build    # version de production dans dist/
   ```

## Modules

**Produits** – liste avec recherche (sans tenir compte des accents), filtres par catégorie et par statut (disponible / faible / rupture), valeur du stock. Création avec stock initial (enregistré comme entrée « Stock initial »), modification, historique des mouvements par produit, archivage / restauration. Suppression définitive : administrateur uniquement, et seulement si le produit n'a aucun mouvement. Tableau sur ordinateur, cartes sur smartphone.

**Catégories** – création, modification, couleur, nombre de produits (lien direct vers les produits filtrés). Supprimer une catégorie conserve ses produits, qui passent « sans catégorie ».

**Fournisseurs** – coordonnées (téléphone et email cliquables), nombre de produits et de mouvements, accès direct à leurs entrées. Un fournisseur ayant des entrées ne peut pas être supprimé : il se désactive (il n'est alors plus proposé).

**Entrées de stock** – une entrée = un bon de livraison : fournisseur, n° de BL / facture, plusieurs produits avec quantité et coût unitaire. Toutes les lignes sont enregistrées ensemble ou pas du tout. Le coût du produit est recalculé au **coût moyen pondéré (CMUP)**.

**Sorties de stock** – motif obligatoire (liste modifiable dans Paramètres › Motifs de sortie), plusieurs produits par sortie. Le stock disponible est affiché ; une quantité supérieure est bloquée à l'écran et par la base. Chaque sortie est valorisée au coût moyen du moment.

Les listes d'entrées et de sorties se filtrent par période, fournisseur ou motif ; chaque ligne ouvre le détail de l'opération complète (auteur, stock avant → après). Les mouvements sont définitifs : une erreur se corrige par un mouvement inverse.

**Inventaire physique** – ouvrir un inventaire (tous les produits actifs ou une catégorie ; un seul à la fois), saisir les quantités comptées à plusieurs et en temps réel sur téléphone (Entrée passe au produit suivant, bouton « conforme au théorique », remarque par produit, mode « théorique masqué » pour un comptage à l'aveugle). Le stock théorique est mémorisé au moment de chaque comptage : les entrées et sorties restent possibles pendant l'inventaire. Filtres à compter / comptés / écarts, valeur des manques et surplus. La validation transforme chaque écart en mouvement « ajustement » (motif « Inventaire »), en une seule opération ; les produits non comptés ne changent pas, et le stock ne devient jamais négatif. Annulation possible sans effet sur le stock. Historique des inventaires, export CSV et impression. Les ajustements ne peuvent être créés que par un inventaire validé.

**Alertes** – trois niveaux : *rupture* (quantité à zéro), *stock faible* (sous le seuil), *bientôt épuisé* (moins de 3 jours de stock au rythme de consommation des 30 derniers jours). Pour chaque produit : consommation moyenne par jour, jours de stock restants et **quantité suggérée à commander**. Vue *par fournisseur* : liste à copier (WhatsApp, SMS, email) ou à imprimer, appel direct, et bouton *Réceptionner* qui ouvre une entrée déjà remplie (fournisseur, produits, quantités). Le nombre d'alertes s'affiche dans le menu et se met à jour à chaque mouvement. Les produits sans seuil d'alerte sont signalés. Les réglages (3 jours, 30 jours, facteur 2 par défaut) se modifient dans Paramètres › Alertes.

**Rapports** – période au choix (ce mois-ci, mois dernier, 7 ou 30 derniers jours, dates personnalisées, jusqu'à un an). Indicateurs : valeur actuelle du stock, achats (hors stock initial), consommation, pertes et taux de perte. Achats et consommation par jour, consommation par catégorie, sorties par motif (pertes signalées), 15 produits les plus consommés avec la part des pertes, achats par fournisseur, valeur du stock par catégorie. Chaque bloc s'exporte en CSV pour Excel ; *Exporter les mouvements* donne le détail ligne à ligne de la période. Version imprimable. Les jours sont découpés à l'heure de l'établissement (réglage `timezone`, Africa/Casablanca par défaut) ; les motifs comptés comme pertes sont dans le réglage `loss_reasons`.

**Paramètres** – lecture pour tous, modification réservée à l'administrateur :
- *Établissement* : nom (rapports imprimés, listes de commande), devise (tous les montants), fuseau horaire, seuil d'alerte proposé pour un nouveau produit ;
- *Alertes* : délai « bientôt épuisé », période de calcul de la consommation, facteur de la quantité à commander ;
- *Motifs de sortie* : ajouter, renommer, ordonner, supprimer, cocher ceux comptés comme pertes ;
- *Utilisateurs* : liste de l'équipe (nom, email), changement de rôle et de nom ; il reste toujours au moins un administrateur ;
- *Historique* : journal de toutes les créations, modifications et suppressions (qui, quand, avant → après), filtrable par élément, action, utilisateur et dates ; non modifiable ;
- *Mon compte* : nom affiché et changement de mot de passe (chaque utilisateur).

Les réglages sont validés par la fonction `save_settings` (tout ou rien). Le lien « Mot de passe oublié ? » mène à la page `/nouveau-mot-de-passe`.

**Droits** – lecteur : consultation seule ; gestionnaire : création / modification / archivage, entrées et sorties ; administrateur : en plus, suppressions, paramètres et rôles. Un nouveau compte est **lecteur** tant qu'un administrateur ne lui a pas donné un autre rôle.

## Règles métier garanties par la base de données

| Règle | Mise en œuvre |
|---|---|
| Quantités mises à jour automatiquement | Trigger `apply_stock_movement` : chaque entrée/sortie modifie le stock du produit et mémorise la quantité avant/après |
| Pas de stock négatif | La sortie est refusée si le stock est insuffisant (message avec le nom du produit) |
| Opérations multi-produits atomiques | Fonction `record_stock_operation` : toutes les lignes ou aucune |
| Valorisation | Coût moyen pondéré à chaque entrée ; sorties valorisées au coût moyen du moment |
| Quantité non modifiable à la main | Trigger `protect_product_quantity` ; tout nouveau produit démarre à 0 (le stock initial passe par une entrée) |
| Toutes les opérations enregistrées | Les mouvements sont immuables (ni modification ni suppression) et liés à l'utilisateur |
| Historique des modifications | Table `audit_log` alimentée par trigger sur toutes les tables (avant/après en JSON) |
| Authentification sécurisée | Supabase Auth + Row Level Security : rôles `admin`, `gestionnaire`, `lecteur` (lecture seule) |
| Rôles protégés | Un utilisateur ne peut changer ni son rôle ni son email ; le dernier administrateur ne peut pas être rétrogradé ; le journal d'audit est en lecture seule |
| Inventaire traçable | Fonctions `start_inventory`, `validate_inventory` (tous les écarts ou aucun), `cancel_inventory` ; ajustements de stock impossibles hors inventaire |
| Tableau de bord en temps réel | Supabase Realtime sur `stock_movements` |

## Architecture

```
src/
  navigation.ts        menu principal (source unique : menu + routes)
  lib/                 client Supabase, formatage (fr-FR, devise dynamique), CSV, dates
  hooks/               useAuth (session, profil), useSettings (paramètres), useDashboard, useAlertCount
  services/            accès aux données par module (produits, mouvements, alertes, rapports, paramètres…)
  components/          Layout responsive, fenêtres, notifications, badges, graphique
  pages/               une page (ou un dossier) par module
  types/database.ts    types alignés sur le schéma SQL
supabase/
  migrations/          schéma versionné 0001 → 0007 (ajouter 0008_… pour les évolutions)
tests/db.test.mjs      tests de la base (règles métier + sécurité), `npm run test:db`
```

## Vérifications

```bash
npm run test:db   # applique toutes les migrations dans un PostgreSQL embarqué et teste règles + droits
npm run lint
npm run build
```

Pour livrer un module : créer la page dans `src/pages/`, la brancher dans `App.tsx` et passer `ready: true` dans `navigation.ts`.

La devise, le nom de l'établissement, les motifs et les réglages d'alerte se changent dans **Paramètres** (aucune modification de code).
