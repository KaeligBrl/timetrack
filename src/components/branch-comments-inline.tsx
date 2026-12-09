'use client'
import { useRef } from 'react'
import { addCommentAction } from '@/app/(app)/clients/[id]/projets/[tacheId]/actions'

export type InlineComment = { id: string; body: string; created_at: string; author: string; color: string | null }

export function BranchCommentsInline({ branchId, projectSlug, comments }: { branchId: string; projectSlug: string; comments: InlineComment[] }) {
  const formRef = useRef<HTMLFormElement>(null)
  return (
    <div className="border-t pt-2 space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">Commentaires ({comments.length})</p>
      {comments.map((c) => (
        <div key={c.id} className="flex items-start gap-2">
          <span className="mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: c.color ?? '#94a3b8' }} />
          <p className="min-w-0 text-xs">
            <span className="font-semibold">{c.author}</span>{' '}
            <span className="text-muted-foreground">· {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(c.created_at))}</span>
            <span className="block whitespace-pre-wrap break-words text-sm">{c.body}</span>
          </p>
        </div>
      ))}
      <form ref={formRef} action={async (fd) => { await addCommentAction(fd); formRef.current?.reset() }} className="flex gap-1.5">
        <input type="hidden" name="branch_id" value={branchId} />
        <input type="hidden" name="project_slug" value={projectSlug} />
        <input name="body" required placeholder="Ajouter un commentaire…" className="h-7 flex-1 rounded-md border border-input bg-transparent px-2 text-xs" />
        <button type="submit" className="h-7 rounded-md border px-2 text-xs hover:bg-muted">Envoyer</button>
      </form>
    </div>
  )
}
