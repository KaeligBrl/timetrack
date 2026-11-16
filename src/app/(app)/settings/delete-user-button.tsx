'use client'

import { Button } from '@/components/ui/button'
import { deleteUserAction } from './actions'

export function DeleteUserButton({ userId, name }: { userId: string; name: string }) {
  return (
    <form action={deleteUserAction}>
      <input type="hidden" name="user_id" value={userId} />
      <Button
        type="submit"
        size="sm"
        variant="destructive"
        onClick={(e) => {
          if (!confirm('Supprimer le compte de ' + name + ' ?\nCette action est irreversible.')) {
            e.preventDefault()
          }
        }}
      >
        Supprimer
      </Button>
    </form>
  )
}
