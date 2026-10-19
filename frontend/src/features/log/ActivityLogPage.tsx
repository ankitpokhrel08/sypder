import { useEffect, useState } from 'react'

import { api } from '../../api/client'
import type { AuditEntry } from '../../api/types'
import { FilterChip, PageHeader } from '../../components/ui'
import { formatTimestamp } from '../../lib/format'
import { useStore } from '../../state/context'

const FILTERS = ['All', 'Add subject', 'Quick scan', 'Search', 'Alert', 'Confirm', 'Reject', 'Escalate']

const ACTION_COLOR: Record<string, string> = {
  Confirm: 'text-confirmed',
  Reject: 'text-silver-muted',
  Escalate: 'text-candidate',
  Alert: 'text-candidate',
}

const COLUMNS = 'grid grid-cols-[140px_110px_120px_110px_minmax(0,1fr)] gap-4 px-4 py-2.5'

export function ActivityLogPage() {
  const { state } = useStore()
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [filter, setFilter] = useState('All')
  // Refresh whenever something that writes to the log happens.
  const version = `${state.alerts.map((a) => a.status).join()}|${state.subjects.length}|${Object.keys(state.scans).length}`

  useEffect(() => {
    api.audit().then(setEntries, () => setEntries([]))
  }, [version])

  const rows = entries.filter((r) => filter === 'All' || r.action === filter)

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
        <div role="row" className={`${COLUMNS} border-b border-graphite-600 font-mono text-[10px] tracking-[.14em] text-silver-muted`}>
          <span>TIME</span>
          <span>OPERATOR</span>
          <span>ACTION</span>
          <span>SUBJECT</span>
          <span>OUTCOME</span>
        </div>
        {rows.map((r, i) => (
          <div key={`${r.time}-${i}`} role="row" className={`${COLUMNS} items-center border-b border-graphite-900 font-mono text-xs`}>
            <span className="text-silver-muted">{formatTimestamp(r.time)}</span>
            <span className="truncate" title={r.operator === 'system' ? 'Done automatically by SPYDER' : 'Signed-in operator'}>
              {r.operator === 'system' ? 'SPYDER (auto)' : r.operator}
            </span>
            <span className={ACTION_COLOR[r.action] ?? 'text-silver'}>{r.action}</span>
            <span>{r.subject}</span>
            <span className="text-silver-muted">{r.outcome}</span>
          </div>
        ))}
        {rows.length === 0 && <div className="p-4 font-mono text-xs text-silver-muted">No entries.</div>}
      </div>
      <p className="font-mono text-[11px] text-silver-muted">
        Entries cannot be edited or deleted. OPERATOR is the person signed in when the action
        happened; SPYDER (auto) marks things the system did by itself, such as raising an alert.
      </p>
    </div>
  )
}
