import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { enterPage } from './lib/page-motion'
import { invoke } from '@tauri-apps/api/core'
import { getVersion } from '@tauri-apps/api/app'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import * as api from './lib/api'
import { TimerProvider } from './lib/timer'
import type { Member, Project } from './lib/types'
import { displayName } from './lib/types'
import { Avatar, ColorPalette, Field, Modal, readableOn } from './components/ui'
import { parseNum, slugify } from './lib/types'
import Login from './pages/Login'
import { MfaGate } from './components/Mfa'
import FirstPassword from './components/FirstPassword'
import Dashboard from './pages/Dashboard'
import ProjectDetail from './pages/ProjectDetail'
import ProjectsPage from './pages/ProjectsPage'
import ChangelogModal from './components/ChangelogModal'
import TrayTimer from './components/TrayTimer'
import ReminderWatch from './components/ReminderWatch'
import Assistant, { notify } from './components/Assistant'
import TasksPage from './pages/TasksPage'
import { useTodoLive } from './lib/useTodoLive'
import TodoPresence from './components/TodoPresence'
import NotificationCenter from './components/NotificationCenter'
import AccompanimentsPage from './pages/AccompanimentsPage'
import { setFocus } from './lib/focus'
import { loadAvatars } from './lib/avatars'
import type { PresenceUser } from './lib/avatar'
import TaskListsPage from './pages/TaskListsPage'
import AppointmentsPage from './pages/AppointmentsPage'
import QuotesPage from './pages/QuotesPage'
import VaultPage from './pages/VaultPage'
import { openByClient } from './lib/tasks'

const MODULE_KEY = 'shebam_module'
import ReportsPage from './pages/ReportsPage'
import TimerPage from './pages/TimerPage'
import SettingsPage from './pages/SettingsPage'
import ProfilePage from './pages/ProfilePage'
import { Festive, FestiveBanner } from './components/festive'
import './App.css'

type View =
  | { type: 'dashboard' }
  | { type: 'home' }
  | { type: 'tasks'; mine?: boolean; client?: string | null }
  | { type: 'task-lists' }
  | { type: 'appointments' }
  | { type: 'quotes' }
  | { type: 'accompaniments' }
  | { type: 'vault' }
  | { type: 'timer' }
  | { type: 'profile' }
  | { type: 'settings' }
  | { type: 'projects' }
  | { type: 'reports' }
  | { type: 'project'; project: Project }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [pwdDone, setPwdDone] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => subscription.unsubscribe()
  }, [])

  if (loading) return <div className="splash">Chargement…</div>
  if (!session) return <Login />
  const mustChange = !pwdDone && !!session.user.user_metadata?.must_change_password

  return (
    <MfaGate key={session.user.id}>
      {mustChange ? <FirstPassword onDone={() => setPwdDone(true)} /> : (
        <TimerProvider>
          <MainWindow />
        </TimerProvider>
      )}
    </MfaGate>
  )
}

function MainWindow() {
  const [view, setView] = useState<View>(() => {
    let m: string | null = null
    try { m = localStorage.getItem(MODULE_KEY) } catch { /* */ }
    return m === 'tasks' ? { type: 'tasks' } : m === 'timer' ? { type: 'dashboard' } : { type: 'home' }
  })
  const tasksMode = view.type === 'tasks' || view.type === 'task-lists' || view.type === 'appointments' || view.type === 'quotes' || view.type === 'accompaniments'
  const [taskNav, setTaskNav] = useState(0)
  // Animation d'arrivée à chaque changement de page
  const mainRef = useRef<HTMLElement>(null)
  const pageKey = view.type === 'tasks' ? `tasks|${view.mine ? 'm' : ''}|${view.client ?? ''}|${taskNav}` : view.type === 'project' ? `project|${view.project.id}` : view.type
  useLayoutEffect(() => enterPage(mainRef.current), [pageKey])
  const [timerClientsOpen, setTimerClientsOpen] = useState(() => { try { return localStorage.getItem('shebam_timer_clients_open') !== '0' } catch { return true } })
  const toggleTimerClients = () => setTimerClientsOpen(o => { try { localStorage.setItem('shebam_timer_clients_open', o ? '0' : '1') } catch { /* */ } return !o })
  const [agencyOpen, setAgencyOpen] = useState(() => { try { return localStorage.getItem('shebam_agency_clients_open') !== '0' } catch { return true } })
  const toggleAgency = () => setAgencyOpen(o => { try { localStorage.setItem('shebam_agency_clients_open', o ? '0' : '1') } catch { /* */ } return !o })
  const [clientsOpen, setClientsOpen] = useState(() => { try { return localStorage.getItem('shebam_todo_clients_open') === '1' } catch { return false } })
  const toggleClients = () => setClientsOpen(o => { try { localStorage.setItem('shebam_todo_clients_open', o ? '0' : '1') } catch { /* */ } return !o })
  function goModule(m: 'timer' | 'tasks') {
    try { localStorage.setItem(MODULE_KEY, m) } catch { /* */ }
    setView(m === 'tasks' ? { type: 'tasks' } : { type: 'dashboard' })
  }
  const [taskClients, setTaskClients] = useState<{ name: string; open: number }[]>([])
  const loadTaskClients = useCallback(async () => {
    try {
      setTaskClients(openByClient(await api.listTasks()))
    } catch { /* hors ligne */ }
  }, [])
  useEffect(() => { if (tasksMode) loadTaskClients() }, [tasksMode, loadTaskClients])
  useTodoLive(() => { if (tasksMode) loadTaskClients() })
  const [projects, setProjects] = useState<Project[]>([])
  // Clients sans budget (nous-mêmes, associations) : groupe « Agence » au-dessus des clients
  const agency = projects.filter(p => p.no_budget)
  const clients = projects.filter(p => !p.no_budget)
  const [loadingProjects, setLoadingProjects] = useState(true)
  const [userName, setUserName] = useState('Mon profil')
  const [userColor, setUserColor] = useState<string | null>(null)

  // La couleur du profil devient la couleur d'accent de l'interface
  useEffect(() => {
    const root = document.documentElement.style
    const m = userColor?.match(/^#?([0-9a-f]{6})$/i)
    if (m) {
      const n = parseInt(m[1], 16)
      root.setProperty('--accent', `#${m[1]}`)
      root.setProperty('--accent-rgb', `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`)
      root.setProperty('--accent-fg', readableOn(`#${m[1]}`))
    } else {
      root.removeProperty('--accent')
      root.removeProperty('--accent-rgb')
      root.removeProperty('--accent-fg')
    }
  }, [userColor])
  const [updateVersion, setUpdateVersion] = useState<string | null>(null)
  const [updating, setUpdating] = useState(false)
  const [showNewProject, setShowNewProject] = useState(false)
  const [appVersion, setAppVersion] = useState<string | null>(null)
  const [showChangelog, setShowChangelog] = useState(false)

  const [updateError, setUpdateError] = useState<string | null>(null)

  async function installUpdate() {
    setUpdating(true)
    setUpdateError(null)
    try {
      await invoke('install_update')
    } catch (e) {
      setUpdating(false)
      setUpdateError(String(e))
    }
  }

  useEffect(() => { getVersion().then(setAppVersion).catch(() => undefined) }, [])

  const loadProjects = useCallback(async () => {
    try {
      setProjects(await api.getProjects())
    } catch (e) {
      console.error('Projects load error:', e)
    } finally {
      setLoadingProjects(false)
    }
  }, [])

  const [meLive, setMeLive] = useState<PresenceUser | null>(null)
  const loadProfile = useCallback(async () => {
    loadAvatars().catch(() => undefined)
    const p = await api.getProfile().catch(() => null)
    if (p) {
      setUserName(displayName(p, 'Mon profil'))
      setUserColor(p.color ?? null)
      setMeLive({ id: p.id, name: displayName(p, 'Moi'), color: p.color ?? null, avatar_url: p.avatar_url ?? null })
    }
  }, [])

  useEffect(() => {
    loadProjects()
    loadProfile()
  }, [loadProjects, loadProfile])

  // Mises à jour : au lancement, toutes les 10 min, et au retour sur la fenêtre.
  useEffect(() => {
    let last = 0
    const check = () => {
      last = Date.now()
      invoke<string | null>('check_for_update').then(v => {
        if (!v) return
        setUpdateVersion(v)
        // Notification système, une seule fois par version
        let seen: string | null = null
        try { seen = localStorage.getItem('tt_update_notified') } catch { /* */ }
        if (seen !== v) {
          notify('Sheb’app — mise à jour disponible', `La version ${v} est prête. Clique sur « ↑ Mise à jour » dans la barre latérale pour l'installer.`)
          try { localStorage.setItem('tt_update_notified', v) } catch { /* */ }
        }
      }).catch(() => undefined)
    }
    check()
    const id = window.setInterval(check, 10 * 60 * 1000)
    const onFocus = () => { if (Date.now() - last > 60 * 1000) check() }
    window.addEventListener('focus', onFocus)
    return () => { window.clearInterval(id); window.removeEventListener('focus', onFocus) }
  }, [])

  async function exitProject() {
    setView({ type: 'dashboard' })
    await loadProjects()
  }

  const [refreshing, setRefreshing] = useState(false)
  async function refreshProjects() {
    setRefreshing(true)
    try { await loadProjects() } finally { setRefreshing(false) }
  }

  const isProject = (id: string) => view.type === 'project' && view.project.id === id

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <nav className="sidebar-nav">
          <div className="module-switch">
            <button className={!tasksMode && view.type !== 'home' ? 'on' : ''} onClick={() => goModule('timer')}><span className="module-icon" style={{ fontSize: 9, marginRight: 4, verticalAlign: 1 }}>⏱</span>Timer</button>
            <button className={tasksMode ? 'on' : ''} onClick={() => goModule('tasks')}><span className="module-icon" style={{ fontSize: 9, marginRight: 4, verticalAlign: 1 }}>✅</span>To Do</button>
          </div>
          {tasksMode ? (
            <>
              <div className="nav-section">
                <NavItem icon="☰" label="Toutes les tâches" active={view.type === 'tasks' && !view.mine && !view.client} onClick={() => { setTaskNav(n => n + 1); setView({ type: 'tasks' }) }} />
                <NavItem icon="◉" label="Mes tâches" active={view.type === 'tasks' && !!view.mine} onClick={() => { setTaskNav(n => n + 1); setView({ type: 'tasks', mine: true }) }} />
                <NavItem icon="◷" label="Rendez-vous" active={view.type === 'appointments'} onClick={() => setView({ type: 'appointments' })} />
                <NavItem icon="€" label="Devis" active={view.type === 'quotes'} onClick={() => setView({ type: 'quotes' })} />
                <NavItem icon="↻" label="Accompagnements" active={view.type === 'accompaniments'} onClick={() => setView({ type: 'accompaniments' })} />
              </div>
              <div className="nav-section">
                <button className="nav-section-title nav-section-toggle" aria-expanded={clientsOpen} onClick={toggleClients}>
                  <span className={`chevron${clientsOpen ? ' open' : ''}`}>▸</span> Clients ({taskClients.length})
                </button>
                {clientsOpen && (<>
                {taskClients.length === 0 ? <div className="nav-hint">Aucune tâche ouverte</div> : taskClients.map(c => (
                  <NavItem key={c.name} icon="▰" label={`${c.name} (${c.open})`} active={view.type === 'tasks' && view.client === c.name} onClick={() => { setTaskNav(n => n + 1); setView({ type: 'tasks', client: c.name }) }} />
                ))}
                </>)}
              </div>
            </>
          ) : (<>
          <div className="nav-section">
            <NavItem icon="▦" label="Dashboard" active={view.type === 'dashboard'} onClick={() => setView({ type: 'dashboard' })} />
            {projects.length > 0 && (
              <NavItem icon="◷" label="Timer" active={view.type === 'timer'} onClick={() => setView({ type: 'timer' })} />
            )}
          </div>

          {agency.length > 0 && (
            <div className="nav-section">
              <div className="nav-section-title nav-section-title-row">
                <button className="nav-section-toggle" style={{ width: 'auto' }} aria-expanded={agencyOpen} title={agencyOpen ? 'Replier' : 'Déplier'} onClick={toggleAgency}>
                  <span className={`chevron${agencyOpen ? ' open' : ''}`}>▸</span> Agence ({agency.length})
                </button>
              </div>
              {agencyOpen && agency.map(p => (
                <NavItem key={p.id} icon="▰" iconColor={p.color} label={p.name} active={isProject(p.id)} onClick={() => setView({ type: 'project', project: p })} />
              ))}
            </div>
          )}

          <div className="nav-section">
            <div className="nav-section-title nav-section-title-row">
              <span className="row" style={{ gap: 4 }}>
                <button className="nav-section-toggle" style={{ width: 'auto' }} aria-expanded={timerClientsOpen} title={timerClientsOpen ? 'Replier' : 'Déplier'} onClick={toggleTimerClients}>
                  <span className={`chevron${timerClientsOpen ? ' open' : ''}`}>▸</span>
                </button>
                <button className={`nav-section-link${view.type === 'projects' ? ' active' : ''}`} onClick={() => setView({ type: 'projects' })}>Clients ({clients.length})</button>
              </span>
              <span className="row">
              <button className={`nav-add${refreshing ? ' spinning' : ''}`} title="Actualiser la liste des clients" disabled={refreshing} onClick={refreshProjects}>↻</button>
              <button className="nav-add" title="Nouveau client" onClick={() => setShowNewProject(true)}>+</button>
              </span>
            </div>
            {timerClientsOpen && (<>
            {loadingProjects ? (
              <div className="nav-hint">Chargement…</div>
            ) : clients.length === 0 ? (
              <div className="nav-hint">Aucun client</div>
            ) : clients.map(p => (
              <NavItem key={p.id} icon="▰" iconColor={p.color} label={p.name} active={isProject(p.id)} onClick={() => setView({ type: 'project', project: p })} />
            ))}
            </>)}
          </div>

          <div className="nav-section">
            <NavItem icon="▤" label="Rapports" active={view.type === 'reports'} onClick={() => setView({ type: 'reports' })} />
          </div>
          </>)}
        </nav>

        <div className="sidebar-bottom-nav">
          <NavItem icon="⚿" label="Identifiants" active={view.type === 'vault'} onClick={() => setView({ type: 'vault' })} />
          <NavItem icon="⚙" label="Paramètres" active={view.type === 'settings'} onClick={() => setView({ type: 'settings' })} />
        </div>

        {updateVersion && (
          <button
            className="btn-update"
            disabled={updating}
            onClick={installUpdate}
          >
            {updating ? 'Installation…' : `↑ Mise à jour v${updateVersion}`}
          </button>
        )}
        {updateError && (
          <p className="update-error" title={updateError}>
            La mise à jour a échoué. Fermez Sheb’app, glissez-la dans le dossier Applications si ce n'est pas déjà fait, puis réessayez.
            <span>{updateError}</span>
          </p>
        )}

        <div className="sidebar-footer">
          <button className={`sidebar-profile${view.type === 'profile' ? ' active' : ''}`} title="Mon profil" onClick={() => setView({ type: 'profile' })}>
            <Avatar name={userName} size={28} colorIndex={0} hex={userColor} />
            <span className="sidebar-user">{userName}</span>
          </button>
          <NotificationCenter onOpenAccompaniments={() => { try { localStorage.setItem(MODULE_KEY, 'tasks') } catch { /* */ } setView({ type: 'accompaniments' }) }} updateVersion={updateVersion} updating={updating} onInstall={installUpdate} onOpenProject={(id, branchId, commentId) => { const p = projects.find(x => x.id === id); if (p) { setFocus({ branchId, commentId }); try { localStorage.setItem(MODULE_KEY, 'timer') } catch { /* */ } setView(v => v.type === 'project' && v.project.id === p.id ? v : { type: 'project', project: p }) } }} />
          <button className="icon-btn" title="Se déconnecter" onClick={() => { try { localStorage.removeItem(MODULE_KEY) } catch { /* */ } setView({ type: 'home' }); supabase.auth.signOut() }}>⇥</button>
        </div>
        {appVersion && (
          <button className="sidebar-version" title="Voir les nouveautés" onClick={() => setShowChangelog(true)}>
            Sheb’app v{appVersion}{updateVersion ? ' · mise à jour dispo' : ''} — Nouveautés
          </button>
        )}
      </aside>

      <main className="main-content" ref={mainRef}>
        <FestiveBanner client={supabase} />
        {tasksMode && <div className="presence-bar"><TodoPresence me={meLive} /></div>}
        {view.type === 'home' && (
          <div className="page stack16" style={{ alignItems: 'center', paddingTop: 48 }}>
            <h1>Où veux-tu aller ?</h1>
            <div className="home-choice">
              <button className="home-card" onClick={() => goModule('timer')}><span className="big">⏱</span><strong>Timer</strong><span className="muted small">Suivre le temps passé sur les projets clients</span></button>
              <button className="home-card" onClick={() => goModule('tasks')}><span className="big">✅</span><strong>To Do</strong><span className="muted small">Tâches, rendez-vous, devis et accompagnements</span></button>
            </div>
          </div>
        )}
        {view.type === 'tasks' && <TasksPage key={`${view.mine ? 'm' : ''}${view.client ?? ''}${taskNav}`} memberId={view.mine ? '__me__' : null} clientId={view.client ?? null} onChanged={loadTaskClients} onOpenLists={() => setView({ type: 'task-lists' })} />}
        {view.type === 'appointments' && <AppointmentsPage />}
        {view.type === 'quotes' && <QuotesPage />}
        {view.type === 'accompaniments' && <AccompanimentsPage />}
        {view.type === 'vault' && <VaultPage clients={projects.map(p => p.name)} />}
        {view.type === 'task-lists' && <TaskListsPage onBack={() => setView({ type: 'tasks' })} />}
        {view.type === 'dashboard' && (
          <Dashboard
            projects={projects}
            loadingProjects={loadingProjects}
            onSelectProject={p => setView({ type: 'project', project: p })}
            onProjectsChanged={loadProjects}
          />
        )}
        {view.type === 'project' && <ProjectDetail key={view.project.id} project={view.project} onExit={exitProject} />}
        {view.type === 'projects' && (
          <ProjectsPage
            projects={projects}
            loadingProjects={loadingProjects}
            onSelectProject={p => setView({ type: 'project', project: p })}
            onNewProject={() => setShowNewProject(true)}
          />
        )}
        {view.type === 'reports' && <ReportsPage />}
        {view.type === 'timer' && <TimerPage projects={projects} loadingProjects={loadingProjects} />}
        {view.type === 'profile' && <ProfilePage onSignOut={() => supabase.auth.signOut()} onProfileSaved={loadProfile} />}
        {view.type === 'settings' && <SettingsPage onProjectsChanged={loadProjects} onProfileSaved={loadProfile} />}
      </main>

      <TrayTimer />
      <ReminderWatch />
      <Festive client={supabase} />
      <Assistant />

      <ChangelogModal
        open={showChangelog}
        onClose={() => setShowChangelog(false)}
        currentVersion={appVersion}
        updateVersion={updateVersion}
        updating={updating}
        onInstall={installUpdate}
      />

      <NewProjectModal
        open={showNewProject}
        onClose={() => setShowNewProject(false)}
        onCreated={async () => { setShowNewProject(false); await loadProjects() }}
      />
    </div>
  )
}

function NewProjectModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => Promise<void> }) {
  const [name, setName] = useState('')
  const [budget, setBudget] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [users, setUsers] = useState<Member[]>([])
  const [me, setMe] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!open) return
    setName(''); setBudget(''); setColor(null); setError(null); setSelected(new Set())
    api.getAllUsers().then(setUsers).catch(() => setUsers([]))
    api.getUserId().then(setMe)
  }, [open])

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  async function create() {
    if (!name.trim() || !slugify(name)) return
    setCreating(true)
    setError(null)
    try {
      await api.createProject(name.trim(), slugify(name), color, parseNum(budget), Array.from(selected))
      await onCreated()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCreating(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} width={420}>
      <div className="modal-header"><h3>Nouveau client</h3></div>
      <div className="modal-body">
        <Field label="Nom du client">
          <input className="input" autoFocus placeholder="Ex. Planet Motorsport" value={name}
            onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') create() }} />
        </Field>
        <Field label="Budget HT (€) — optionnel">
          <input className="input" placeholder="Ex. 5000" value={budget} onChange={e => setBudget(e.target.value)} />
        </Field>
        <ColorPalette value={color} onChange={setColor} label="Couleur (optionnel)" />
        <div className="field">
          <span className="field-label">Membres</span>
          <div className="member-pick">
            {users.map((u, i) => {
              const isMe = u.id === me
              const on = isMe || selected.has(u.id)
              const label = displayName(u, u.email ?? '?')
              return (
                <label key={u.id} className={`member-pick-row${on ? ' on' : ''}`}>
                  <input type="checkbox" checked={on} disabled={isMe} onChange={() => toggle(u.id)} />
                  <Avatar id={u.id} name={label} size={22} colorIndex={i} hex={u.color} />
                  <span className="grow">{label}{isMe && <span className="muted"> (vous)</span>}</span>
                </label>
              )
            })}
            {users.length === 0 && <span className="muted small">Chargement…</span>}
          </div>
        </div>
        {error && <p className="error">{error}</p>}
      </div>
      <div className="modal-footer">
        <span className="spacer" />
        <button className="btn btn-bordered" onClick={onClose}>Annuler</button>
        <button className="btn btn-accent" disabled={!name.trim() || !slugify(name) || creating} onClick={create}>
          {creating ? '…' : 'Créer'}
        </button>
      </div>
    </Modal>
  )
}

function NavItem({ icon, iconColor, label, active, onClick }: { icon: string; iconColor?: string | null; label: string; active: boolean; onClick: () => void }) {
  return (
    <button className={`nav-item${active ? ' active' : ''}`} onClick={onClick}>
      <span className="nav-icon" style={iconColor && !active ? { color: iconColor } : undefined}>{icon}</span>
      <span className="nav-label">{label}</span>
    </button>
  )
}
