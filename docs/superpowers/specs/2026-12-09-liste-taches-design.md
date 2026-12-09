# Liste des tâches Shebam — conception

## Intention

L'équipe Shebam suit ses actions dans un Google Sheet « TODO Shebam! » (onglet **TO DO**). Le but est de tout regrouper dans l'application existante (web Next.js + app Tauri Mac/Windows, base Supabase) : un **nouveau module « Tâches »** à côté du **Timer**. Les deux modules sont **deux mondes séparés** : ils partagent seulement les **clients** et l'**équipe** (les comptes de l'app), rien d'autre. Aucun lien avec le temps passé.

Vocabulaire actuel de l'app : « Client » (table `projects`) et « Projet » (table `branches`, côté timer). Le mot **« Tâche »** est libre et désigne désormais uniquement les éléments de cette liste.

## Objectifs

- Remplacer l'onglet TO DO du Sheet par un écran équivalent, sur le web et dans l'app.
- Choisir à la connexion entre **Timer** et **Tâches**, puis passer de l'un à l'autre depuis la sidebar.
- Reprendre une fois les lignes existantes du Sheet.

## Hors périmètre

- Les autres onglets du Sheet (RDV, Trends réseaux sociaux, Congés, Idébam, Site web, Outils).
- Le lien tâche ↔ timer (lancer un timer depuis une tâche, temps passé par tâche).
- La vue Kanban (peut-être plus tard), les sous-tâches, les pièces jointes et les commentaires sur les tâches.
- Un bouton d'import CSV dans l'app : l'import est fait une seule fois, hors app.

## Anti-objectifs (ce serait un échec même si ça marche)

- Casser ou ralentir le timer, ou changer ce que chacun y voit.
- Exiger plus de clics que le Sheet pour les gestes fréquents : changer un état, une priorité, s'ajouter à l'équipe.
- Dupliquer les clients ou les utilisateurs dans une autre base.

## Contraintes

- Même base Supabase. Les écritures sensibles passent par des RPC `SECURITY DEFINER`, appelées avec `rpcFetch` dans l'app et avec `supabase.rpc` sur le web, comme dans le reste du projet.
- Il n'y a pas de rôles : tout utilisateur connecté fait partie de l'équipe.
- Migrations SQL numérotées dans `supabase/migrations/` (prochaine : 035). L'utilisateur les exécute lui-même dans l'éditeur SQL de Supabase. On pousse seulement après sa confirmation, car le push déclenche la mise à jour auto de l'app chez les collègues.
- Interface en français. Les deux interfaces (web `src/`, app `desktop-windows/src/`) restent au même niveau de fonctionnalités.

## Approches considérées

1. **Tables dédiées dans la même base (retenue).** On crée `tasks` et `task_members`, avec une clé vers `projects` (clients) et vers `auth.users`. C'est simple, ça réutilise les comptes et les couleurs, et le timer n'est pas touché.
2. **Base Supabase séparée.** Écartée : il faudrait dupliquer et synchroniser les clients et les utilisateurs, sans gain.
3. **Réutiliser les « projets » du timer (`branches`).** Écartée : l'utilisateur veut deux mondes séparés.

Pour l'import : **export CSV ponctuel et script d'import (retenu)**, plutôt qu'un bouton d'import dans l'app (inutile pour une opération unique).

## Conception

### Données (migration 035)

- `tasks`
  - `id` uuid pk
  - `client_id` uuid, nullable, `references projects(id) on delete set null`
  - `subject` text non vide
  - `status` text, parmi `todo` (À faire), `in_progress` (En cours), `waiting` (Attente retour), `done` (Terminé). Défaut `todo`.
  - `priority` smallint, parmi 1, 2, 3 (affiché P1/P2/P3). Défaut 2.
  - `due_date` date, nullable
  - `notes` text, nullable
  - `created_by` uuid, défaut `auth.uid()`
  - `created_at`, `updated_at`, `completed_at` (rempli quand on passe à `done`, vidé sinon)
- `task_members` : `(task_id, user_id)` en clé primaire, avec cascade à la suppression de la tâche.
- RLS : tout utilisateur `authenticated` peut lire, créer, modifier et supprimer `tasks` et `task_members`, à l'image du Sheet partagé.
- **Visibilité des clients (décision de l'utilisateur, option B) :** le timer reste **strictement inchangé** (chacun ne voit que ses clients, via `is_project_member`). Côté tâches seulement, toute l'équipe voit **tous les clients**, grâce à une RPC `list_all_clients()` en `SECURITY DEFINER` qui renvoie `id, name, color, status`. Les policies de `projects` ne bougent pas. La liste sert chaque semaine au point du lundi.
- Création d'un client depuis les tâches : RPC `create_client_for_tasks(p_name text)` en `SECURITY DEFINER`, qui insère dans `projects` (le slug est géré par le trigger) **sans ajouter de membre**. Le client n'apparaît donc dans le timer de personne tant qu'on ne l'y a pas ajouté. Si un client du même nom existe déjà (même nom normalisé), on renvoie son id au lieu d'en créer un. Le builder vérifie que `created_by` et les contraintes de `projects` le permettent : `created_by` = l'utilisateur, sans entrée dans `project_members`.

### Navigation

- À la connexion (web et app), si aucun module n'est mémorisé sur cet appareil, un écran de choix propose deux grandes cartes : **⏱ Timer** et **✅ Tâches**. Le choix est mémorisé localement (`localStorage`) comme module courant, il est effacé à la déconnexion, et le sélecteur de la sidebar le met à jour. Une fois un module mémorisé, `/` y redirige directement.
- Sidebar : un sélecteur **Timer / Tâches** en haut.
  - En mode Timer, la sidebar actuelle reste inchangée.
  - En mode Tâches, elle affiche « Toutes les tâches », « Mes tâches », puis la liste des clients qui ont des tâches ouvertes (tout état sauf `done`). Un clic sur un client filtre le tableau.
- « Mes tâches » = les tâches dont je fais partie de l'équipe (`task_members`). Une tâche sans membre n'apparaît que dans « Toutes ».
- Web : nouvelle route `/taches`, et `/` redirige vers le module mémorisé, ou vers l'écran de choix. App : nouvelle vue `{ type: 'tasks' }`.

### Écran Tâches

- Un tableau proche du Sheet, avec ces colonnes : Client, Sujet, Équipe (pastilles de couleur et prénom), État (badge coloré), Prio, Dead line (en rouge si dépassée), Notes.
- Édition directement dans la ligne :
  - État, Prio et Client par menu déroulant ;
  - Sujet et Notes par clic puis saisie, enregistrés avec Entrée ou en quittant le champ ;
  - Équipe par un menu à cases à cocher (membres de l'app) ;
  - Dead line par un sélecteur de date.
- **+ Nouvelle tâche** ajoute une ligne en haut, avec le client préréglé si un filtre client est actif.
- Filtres : personne (« Mes tâches » en un clic), client, état. Les tâches terminées sont masquées par défaut, avec la bascule « Afficher les terminées ».
- Tri par défaut : priorité, puis dead line (les vides en dernier), puis date de création.
- Suppression avec une confirmation dans la ligne (Oui / Non), comme pour les commentaires.
- Rafraîchissement : rechargement à l'ouverture, au retour sur la fenêtre et avec la flèche ↻. Pas de temps réel.

### Import du Sheet (une seule fois)

- Exporter l'onglet TO DO en CSV : colonnes Clients, Sujet, Équipe (plusieurs noms), État, Prio, Dead line, Notes.
- Faire correspondre :
  - les prénoms de l'équipe aux comptes de l'app (par prénom, en ignorant accents et casse). Un nom sans compte ou ambigu est montré dans le tableau de correspondance, et l'utilisateur choisit (associer à un compte ou ignorer). Un nom ignoré est recopié en fin de notes (« Équipe Sheet : X »), pour ne rien perdre ;
  - les noms de clients aux clients existants (même normalisation que le slug). Les clients introuvables sont créés.
- Avant l'import, **montrer à l'utilisateur le tableau de correspondance** (noms non trouvés, clients à créer) et attendre son accord.
- L'import produit un SQL généré, que l'utilisateur exécute dans Supabase comme les migrations.
- États : « À faire » → `todo`, « En cours » → `in_progress`, « Attente retour » → `waiting`. Une ligne déjà « Terminé » est importée en `done`, avec `completed_at` = date d'import. Tout autre libellé, une Prio inconnue ou une dead line illisible sont signalés dans le tableau de correspondance. Par défaut : `todo`, P2, sans date, et le texte d'origine est recopié dans les notes. Les formats réels (séparateur d'équipe, format des dates, « P1 » ou « 1 ») sont lus sur l'export au moment de l'import (choix du builder).
- Les clients créés par l'import passent par la même logique que `create_client_for_tasks` : `active`, sans membre côté timer.

## Laissé au builder

- Le découpage précis des composants et les styles, en suivant ceux du projet (Tailwind/shadcn sur le web, classes `App.css` dans l'app).
- La mise en forme exacte des badges, dans l'esprit des couleurs du Sheet : Attente retour en orange, En cours en jaune, À faire en gris, Terminé en vert.
