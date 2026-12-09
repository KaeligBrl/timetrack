# Liste des tâches Shebam — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** ajouter un module « Tâches » séparé du timer (web + app Mac/Windows), qui partage seulement la liste des clients, et y reprendre l'onglet TO DO du Google Sheet.

**Architecture :**
- Deux nouvelles tables Supabase (`tasks`, `task_members`) et deux RPC `SECURITY DEFINER` pour lire et créer des clients sans toucher aux règles du timer.
- Une logique pure partagée (`tasks.ts` : libellés, tri, filtres), testée sur le web et copiée telle quelle dans l'app.
- Côté web : une route `/taches`. Côté app : une vue `tasks`. Dans les deux, un écran de choix Timer / Tâches et un sélecteur dans la sidebar.

**Tech Stack :** Next.js (App Router, server actions, Tailwind/shadcn), Tauri v2 + React/Vite, Supabase (Postgres + RLS), Vitest.

**Spec :** `docs/superpowers/specs/2026-12-09-liste-taches-design.md`

## Global Constraints

- Le timer est **strictement inchangé** : aucune policy de `projects`, `branches`, `project_members` ou `time_entries` n'est modifiée.
- Une tâche n'a **aucun lien** avec le timer, à part `client_id` → `projects.id`.
- États : `todo` « À faire », `in_progress` « En cours », `waiting` « Attente retour », `done` « Terminé ». Défaut `todo`.
- Priorités : 1, 2 et 3, affichées « P1 », « P2 », « P3 ». Défaut 2.
- Couleurs des badges : `waiting` orange, `in_progress` jaune, `todo` gris, `done` vert.
- Tri par défaut : priorité croissante, puis dead line croissante (les vides en dernier), puis `created_at` décroissant.
- « Mes tâches » = les tâches où `task_members.user_id = moi`.
- Les tâches terminées sont masquées par défaut.
- Module mémorisé dans `localStorage`, clé `shebam_module`, valeurs `'timer' | 'tasks'`, effacé à la déconnexion.
- Migration `035`, exécutée par l'utilisateur dans Supabase. **Ne jamais pousser avant sa confirmation**, car le push publie la mise à jour auto chez les collègues.
- Interface en français. Commits en Conventional Commits français, terminés par `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Vérifications à chaque tâche :
  - `npx tsc --noEmit -p .` et `npx next build` à la racine ;
  - `cd desktop-windows && npm run build`.

## Review Focus

1. Un utilisateur qui n'est membre d'aucun client du timer voit quand même **tous** les clients dans le sélecteur de client d'une tâche (test : `list_all_clients` en SECURITY DEFINER, vérifié en tâche 1).
2. Créer depuis les tâches un client qui existe déjà avec une autre casse ou d'autres accents (« capelio » contre « Capélio ») renvoie l'id existant, sans doublon (test SQL en tâche 1).
3. Une dead line vide ne doit ni planter le tri ni passer avant les dates (test `sortTasks` en tâche 2).
4. Une tâche sans membre n'apparaît pas dans « Mes tâches », mais apparaît dans « Toutes » (test `filterTasks` en tâche 2).
5. Passer une tâche à `done` remplit `completed_at`, et la repasser à un autre état le vide (trigger SQL, vérifié en tâche 1).

---

### Tâche 1 : migration 035 (tables, RLS, RPC)

**Files :**
- Create : `supabase/migrations/035_tasks.sql`

**Interfaces :**
- Produit :
  - la table `public.tasks(id uuid pk default gen_random_uuid(), client_id uuid null references projects(id) on delete set null, subject text not null check (length(trim(subject))>0), status text not null default 'todo' check (status in ('todo','in_progress','waiting','done')), priority smallint not null default 2 check (priority between 1 and 3), due_date date, notes text, created_by uuid default auth.uid() references auth.users(id) on delete set null, created_at timestamptz default now(), updated_at timestamptz default now(), completed_at timestamptz)` ;
  - la table `public.task_members(task_id uuid references tasks(id) on delete cascade, user_id uuid references auth.users(id) on delete cascade, primary key(task_id,user_id))` ;
  - `list_all_clients() returns table(id uuid, name text, color text, status text)` ;
  - `create_client_for_tasks(p_name text) returns uuid`.

- [ ] **Étape 1 : écrire la migration.**
  - RLS activée sur les deux tables, avec des policies `select/insert/update/delete to authenticated using (true) with check (true)`.
  - Trigger `BEFORE UPDATE` sur `tasks` : met `updated_at = now()`, et `completed_at = now()` quand `status` passe à `done` (`null` quand il le quitte).
  - Index sur `tasks(client_id)` et `task_members(user_id)`.
  - `create_client_for_tasks` compare `public.project_slug_base(p_name)` à `public.project_slug_base(name)` des clients existants. S'il en trouve un, il renvoie son id. Sinon, il fait `INSERT INTO projects(name, status, created_by) VALUES (trim(p_name),'active',auth.uid())` et renvoie l'id, **sans toucher à `project_members`**.
  - Les deux RPC : `SECURITY DEFINER SET search_path = public`, avec `GRANT EXECUTE ... TO authenticated`.
- [ ] **Étape 2 : relire les contraintes de `projects`** (colonnes NOT NULL, triggers dans `001` à `034`) pour que l'INSERT minimal passe. Ajuster les colonnes fournies si besoin.
- [ ] **Étape 3 : copier le SQL avec `pbcopy`** et demander à l'utilisateur de l'exécuter. Ajouter un bloc de vérification à exécuter après :
  ```sql
  select count(*) from public.list_all_clients();          -- = nombre total de clients
  select public.create_client_for_tasks('capelio') = public.create_client_for_tasks('Capélio'); -- true
  ```
- [ ] **Étape 4 : commit local** `feat: tables des tâches et accès aux clients (migration 035)`, sans pousser.

### Tâche 2 : logique pure partagée `tasks.ts`

**Files :**
- Create : `src/lib/tasks.ts`, `src/lib/tasks.test.ts`
- Create : `desktop-windows/src/lib/tasks.ts` (copie exacte de `src/lib/tasks.ts`)

**Interfaces :**
- Produit (dans les deux fichiers) :
  - `type TaskStatus = 'todo' | 'in_progress' | 'waiting' | 'done'`
  - `interface Task { id: string; client_id: string | null; subject: string; status: TaskStatus; priority: 1 | 2 | 3; due_date: string | null; notes: string | null; created_at: string; completed_at: string | null; member_ids: string[] }`
  - `const STATUS_LABEL: Record<TaskStatus, string>` et `const STATUS_ORDER: TaskStatus[] = ['todo','in_progress','waiting','done']`
  - `const STATUS_TONE: Record<TaskStatus, 'grey' | 'yellow' | 'orange' | 'green'>`
  - `sortTasks(tasks: Task[]): Task[]`
  - `filterTasks(tasks: Task[], f: { me?: string | null; memberId?: string | null; clientId?: string | null; status?: TaskStatus | null; showDone?: boolean }): Task[]`
  - `isOverdue(t: Task, today?: string): boolean`, vrai si `due_date < today` et `status !== 'done'`

- [ ] **Étape 1 : tests qui échouent** dans `src/lib/tasks.test.ts` :
  ```ts
  it('trie par prio puis dead line, vides en dernier', () => {
    const r = sortTasks([t({id:'a',priority:2,due_date:null}), t({id:'b',priority:1,due_date:'2026-12-20'}), t({id:'c',priority:2,due_date:'2026-12-10'})])
    expect(r.map(x=>x.id)).toEqual(['b','c','a'])
  })
  it('masque les terminées par défaut', () => {
    expect(filterTasks([t({status:'done'}), t({id:'x'})], {}).map(x=>x.id)).toEqual(['x'])
  })
  it('« Mes tâches » exclut les tâches sans membre', () => {
    expect(filterTasks([t({id:'a',member_ids:[]}), t({id:'b',member_ids:['me']})], { memberId:'me' }).map(x=>x.id)).toEqual(['b'])
  })
  it('en retard seulement si non terminée', () => {
    expect(isOverdue(t({due_date:'2026-12-01'}), '2026-12-09')).toBe(true)
    expect(isOverdue(t({due_date:'2026-12-01', status:'done'}), '2026-12-09')).toBe(false)
  })
  ```
  `t()` est une petite fabrique locale avec des valeurs par défaut valides.
- [ ] **Étape 2 :** `npx vitest run src/lib/tasks.test.ts` doit échouer (module absent).
- [ ] **Étape 3 :** implémenter `src/lib/tasks.ts`, puis le copier dans `desktop-windows/src/lib/tasks.ts`.
- [ ] **Étape 4 :** `npx vitest run src/lib/tasks.test.ts` doit passer.
- [ ] **Étape 5 : commit** `feat: logique partagée des tâches (tri, filtres)`.

### Tâche 3 : web, données et page `/taches`

**Files :**
- Create : `src/lib/tasks-data.ts` (lecture côté serveur)
- Create : `src/app/(app)/taches/page.tsx`, `src/app/(app)/taches/actions.ts`
- Create : `src/components/tasks-table.tsx` (client)

**Interfaces :**
- Consomme : `Task`, `sortTasks`, `filterTasks`, `STATUS_*` et `isOverdue` (tâche 2), ainsi que les RPC de la tâche 1.
- Produit :
  - `getTasks(supabase): Promise<Task[]>` (tasks + task_members agrégés en `member_ids`) ;
  - `getAllClients(supabase): Promise<{ id: string; name: string; color: string | null }[]>`, via `rpc('list_all_clients')` (appel non typé, comme ailleurs dans le projet) ;
  - `getTeam(supabase): Promise<{ id: string; name: string; color: string | null }[]>`, depuis `profiles`, avec un nom au format prénom + nom (même logique que `displayName`) ;
  - les server actions `createTaskAction(fd)`, `updateTaskAction(fd)` (un champ à la fois : `field` ∈ `client_id|subject|status|priority|due_date|notes`, plus `value`), `setTaskMembersAction(fd)` (`task_id`, `member_ids` séparés par des virgules), `deleteTaskAction(fd)` et `createClientForTasksAction(fd)` qui renvoie `{ id }`. Chacune finit par `revalidatePath('/taches')`.

- [ ] **Étape 1 : la page** lit `searchParams` (`?client=…&moi=1&etat=…&terminees=1`) et passe `tasks`, `clients`, `team`, `currentUserId` et les filtres à `TasksTable`.
- [ ] **Étape 2 : `TasksTable`.**
  - Le tableau a les colonnes Client, Sujet, Équipe, État, Prio, Dead line, Notes, plus une colonne d'actions.
  - Édition dans la ligne :
    - `<select>` pour État, Prio et Client (le Client propose « + Nouveau client… », qui appelle `createClientForTasksAction` puis sélectionne le client créé) ;
    - champ texte pour Sujet et Notes (enregistré avec Entrée ou au blur) ;
    - `<input type="date">` pour la dead line, en rouge si `isOverdue` ;
    - menu à cases à cocher pour l'Équipe.
  - **+ Nouvelle tâche** crée la tâche « Nouvelle tâche » avec le client du filtre actif, puis met le Sujet en édition.
  - La barre de filtres (Toutes / Mes tâches, client, état, bascule « Afficher les terminées ») met à jour l'URL.
  - Supprimer passe par une confirmation dans la ligne « Supprimer ? Oui / Non ».
- [ ] **Étape 3 :** `npx tsc --noEmit -p .` et `npx next build` doivent passer sans erreur, avec `/taches` listée.
- [ ] **Étape 4 : commit** `feat(web): page Tâches`.

### Tâche 4 : web, choix du module et sidebar

**Files :**
- Create : `src/app/(app)/accueil/page.tsx` (écran de choix), `src/components/module-switch.tsx` (client)
- Modify : `src/app/page.tsx`, `src/components/sidebar.tsx`, le bouton ou l'action de déconnexion existants (efface `shebam_module`)

**Interfaces :**
- Consomme : la route `/taches` (tâche 3) et `getAllClients`/`getTasks` pour la sidebar.
- Produit : `ModuleSwitch` (sélecteur « ⏱ Timer / ✅ Tâches », qui écrit `shebam_module` et navigue vers `/dashboard` ou `/taches`).

- [ ] **Étape 1 :** `/` redirige vers `/accueil`. `/accueil` est une page client : si `localStorage.shebam_module` vaut `tasks`, elle fait `router.replace('/taches')` ; si elle vaut `timer`, `router.replace('/dashboard')`. Sinon, elle affiche deux grandes cartes Timer / Tâches, qui mémorisent le choix puis naviguent.
- [ ] **Étape 2 : la sidebar.**
  - Elle affiche `ModuleSwitch` en haut.
  - Si le chemin commence par `/taches`, elle montre « Toutes les tâches », « Mes tâches » (`/taches?moi=1`), puis les clients qui ont au moins une tâche non `done`, chacun vers `/taches?client=<id>`.
  - Sinon, elle garde la sidebar actuelle telle quelle.
- [ ] **Étape 3 :** à la déconnexion, faire `localStorage.removeItem('shebam_module')`.
- [ ] **Étape 4 :** `npx tsc` et `npx next build` doivent passer, puis commit `feat(web): choix Timer / Tâches à la connexion`.

### Tâche 5 : app, données et écran Tâches

**Files :**
- Modify : `desktop-windows/src/lib/api.ts` (section « Tâches (liste) »)
- Create : `desktop-windows/src/pages/TasksPage.tsx`
- Modify : `desktop-windows/src/App.css` (classes `.tasks-table`, `.badge-grey|yellow|orange|green`)

**Interfaces :**
- Consomme : la tâche 2 (`desktop-windows/src/lib/tasks.ts`) et les RPC de la tâche 1.
- Produit dans `api.ts` :
  - `listTasks(): Promise<Task[]>`
  - `listAllClients()`, via `rpcFetch('list_all_clients', {})`
  - `listTeam()`
  - `createTask(input: Partial<Task>): Promise<string>`
  - `updateTask(id, patch: Partial<Omit<Task,'id'|'member_ids'>>)`
  - `setTaskMembers(id, ids: string[])` (supprime puis réinsère)
  - `deleteTask(id)`
  - `createClientForTasks(name): Promise<string>`, via `rpcFetch`
  - le composant par défaut `TasksPage({ filter }: { filter: { memberId?: string | null; clientId?: string | null } })`

- [ ] **Étape 1 :** implémenter l'API, puis `TasksPage` avec le même comportement que `TasksTable` côté web (tâche 3, étape 2). Les filtres sont gérés en state, et le rechargement se fait à l'ouverture, au focus de la fenêtre et via ↻.
- [ ] **Étape 2 :** `cd desktop-windows && npx tsc --noEmit -p . && npm run build` doit passer.
- [ ] **Étape 3 : commit** `feat(app): écran Tâches`.

### Tâche 6 : app, choix du module et sidebar

**Files :**
- Modify : `desktop-windows/src/App.tsx`

**Interfaces :**
- Consomme : `TasksPage` (tâche 5).
- Produit : la vue `{ type: 'tasks'; memberId?: string | null; clientId?: string | null }` et la vue `{ type: 'home' }` (écran de choix).

- [ ] **Étape 1 :** au chargement après connexion, `shebam_module` décide de la vue de départ : `tasks` donne `{type:'tasks'}`, `timer` donne `{type:'dashboard'}`, et une valeur absente donne `{type:'home'}`, avec deux grandes cartes.
- [ ] **Étape 2 : la sidebar.**
  - Un sélecteur Timer / Tâches en haut.
  - En mode tâches, elle montre « Toutes les tâches », « Mes tâches », puis les clients qui ont des tâches ouvertes (chargés via `listTasks` et `listAllClients`).
  - En mode timer, elle reste la sidebar actuelle.
  - À la déconnexion, effacer `shebam_module`.
- [ ] **Étape 3 :** `npm run build` doit passer, puis commit `feat(app): choix Timer / Tâches et sidebar`.

### Tâche 7 : import ponctuel de l'onglet TO DO

**Files :**
- Create : `scripts/import-todo.mjs` (Node, sans dépendance)

**Interfaces :**
- Consomme : un CSV exporté de l'onglet TO DO (Fichier → Télécharger → CSV), avec les colonnes Clients, Sujet, Équipe, État, Prio, Dead line, Notes (la ligne d'en-tête est repérée par « Sujet »), ainsi qu'un JSON des comptes et des clients exporté depuis Supabase par l'utilisateur (requête fournie par le script).
- Produit : `scripts/out/todo-mapping.md` (tableau de correspondance) et `scripts/out/todo-import.sql`.

- [ ] **Étape 1 :** le script normalise les noms (minuscules, sans accents, comme `project_slug_base`).
  - Prénoms de l'équipe → `profiles.first_name`. Les noms sans compte ou ambigus sont listés.
  - Clients → clients existants. Les introuvables sont « à créer ».
  - États : « À faire » → `todo`, « En cours » → `in_progress`, « Attente retour » → `waiting`, « Terminé » → `done`.
  - Prio : « P1 », « P2 », « P3 » (ou « 1 », « 2 », « 3 »).
  - Dates : `JJ/MM/AAAA` donne une date ISO.
  - Une valeur inconnue prend le défaut (`todo`, 2, sans date), et le texte d'origine s'ajoute aux notes. Un nom d'équipe ignoré s'ajoute aux notes sous la forme « Équipe Sheet : X ».
- [ ] **Étape 2 :** exporter le CSV depuis le Sheet. Lancer le script, puis **montrer `todo-mapping.md` à l'utilisateur et attendre son accord**, en corrigeant les correspondances s'il le demande.
- [ ] **Étape 3 :** générer `todo-import.sql`. Les clients manquants sont créés via `select public.create_client_for_tasks(...)`, et toutes les insertions tiennent dans une seule transaction. Le copier avec `pbcopy` pour que l'utilisateur l'exécute.
- [ ] **Étape 4 :** ajouter `scripts/out/` à `.gitignore`, puis commit `chore: script d'import de la TODO Shebam`.

### Tâche 8 : livraison

- [ ] Une fois la migration 035 confirmée par l'utilisateur et les vérifications passées, `git push`. Le web se redéploie, et la CI publie la mise à jour de l'app.
