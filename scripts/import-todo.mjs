// Import ponctuel de l'onglet TO DO du Google Sheet « TODO Shebam! » vers la table tasks.
// Usage : node scripts/import-todo.mjs scripts/todo-sheet.tsv [VALIDE=done|todo] > scripts/out/todo-import.sql
// Colonnes (TSV) : Clients, Sujet, Équipe, État, Prio, Dead line, Notes.
// La correspondance prénoms → comptes et noms → clients est faite dans le SQL lui-même
// (sans accents ni casse) ; un client introuvable est créé sans membre côté timer.
import { readFileSync } from 'node:fs'

const [file, valide = 'done'] = process.argv.slice(2)
const STATES = { 'à faire': 'todo', 'en cours': 'in_progress', 'attente retour': 'waiting', 'terminé': 'done', 'validé': valide }
const q = (s) => (s == null || s === '' ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`)
const date = (s) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((s || '').trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null }

const rows = readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).map((l) => {
  const [client, subject, team, state, prio, due, notes] = l.split('\t').map((x) => (x ?? '').trim())
  const extra = []
  let status = STATES[state.toLowerCase()]
  if (!status) { status = 'todo'; if (state) extra.push(`État Sheet : ${state}`) }
  let priority = Number(/^P?([123])$/i.exec(prio)?.[1])
  if (!priority) { priority = 2; if (prio) extra.push(`Prio Sheet : ${prio}`) }
  const d = date(due)
  if (due && !d) extra.push(`Dead line Sheet : ${due}`)
  return { client, subject, team: team.split(/\s*[,/]\s*|\s+et\s+/).filter(Boolean), status, priority, due: d, notes: [notes, ...extra].filter(Boolean).join(' · ') }
})

const values = rows.map((r) => `(${q(r.client)}, ${q(r.subject)}, ARRAY[${r.team.map(q).join(', ')}]::text[], ${q(r.status)}, ${r.priority}, ${r.due ? q(r.due) + '::date' : 'NULL'}, ${q(r.notes)})`)

console.log(`-- Import TODO Shebam (${rows.length} lignes) — généré par scripts/import-todo.mjs
BEGIN;
DROP TABLE IF EXISTS public.todo_import;
CREATE TABLE public.todo_import (client text, subject text, team text[], status text, priority smallint, due date, notes text);
INSERT INTO public.todo_import VALUES
  ${values.join(',\n  ')};

-- Clients : on réutilise l'existant (même nom sans accents/casse), sinon on le crée sans membre côté timer.
-- created_by = le compte de Kaëlig (création faite depuis l'éditeur SQL, sans utilisateur connecté).
INSERT INTO public.projects (name, status, created_by)
SELECT DISTINCT ON (public.project_slug_base(i.client)) i.client, 'active',
       (SELECT id FROM public.profiles WHERE public.project_slug_base(normalize(first_name, NFC)) = 'kaelig' LIMIT 1)
  FROM public.todo_import i
 WHERE i.client IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM public.projects p WHERE public.project_slug_base(p.name) = public.project_slug_base(i.client));

-- Tâches + équipe (prénom sans accents/casse ; un prénom sans compte est recopié dans les notes)
WITH ins AS (
  INSERT INTO public.tasks (client_id, subject, status, priority, due_date, notes)
  SELECT (SELECT p.id FROM public.projects p WHERE public.project_slug_base(p.name) = public.project_slug_base(i.client) ORDER BY p.created_at LIMIT 1),
         i.subject, i.status, i.priority, i.due,
         NULLIF(concat_ws(' · ', i.notes, CASE WHEN cardinality(missing.names) > 0 THEN 'Équipe Sheet : ' || array_to_string(missing.names, ', ') END), '')
    FROM public.todo_import i
    CROSS JOIN LATERAL (
      SELECT coalesce(array_agg(n), '{}') AS names FROM unnest(i.team) n
       WHERE NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE public.project_slug_base(normalize(coalesce(nullif(pr.first_name, ''), split_part(pr.full_name, ' ', 1), ''), NFC)) = public.project_slug_base(normalize(n, NFC)))
    ) missing
  RETURNING id, subject, client_id
)
INSERT INTO public.task_members (task_id, user_id)
SELECT DISTINCT ins.id, pr.id
  FROM ins
  JOIN public.todo_import i ON i.subject = ins.subject
   AND (SELECT p.id FROM public.projects p WHERE public.project_slug_base(p.name) = public.project_slug_base(i.client) ORDER BY p.created_at LIMIT 1) IS NOT DISTINCT FROM ins.client_id
  CROSS JOIN LATERAL unnest(i.team) n
  JOIN public.profiles pr ON public.project_slug_base(normalize(coalesce(nullif(pr.first_name, ''), split_part(pr.full_name, ' ', 1), ''), NFC)) = public.project_slug_base(normalize(n, NFC));

-- Contrôle : prénoms du Sheet sans compte
SELECT DISTINCT n AS prenom_sans_compte FROM public.todo_import, unnest(team) n
 WHERE NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE public.project_slug_base(normalize(coalesce(nullif(pr.first_name, ''), split_part(pr.full_name, ' ', 1), ''), NFC)) = public.project_slug_base(normalize(n, NFC)));
DROP TABLE public.todo_import;
COMMIT;`)
