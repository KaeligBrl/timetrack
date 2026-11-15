import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatSeconds } from '@/lib/utils'

interface BudgetOverviewCardProps {
  total_allocated_seconds: number
  logged_seconds: number
  consumed_pct: number
}

/**
 * Displays the aggregated budget stats for a project:
 * total allocated time, logged time, remaining time, and a progress bar.
 */
export function BudgetOverviewCard({
  total_allocated_seconds,
  logged_seconds,
  consumed_pct,
}: BudgetOverviewCardProps) {
  const remaining = Math.max(0, total_allocated_seconds - logged_seconds)
  const barWidth = Math.min(consumed_pct, 100)

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Budget global</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Alloué</p>
            <p className="font-medium">
              {(() => {
                const total = Math.max(0, Math.floor(total_allocated_seconds))
                const hours = Math.floor(total / 3600)
                const minutes = Math.floor((total % 3600) / 60)
                const seconds = total % 60
                return `${hours}h ${String(minutes).padStart(2, '0')}min ${String(seconds).padStart(2, '0')}s`
              })()}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Consommé</p>
            <p className="font-mono font-medium">{formatSeconds(logged_seconds)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Restant</p>
            <p className="font-mono font-medium">{formatSeconds(remaining)}</p>
          </div>
        </div>

        {/* Progress bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{consumed_pct}% consommé</span>
            {consumed_pct > 100 && (
              <span className="text-destructive font-medium">Budget dépassé</span>
            )}
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full transition-all ${consumed_pct > 100 ? 'bg-destructive' : 'bg-primary'}`}
              style={{ width: `${barWidth}%` }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
