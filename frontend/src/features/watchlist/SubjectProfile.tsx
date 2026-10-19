import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

import { api, media } from '../../api/client'
import type { AlertStatus, SubjectDetail } from '../../api/types'
import { Photo } from '../../components/Photo'
import { Button, SectionLabel, Tag, TextLink } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatPercent, formatTimestamp } from '../../lib/format'
import { useStore } from '../../state/context'
import { alertStatusChip, statusStyle } from './status'

export function SubjectProfile() {
  const { subjectId = '' } = useParams()
  const { state, actions } = useStore()
  const navigate = useNavigate()
  const [detail, setDetail] = useState<SubjectDetail | null>(null)
  const [missing, setMissing] = useState(false)
  const alertsVersion = state.alerts.filter((a) => a.subject_id === subjectId).map((a) => a.status).join()

  useEffect(() => {
    api.subject(subjectId).then(setDetail, () => setMissing(true))
  }, [subjectId, alertsVersion])

  if (missing) {
    return (
      <div className="p-6 font-mono text-xs text-silver-muted">
        No subject {subjectId}. <TextLink onClick={() => navigate('/watchlist')}>← WATCHLIST</TextLink>
      </div>
    )
  }
  if (!detail) return <div className="p-6 font-mono text-xs text-silver-muted">Loading {subjectId}…</div>

  const count = (match: (s: AlertStatus) => boolean) => detail.history.filter((h) => match(h.status)).length
  const status = statusStyle(detail.status)
  const remove = async () => {
    if (!window.confirm(`Remove ${detail.id} · ${detail.name} and their reference photo?`)) return
    await actions.deleteSubject(detail.id)
    navigate('/watchlist')
  }

  return (
    <div className="flex max-w-[1300px] flex-col gap-[18px] p-6">
      <div>
        <TextLink onClick={() => navigate('/watchlist')}>← WATCHLIST</TextLink>
      </div>
      <div className="grid grid-cols-[320px_minmax(0,1fr)] gap-5">
        <aside className="flex cut-14 flex-col gap-3.5 border border-graphite-700 bg-graphite-900/80 p-4">
          <SectionLabel>// SUBJECT PROFILE</SectionLabel>
          <div className="relative aspect-[4/5] overflow-hidden border border-graphite-600 bg-hatch">
            <Photo src={media.subjectPhoto(detail.id)} alt={detail.name} shape="portrait" />
            <span className="absolute bottom-2 left-2 bg-void/80 px-[7px] py-0.5 font-mono text-[10px] text-silver-muted">
              REFERENCE PHOTO · QUALITY {formatPercent(detail.quality)}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-display text-lg tracking-[.06em]">{detail.name}</span>
            <span className="font-mono text-xs text-silver-muted">
              {detail.id}
              {detail.alias && ` · alias ${detail.alias}`}
            </span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs [&_dd]:font-mono [&_dt]:text-silver-muted">
            <dt>Added by</dt>
            <dd>{detail.added_by}</dd>
            <dt>Added</dt>
            <dd>{formatTimestamp(detail.added_at)}</dd>
            <dt>Status</dt>
            <dd className={status.text}>{status.long}</dd>
          </dl>
          <div className="flex flex-wrap gap-[5px]">
            {detail.tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </div>
          {detail.notes && (
            <div className="border-l-2 border-graphite-600 bg-void-raised p-2.5 text-xs leading-normal">{detail.notes}</div>
          )}
          <Button className="mt-auto h-9 text-silver-muted hover:border-signal hover:text-signal" onClick={() => void remove()}>
            REMOVE FROM WATCHLIST
          </Button>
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
            {detail.history.length === 0 && (
              <p className="border-t border-graphite-700 pt-3 font-mono text-[11px] text-silver-muted">
                No sightings yet. Still watching.
              </p>
            )}
            {detail.history.map((h) => {
              const chip = alertStatusChip(h.status)
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => actions.openAlert(h.id)}
                  className="grid cursor-pointer grid-cols-[18px_64px_minmax(0,1fr)_auto] items-center gap-3.5 border-t border-graphite-700 py-3 text-left hover:bg-graphite-800/50"
                >
                  <span className={cn('ml-1 h-2.5 w-2.5 rotate-45 border-[1.5px]', chip.border)} />
                  <span className="relative h-12 w-16 overflow-hidden bg-graphite-800">
                    <Photo src={media.alertFace(h.id, h.updated_at)} alt="Captured face" shape="thumb" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-[3px] font-mono">
                    <span className="text-xs">
                      {h.id} · {h.source_id} · {h.camera_name}
                    </span>
                    <span className="text-[11px] text-silver-muted">
                      {formatTimestamp(h.raised_at)} · similarity {h.similarity.toFixed(2)}
                    </span>
                  </span>
                  <span className={cn('border px-2 py-0.5 font-mono text-[10px] tracking-[.08em]', chip.border, chip.text)}>
                    {chip.label}
                  </span>
                </button>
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
