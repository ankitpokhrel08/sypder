import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { media } from '../../api/client'
import type { Subject } from '../../api/types'
import { Photo } from '../../components/Photo'
import { Button, FilterChip, PageHeader, Tag } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatTimestamp } from '../../lib/format'
import { useStore } from '../../state/context'
import { statusStyle } from './status'

const FILTERS = ['All', 'Recently seen', 'Watching', 'Has alerts'] as const
type Filter = (typeof FILTERS)[number]

function matchesFilter(subject: Subject, filter: Filter): boolean {
  if (filter === 'Recently seen') return subject.status === 'seen'
  if (filter === 'Watching') return subject.status === 'watching'
  if (filter === 'Has alerts') return subject.alert_count > 0
  return true
}

function matchesQuery(subject: Subject, query: string): boolean {
  const haystack = [subject.name, subject.alias, subject.id, ...subject.tags].join(' ').toLowerCase()
  return haystack.includes(query.trim().toLowerCase())
}

export function WatchlistPage() {
  const { state, actions } = useStore()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('All')

  const subjects = state.subjects.filter((s) => matchesFilter(s, filter) && matchesQuery(s, query))

  return (
    <div className="flex max-w-[1400px] flex-col gap-[18px] p-6">
      <PageHeader
        label="WATCHLIST"
        title={<span className="text-2xl">{state.subjects.length} SUBJECTS</span>}
        action={
          <Button variant="primary" className="h-10 px-[18px] text-[11px]" onClick={() => navigate('/add')}>
            ＋ ADD SUBJECT
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, alias, ID or tag"
          aria-label="Search subjects"
          className="h-[38px] max-w-[420px] min-w-[240px] flex-1 border border-graphite-600 bg-graphite-900 px-3 text-[13px] outline-none focus:border-signal"
        />
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <FilterChip key={f} active={filter === f} onClick={() => setFilter(f)}>
              {f}
            </FilterChip>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3.5">
        {subjects.map((subject) => (
          <SubjectCard
            key={subject.id}
            subject={subject}
            onOpen={() => navigate(`/watchlist/${subject.id}`)}
            onRemove={() => {
              if (window.confirm(`Remove ${subject.id} · ${subject.name} and their reference photo?`)) {
                void actions.deleteSubject(subject.id)
              }
            }}
          />
        ))}
      </div>

      {subjects.length === 0 && (
        <div className="border border-dashed border-graphite-600 p-10 text-center font-mono text-xs text-silver-muted">
          {state.subjects.length === 0
            ? 'The watchlist is empty. Add a subject from one photo.'
            : `No subjects match “${query}”.`}
        </div>
      )}
    </div>
  )
}

function SubjectCard({ subject, onOpen, onRemove }: { subject: Subject; onOpen: () => void; onRemove: () => void }) {
  const status = statusStyle(subject.status)
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full cursor-pointer cut-tr-12 flex-col border border-graphite-700 bg-graphite-900/80 text-left hover:border-silver-muted hover:bg-graphite-800"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-hatch">
          <Photo src={media.subjectPhoto(subject)} alt={subject.name} shape="card" grayscale />
          <span
            className={cn(
              'absolute top-2 left-2 border bg-void/80 px-[7px] py-0.5 font-mono text-[10px] tracking-[.08em]',
              status.border,
              status.text,
            )}
          >
            {status.long}
          </span>
        </div>
        <div className="flex flex-col gap-2 px-3.5 pt-3 pb-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm font-semibold">{subject.name}</span>
            <span className="font-mono text-[10px] text-silver-muted">{subject.id}</span>
          </div>
          <div className="flex flex-wrap gap-[5px]">
            {subject.tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </div>
          <div className="flex justify-between border-t border-graphite-700 pt-2 font-mono text-[10px] text-silver-muted">
            <span>
              LAST SEEN <b className="font-medium text-silver">{formatTimestamp(subject.last_seen)}</b>
            </span>
            <span>
              ALERTS <b className="font-medium text-silver">{subject.alert_count}</b>
            </span>
          </div>
        </div>
      </button>
      <button
        type="button"
        onClick={onRemove}
        title="Remove from watchlist"
        aria-label={`Remove ${subject.name} from the watchlist`}
        className="absolute top-2 right-2 flex h-[26px] w-[26px] cursor-pointer items-center justify-center border border-graphite-600 bg-void/80 font-mono text-xs text-silver-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:border-signal hover:text-signal"
      >
        ✕
      </button>
    </div>
  )
}
