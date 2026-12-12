# Déployer AFZAL RESTAURANT

Ce guide met le logiciel en ligne en trois étapes. Comptez environ 30 minutes.

1. **Supabase** : la base de données et les comptes utilisateurs.
2. **GitHub** : la copie de sauvegarde du code.
3. **Vercel** (ou Netlify) : l'hébergement du site.

Ces trois services ont une offre gratuite suffisante pour démarrer.

---

## 1. Supabase : la base de données

### 1.1 Créer le projet
1. Créez un compte sur https://supabase.com, puis cliquez sur **New project**.
2. Renseignez le projet :
   - **Name** : `afzal-restaurant` ;
   - **Database password** : générez un mot de passe fort et gardez-le dans un gestionnaire de mots de passe (il n'est jamais mis dans le code) ;
   - **Region** : la plus proche du restaurant (par exemple *West EU (Paris)* ou *Central EU (Frankfurt)* pour le Maroc).

### 1.2 Créer les tables
Dans **SQL Editor**, faites **New query**, collez le contenu de chaque fichier, puis cliquez sur **Run**. Respectez **cet ordre** :

| Ordre | Fichier |
|---|---|
| 1 | `supabase/migrations/0001_schema_initial.sql` |
| 2 | `supabase/migrations/0002_produits_categories.sql` |
| 3 | `supabase/migrations/0003_fournisseurs_mouvements.sql` |
| 4 | `supabase/migrations/0004_alertes.sql` |
| 5 | `supabase/migrations/0005_rapports.sql` |
| 6 | `supabase/migrations/0006_parametres.sql` |
| 7 | `supabase/migrations/0007_inventaires.sql` |
| 8 (facultatif) | `supabase/seed_demarrage.sql` (catégories usuelles) |

Chaque script peut être relancé sans risque.

### 1.3 Sécuriser l'authentification
Dans **Authentication** :
- **Sign In / Providers › Email** : désactivez **Allow new users to sign up**. Seul l'administrateur crée les comptes. Même si les inscriptions restaient ouvertes, un nouveau compte n'aurait que le rôle *lecteur*.
- **URL Configuration** :
  - **Site URL** : l'adresse du site une fois hébergé, par exemple `https://afzal-restaurant.vercel.app` (revenez la renseigner après l'étape 3) ;
  - **Redirect URLs** : ajoutez `https://afzal-restaurant.vercel.app/nouveau-mot-de-passe`. Pour tester sur votre ordinateur, ajoutez aussi `http://localhost:5173/nouveau-mot-de-passe`.
- **Emails** (conseillé en production) : le service d'email intégré de Supabase est limité à quelques envois par heure. Configurez un **SMTP** (Brevo, Mailjet, Gmail Workspace…) dans *Authentication › Emails › SMTP Settings* pour les invitations et les réinitialisations de mot de passe.

### 1.4 Créer le premier administrateur
1. Allez dans **Authentication › Users › Add user › Create new user**. Saisissez votre email et un mot de passe d'au moins 8 caractères, puis cochez *Auto Confirm User*.
2. Dans **SQL Editor**, exécutez cette commande en remplaçant l'email :
   ```sql
   update public.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'votre@email.com');
   ```
3. Les autres comptes se créent de la même façon, ou avec **Send invitation**. Ils arrivent en *lecteur*. Vous leur donnez ensuite un rôle dans **Paramètres › Utilisateurs**.

### 1.5 Récupérer les deux valeurs de connexion
Ouvrez **Project Settings › API** (ou **Data API** / **API Keys**) :
- **Project URL** : `https://xxxx.supabase.co`, à utiliser pour `VITE_SUPABASE_URL` ;
- **anon public key** (ou **publishable key**, `sb_publishable_…`), à utiliser pour `VITE_SUPABASE_ANON_KEY`.

> La clé *anon / publishable* est faite pour être utilisée dans un navigateur : les données sont protégées par la sécurité ligne par ligne (RLS) et par les rôles, testées dans `tests/db.test.mjs`.
> N'utilisez **jamais** la clé **service_role** (ou *secret key*, `sb_secret_…`) dans ce projet. Ne la copiez nulle part.

---

## 2. GitHub : la copie de sauvegarde

Le code ne contient aucun secret. Les fichiers `.env` sont exclus par `.gitignore`, et seul `.env.example`, avec des valeurs fictives, est envoyé.

Le dépôt doit être **privé** (voir le message de l'assistant pour la création et la connexion). Chaque nouvelle version se sauvegarde par un `git push`.

---

## 3. Vercel : la mise en ligne

1. Créez un compte sur https://vercel.com en choisissant **Continue with GitHub**.
2. Faites **Add New… › Project**, puis importez le dépôt privé `afzal-restaurant`. Vercel demande l'autorisation d'accéder à ce dépôt uniquement.
3. Le framework **Vite** est détecté. Les réglages sont déjà dans `vercel.json` : build `npm run build`, dossier `dist`, redirections.
4. Dans **Environment Variables**, ajoutez :
   - `VITE_SUPABASE_URL` : votre Project URL ;
   - `VITE_SUPABASE_ANON_KEY` : votre clé anon ou publishable.
5. Cliquez sur **Deploy**. Vous obtenez une adresse `https://….vercel.app`. Vous pouvez y rattacher votre propre nom de domaine dans *Settings › Domains*.
6. Retournez dans Supabase (étape 1.3) pour renseigner **Site URL** et **Redirect URLs** avec cette adresse.

Chaque `git push` sur la branche principale redéploie automatiquement le site.

**Avec Netlify plutôt que Vercel :**
- faites *Add new site › Import from Git* ;
- build `npm run build`, dossier de publication `dist` ;
- ajoutez les mêmes variables d'environnement ;
- les fichiers `public/_redirects` et `public/_headers` sont déjà prêts.

> Les redirections (`vercel.json`, `public/_redirects`) évitent une erreur 404 quand on actualise la page sur une adresse comme `/produits`.

---

## 4. Vérifier après la mise en ligne

- [ ] La connexion fonctionne avec le compte administrateur.
- [ ] Le module **Paramètres** affiche le nom, la devise et votre rôle *Administrateur*.
- [ ] Vous créez une catégorie, un produit avec un stock initial, une entrée et une sortie : le tableau de bord se met à jour.
- [ ] Après **actualisation (F5)**, sur un autre appareil ou après une déconnexion, les données sont toujours là. Elles sont stockées dans Supabase, pas dans le navigateur.
- [ ] Le lien **Mot de passe oublié ?** envoie un email qui ouvre la page *Nouveau mot de passe*.
- [ ] Un compte *lecteur* ne voit aucun bouton de modification.
- [ ] **Paramètres › Historique** liste vos opérations.

---

## 5. Sauvegardes et mises à jour

**Données :**
- Les offres payantes de Supabase (Pro) incluent des sauvegardes quotidiennes automatiques.
- Avec l'offre gratuite, exportez régulièrement :
  - **Rapports › Exporter les mouvements** (CSV) pour garder une trace lisible ;
  - une copie complète de la base avec la [CLI Supabase](https://supabase.com/docs/guides/cli) : `supabase db dump --db-url "<chaîne de connexion>" -f sauvegarde.sql`. La chaîne de connexion se trouve dans *Project Settings › Database*. Ce fichier contient vos données : rangez-le en lieu sûr et **ne l'ajoutez pas au dépôt GitHub**.
- Un projet gratuit inactif pendant une semaine est mis en pause par Supabase. Il se réactive depuis le tableau de bord, sans perte de données.

**Code :**
- Faites évoluer le code et vérifiez-le :
  ```bash
  npm run test:db && npm run lint && npm run build
  ```
- Ensuite, faites `git push` : Vercel redéploie automatiquement.
- Une évolution de la base se fait par un **nouveau** fichier `supabase/migrations/0008_….sql`, exécuté une fois dans le SQL Editor. Ne modifiez pas les migrations déjà appliquées.

**Développement local :**
```bash
cp .env.example .env      # puis renseigner les deux valeurs
npm install
npm run dev               # http://localhost:5173
```
