import { useState } from 'react'

import { FilterChip, PageHeader } from '../../components/ui'
import { useStore } from '../../state/context'
import type { LogAction } from '../../types'

const FILTERS: ('All' | LogAction)[] = ['All', 'Add subject', 'Quick scan', 'Search', 'Confirm', 'Reject', 'Escalate']

const ACTION_COLOR: Partial<Record<LogAction, string>> = {
  Confirm: 'text-confirmed',
  Reject: 'text-silver-muted',
  Escalate: 'text-candidate',
  Alert: 'text-candidate',
}

const COLUMNS = 'grid grid-cols-[110px_110px_130px_minmax(0,1fr)_minmax(0,1.6fr)] gap-4 px-4 py-2.5'

export function ActivityLogPage() {
  const { state } = useStore()
  const [filter, setFilter] = useState<'All' | LogAction>('All')
  const rows = state.log.filter((r) => filter === 'All' || r.action === filter)

  return (
    <div className="flex max-w-[1300px] flex-col gap-[18px] p-6">
      <PageHeader
        label="ACTIVITY LOG · READ-ONLY"
        title={`${rows.length} ENTRIES`}
        action={
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <FilterChip key={f} active={filter === f} onClick={() => setFilter(f)}>
                {f}
              </FilterChip>
            ))}
          </div>
        }
      />

      <div role="table" aria-label="Activity log" className="border border-graphite-700 bg-void-raised/85">
        <div
          role="row"
          className={`${COLUMNS} border-b border-graphite-600 font-mono text-[10px] tracking-[.14em] text-silver-muted`}
        >
          <span>TIME</span>
          <span>OPERATOR</span>
          <span>ACTION</span>
          <span>SUBJECT</span>
          <span>OUTCOME</span>
        </div>
        {rows.map((r, i) => (
          <div
            key={`${r.time}-${r.action}-${i}`}
            role="row"
            className={`${COLUMNS} items-center border-b border-graphite-900 font-mono text-xs`}
          >
            <span className="text-silver-muted">{r.time}</span>
            <span>{r.operator}</span>
            <span className={ACTION_COLOR[r.action] ?? 'text-silver'}>{r.action}</span>
            <span>{r.subject}</span>
            <span className="text-silver-muted">{r.outcome}</span>
          </div>
        ))}
      </div>
      <p className="font-mono text-[11px] text-silver-muted">Entries cannot be edited or deleted.</p>
    </div>
  )
}
