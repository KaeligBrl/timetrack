import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Modal, Spinner } from './ui'

const RELEASES_URL = 'https://api.github.com/repos/KaeligBrl/timetrack/releases?per_page=40'

interface Release {
  tag_name: string
  name: string | null
  body: string | null
  published_at: string
  html_url: string
}

interface Props {
  open: boolean
  onClose: () => void
  currentVersion: string | null
  updateVersion: string | null
  updating: boolean
  onInstall: () => void
}

const versionOf = (tag: string) => tag.replace(/^v/, '')

/** Notes de version publiées par la CI (releases GitHub), version installée mise en évidence. */
export default function ChangelogModal({ open, onClose, currentVersion, updateVersion, updating, onInstall }: Props) {
  const [releases, setReleases] = useState<Release[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    fetch(RELEASES_URL, { headers: { Accept: 'application/vnd.github+json' } })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`GitHub ${r.status}`))))
      .then((data: Release[]) => setReleases(data))
      .catch(e => setError(e instanceof Error ? e.message : String(e)))
  }, [open])

  return (
    <Modal open={open} onClose={onClose} width={560}>
      <div className="modal-header">
        <div className="stack2">
          <h3>Nouveautés de Sheb’app</h3>
          <span className="muted small">
            {currentVersion ? `Version installée : v${currentVersion}` : 'Historique des versions'}
          </span>
        </div>
        <button className="icon-btn" onClick={onClose} title="Fermer">✕</button>
      </div>

      {updateVersion && (
        <div className="changelog-update">
          <span>La version <strong>v{updateVersion}</strong> est disponible.</span>
          <button className="btn btn-accent btn-small" disabled={updating} onClick={onInstall}>
            {updating ? 'Installation…' : 'Mettre à jour'}
          </button>
        </div>
      )}

      <div className="modal-body changelog">
        {error && <p className="error">Impossible de charger les notes de version ({error}).</p>}
        {!releases && !error && <div className="center"><Spinner /></div>}
        {releases?.map(r => {
          const v = versionOf(r.tag_name)
          const installed = v === currentVersion
          return (
            <article key={r.tag_name} className={`changelog-entry${installed ? ' installed' : ''}`}>
              <header className="row gap8">
                <span className="changelog-version">v{v}</span>
                {installed && <span className="status-badge status-accent">Installée</span>}
                {v === updateVersion && <span className="status-badge status-blue">Disponible</span>}
                <span className="spacer" />
                <span className="muted small">
                  {new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(r.published_at))}
                </span>
              </header>
              <MiniMarkdown text={r.body ?? ''} />
            </article>
          )
        })}
      </div>
    </Modal>
  )
}

/** Rendu minimal du Markdown des notes : titres ###, listes, **gras**, `code`. */
function MiniMarkdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>)
    list = []
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) { flush(); continue }
    if (/^#{1,6}\s/.test(line)) { flush(); blocks.push(<h4 key={blocks.length}>{inline(line.replace(/^#+\s*/, ''))}</h4>); continue }
    if (/^[-*]\s/.test(line)) { list.push(line.slice(2)); continue }
    flush()
    blocks.push(<p key={blocks.length}>{inline(line)}</p>)
  }
  flush()
  return <div className="changelog-body">{blocks.length ? blocks : <p className="muted">Pas de notes pour cette version.</p>}</div>
}

function inline(s: string): ReactNode {
  return s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <span key={i} className="changelog-tag">{part.slice(1, -1)}</span>
    return <Fragment key={i}>{part}</Fragment>
  })
}
