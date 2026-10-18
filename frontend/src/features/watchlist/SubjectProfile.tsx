import { Navigate, useNavigate, useParams } from 'react-router-dom'

import { Silhouette } from '../../components/Silhouette'
import { SectionLabel, Tag, TextLink } from '../../components/ui'
import { PAST_ALERTS } from '../../data/mock'
import { cn } from '../../lib/cn'
import { useStore } from '../../state/context'
import { subjectById } from '../../state/selectors'
import type { AlertStatus } from '../../types'
import { alertStatusChip, statusStyle } from './status'

interface HistoryRow {
  id: string
  time: string
  camera: string
  similarity: number
  status: AlertStatus
}

export function SubjectProfile() {
  const { subjectId = '' } = useParams()
  const { state } = useStore()
  const navigate = useNavigate()
  const subject = subjectById(state, subjectId)

  if (!subject) return <Navigate to="/watchlist" replace />

  const history: HistoryRow[] = [
    ...state.alerts
      .filter((a) => a.subjectId === subject.id)
      .map((a) => ({ id: a.id, time: `18 Oct · ${a.time}`, camera: a.cameraName, similarity: a.similarity, status: a.status })),
    ...(PAST_ALERTS[subject.id] ?? []),
  ]
  const count = (match: (s: AlertStatus) => boolean) => history.filter((h) => match(h.status)).length
  const status = statusStyle(subject.status)

  return (
    <div className="flex max-w-[1300px] flex-col gap-[18px] p-6">
      <div>
        <TextLink onClick={() => navigate('/watchlist')}>← WATCHLIST</TextLink>
      </div>
      <div className="grid grid-cols-[320px_minmax(0,1fr)] gap-5">
        <aside className="flex cut-14 flex-col gap-3.5 border border-graphite-700 bg-graphite-900/80 p-4">
          <SectionLabel>// SUBJECT PROFILE</SectionLabel>
          <div className="relative aspect-[4/5] overflow-hidden border border-graphite-600 bg-hatch">
            <Silhouette shape="portrait" head={subject.tone.head} body={subject.tone.body} />
            <span className="absolute bottom-2 left-2 bg-void/80 px-[7px] py-0.5 font-mono text-[10px] text-silver-muted">
              REFERENCE PHOTO 1 / 1
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-display text-lg tracking-[.06em]">{subject.name}</span>
            <span className="font-mono text-xs text-silver-muted">
              {subject.id} · alias {subject.alias}
            </span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs [&_dd]:font-mono [&_dt]:text-silver-muted">
            <dt>Added by</dt>
            <dd>{subject.addedBy}</dd>
            <dt>Added</dt>
            <dd>{subject.addedAt}</dd>
            <dt>Status</dt>
            <dd className={status.text}>{status.long}</dd>
          </dl>
          <div className="flex flex-wrap gap-[5px]">
            {subject.tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </div>
          <div className="border-l-2 border-graphite-600 bg-void-raised p-2.5 text-xs leading-normal">
            {subject.note}
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            <Count label="✓ CONFIRMED" value={count((s) => s === 'confirmed')} className="text-confirmed" />
            <Count label="✕ REJECTED" value={count((s) => s === 'rejected')} className="text-silver-muted" />
            <Count
              label="◇ UNVERIFIED"
              value={count((s) => s === 'unverified' || s === 'escalated')}
              className="text-candidate"
            />
          </div>

          <section className="flex flex-col border border-graphite-700 bg-graphite-900/70 p-4">
            <SectionLabel className="mb-3">// ALERT HISTORY</SectionLabel>
            {history.length === 0 && (
              <p className="border-t border-graphite-700 pt-3 font-mono text-[11px] text-silver-muted">
                No sightings yet. Still watching.
              </p>
            )}
            {history.map((h) => {
              const chip = alertStatusChip(h.status)
              return (
                <div
                  key={h.id}
                  className="grid grid-cols-[18px_64px_minmax(0,1fr)_auto] items-center gap-3.5 border-t border-graphite-700 py-3"
                >
                  <span className={cn('ml-1 h-2.5 w-2.5 rotate-45 border-[1.5px]', chip.border)} />
                  <span className="relative h-12 w-16 overflow-hidden bg-graphite-800">
                    <Silhouette shape="thumb" head="#55555F" body="#3A3A44" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-[3px] font-mono">
                    <span className="text-xs">
                      {h.id} · {h.camera}
                    </span>
                    <span className="text-[11px] text-silver-muted">
                      {h.time} · similarity {h.similarity.toFixed(2)}
                    </span>
                  </span>
                  <span
                    className={cn('border px-2 py-0.5 font-mono text-[10px] tracking-[.08em]', chip.border, chip.text)}
                  >
                    {chip.label}
                  </span>
                </div>
              )
            })}
          </section>
        </div>
      </div>
    </div>
  )
}

function Count({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <div className="border border-graphite-700 bg-graphite-900/70 p-3.5">
      <div className="font-mono text-[10px] tracking-[.12em] text-silver-muted">{label}</div>
      <div className={cn('mt-1.5 font-mono text-[28px]', className)}>{value}</div>
    </div>
  )
}
