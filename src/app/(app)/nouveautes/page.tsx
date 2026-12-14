import type { Metadata } from 'next'
import { Fragment, type ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'

export const metadata: Metadata = { title: 'Nouveautés' }

const RELEASES_URL = 'https://api.github.com/repos/KaeligBrl/timetrack/releases?per_page=40'

type Release = { tag_name: string; body: string | null; published_at: string }

async function getReleases(): Promise<Release[] | null> {
  try {
    const res = await fetch(RELEASES_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      next: { revalidate: 600 },
    })
    if (!res.ok) return null
    return (await res.json()) as Release[]
  } catch {
    return null
  }
}

/** Journal des versions Sheb’app, alimenté par les notes générées par la CI. */
export default async function NouveautesPage() {
  const releases = await getReleases()
  const commitSha = process.env.VERCEL_GIT_COMMIT_SHA ?? null

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nouveautés</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Historique des versions de Sheb’app (app Mac / Windows et site).
          {commitSha && <> Site déployé : <span className="font-mono">{commitSha.slice(0, 7)}</span>.</>}
        </p>
      </div>

      {!releases ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Impossible de charger les notes de version pour le moment.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {releases.map((r, i) => (
            <Card key={r.tag_name}>
              <CardContent className="space-y-3 pt-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold tabular-nums">{r.tag_name}</span>
                  {i === 0 && (
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Dernière version</span>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(r.published_at))}
                  </span>
                </div>
                <MiniMarkdown text={r.body ?? ''} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

/** Rendu minimal : titres ###, listes, **gras**, `étiquette`. */
function MiniMarkdown({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = () => {
    if (list.length) {
      blocks.push(
        <ul key={blocks.length} className="list-disc space-y-1 pl-5">
          {list.map((l, i) => <li key={i}>{inline(l)}</li>)}
        </ul>,
      )
    }
    list = []
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) { flush(); continue }
    if (/^#{1,6}\s/.test(line)) {
      flush()
      blocks.push(<h3 key={blocks.length} className="pt-1 text-sm font-semibold">{inline(line.replace(/^#+\s*/, ''))}</h3>)
      continue
    }
    if (/^[-*]\s/.test(line)) { list.push(line.slice(2)); continue }
    flush()
    blocks.push(<p key={blocks.length}>{inline(line)}</p>)
  }
  flush()
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocks.length ? blocks : <p className="text-muted-foreground">Pas de notes pour cette version.</p>}
    </div>
  )
}

function inline(s: string): ReactNode {
  return s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <span key={i} className="ml-1 rounded-full bg-muted px-1.5 py-0.5 align-middle text-[10px] font-semibold text-muted-foreground">
          {part.slice(1, -1)}
        </span>
      )
    }
    return <Fragment key={i}>{part}</Fragment>
  })
}
