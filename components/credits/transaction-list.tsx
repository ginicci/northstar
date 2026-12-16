import { getFeatureDefinition } from '@/lib/ai/features'
import type { LedgerKind } from '@/lib/db/schema'
import { formatDate } from './ui'

export interface TransactionRow {
  id: string
  delta: number
  balanceAfter: number
  kind: LedgerKind
  featureKey: string | null
  note: string | null
  createdAt: Date
  email?: string | null
}

const kindLabel: Record<LedgerKind, string> = {
  purchase: 'Purchase',
  spend: 'Service',
  refund: 'Refund',
  adjustment: 'Adjustment',
}

function describe(row: TransactionRow) {
  const feature = row.featureKey ? getFeatureDefinition(row.featureKey)?.name : null
  if (row.kind === 'spend' && feature) return feature
  if (row.kind === 'refund' && feature) return `${feature} refund`
  return kindLabel[row.kind]
}

export function TransactionList({ rows, showEmail = false }: { rows: TransactionRow[]; showEmail?: boolean }) {
  if (rows.length === 0) {
    return <p className="border border-border p-6 text-sm text-muted-foreground">No transactions yet.</p>
  }
  return (
    <ul className="flex flex-col border-t border-border">
      {rows.map((row) => (
        <li key={row.id} className="flex items-start justify-between gap-4 border-b border-border py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-sm text-foreground">{describe(row)}</span>
            {showEmail && row.email ? (
              <span className="truncate text-xs text-muted-foreground">{row.email}</span>
            ) : null}
            {row.kind === 'adjustment' && row.note ? (
              <span className="text-xs text-muted-foreground">{row.note}</span>
            ) : null}
            <span className="font-mono text-xs text-muted-foreground">{formatDate(row.createdAt)}</span>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className={`font-mono text-sm ${row.delta > 0 ? 'text-primary' : 'text-foreground'}`}>
              {row.delta > 0 ? `+${row.delta}` : row.delta}
            </span>
            <span className="font-mono text-xs text-muted-foreground">{`bal ${row.balanceAfter}`}</span>
          </div>
        </li>
      ))}
    </ul>
  )
}
