import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

import { media } from '../../api/client'
import type { Alert, AlertStatus } from '../../api/types'
import { Photo } from '../../components/Photo'
import { Tag } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatPercent, formatTimestamp } from '../../lib/format'
import { falseAlarmLabel, modelLabel } from '../../lib/matching'
import { useStore } from '../../state/context'
import { isPending, openAlert, subjectById } from '../../state/selectors'
import { HoldToConfirm } from './HoldToConfirm'
import { SimilarityGauge } from './SimilarityGauge'
import { WebLines } from './WebLines'

const HEADER: Record<AlertStatus, { title: string; border: string; text: string; bg: string }> = {
  unverified: {
    title: '⚠ CANDIDATE MATCH — UNVERIFIED',
    border: 'border-candidate',
    text: 'text-candidate',
    bg: 'bg-candidate/10',
  },
  escalated: {
    title: '▲ ESCALATED — STILL UNVERIFIED',
    border: 'border-candidate',
    text: 'text-candidate',
    bg: 'bg-candidate/10',
  },
  confirmed: {
    title: '✓ MATCH CONFIRMED BY OPERATOR',
    border: 'border-confirmed',
    text: 'text-confirmed',
    bg: 'bg-confirmed/10',
  },
  rejected: {
    title: '✕ REJECTED — NOT THIS SUBJECT',
    border: 'border-silver-muted',
    text: 'text-silver-muted',
    bg: 'bg-rejected/12',
  },
}

export function AlertModal() {
  const { state, actions } = useStore()
  const alert = openAlert(state)

  useEffect(() => {
    if (!alert) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && actions.closeAlert()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [alert, actions])

  if (!alert) return null
  return <AlertPanel key={alert.id} alert={alert} />
}

function AlertPanel({ alert }: { alert: Alert }) {
  const { state, actions, threshold } = useStore()
  const navigate = useNavigate()
  const modalRef = useRef<HTMLDivElement>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const subject = subjectById(state, alert.subject_id)
  const header = HEADER[alert.status]
  const pending = isPending(alert)
  const version = alert.updated_at // bust the image cache when a clearer face arrives
  const quickScan = alert.subject_id.startsWith('QS-')
  const referencePhoto = subject
    ? media.subjectPhoto(subject.id)
    : quickScan
      ? media.quickScanPhoto(alert.subject_id)
      : null

  const decide = async (status: 'confirmed' | 'rejected' | 'escalated') => {
    setBusy(true)
    try {
      await actions.decideAlert(alert.id, status, note)
    } catch {
      // the store already showed the error
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-60 bg-void/45" onClick={actions.closeAlert} />

      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label={header.title}
        className={cn(
          'fixed top-[58px] right-4 bottom-10 z-[62] flex w-[min(760px,calc(100vw-120px))] cut-18 flex-col border bg-[#0C0D12]',
          header.border,
          pending && 'animate-pulse-candidate',
        )}
      >
        <div className={cn('flex items-center justify-between gap-3 border-b px-[18px] py-3.5', header.border, header.bg)}>
          <span className={cn('font-display text-[15px] tracking-[.1em]', header.text)}>{header.title}</span>
          <span className="flex items-center gap-3.5">
            <span className="font-mono text-xs">{alert.id}</span>
            <button
              type="button"
              onClick={actions.closeAlert}
              aria-label="Close"
              className="h-7 w-7 cursor-pointer border border-graphite-600 hover:border-silver"
            >
              ✕
            </button>
          </span>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-auto p-[18px]">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_230px] items-stretch gap-3.5">
            <FaceBox label="SUBJECT PHOTO" caption={alert.subject_id} className="bg-hatch">
              <Photo src={referencePhoto} alt="Subject reference" shape="portrait" />
            </FaceBox>
            <FaceBox label="BEST CAPTURED FACE" caption={alert.source_id} className="bg-graphite-950">
              <Photo
                src={media.alertFace(alert.id, version)}
                alt="Best captured face"
                shape="portrait"
                className="object-contain"
              />
              <Reticle />
            </FaceBox>
            <SimilarityGauge similarity={alert.similarity} threshold={threshold} />
          </div>

          <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-3.5">
            <div className="flex flex-col gap-1.5">
              <BoxLabel>
                FULL FRAME · {alert.camera_name.toUpperCase()} · {alert.updated_at.slice(11)}
              </BoxLabel>
              <div className="relative aspect-video overflow-hidden border border-graphite-600 bg-hatch-dark">
                <Photo
                  src={media.alertFrame(alert.id, version)}
                  alt="Full camera frame"
                  shape="card"
                  className="object-contain"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <BoxLabel>EVIDENCE</BoxLabel>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 border border-graphite-700 bg-void-raised p-3 text-xs [&_dd]:font-mono [&_dt]:text-silver-muted">
                <dt>Similarity</dt>
                <dd>
                  {alert.similarity.toFixed(2)} / threshold {threshold.toFixed(2)}
                </dd>
                <dt>Face clarity</dt>
                <dd>{formatPercent(alert.quality)}</dd>
                <dt>Camera</dt>
                <dd>
                  {alert.source_id} · {alert.camera_name}
                </dd>
                <dt>First seen</dt>
                <dd>{formatTimestamp(alert.raised_at)}</dd>
                <dt>In view</dt>
                <dd>
                  {alert.in_view_s} s · {alert.frames_seen} frames
                </dd>
                <dt>Model</dt>
                <dd>
                  {modelLabel(state.system?.model)} · false alarms{' '}
                  {state.system ? falseAlarmLabel(state.system.target_fpir) : '—'}
                </dd>
              </dl>
              <span className="font-mono text-[10px] leading-normal text-silver-muted">
                One alert per appearance · the best face is replaced as clearer frames arrive
              </span>
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3.5">
            <div className="flex flex-col gap-2">
              <BoxLabel>APPEARANCE · ESTIMATED</BoxLabel>
              {alert.attributes.length === 0 && (
                <span className="text-xs text-silver-muted">
                  No confident description (body not visible enough).
                </span>
              )}
              {alert.attributes.map((a) => (
                <div
                  key={a.label}
                  className="grid grid-cols-[minmax(0,1fr)_70px_38px] items-center gap-2.5 border border-graphite-600 px-2.5 py-2 text-xs"
                >
                  <span>{a.label}</span>
                  <span className="h-1 bg-graphite-700">
                    <span className="block h-full bg-silver" style={{ width: `${a.confidence * 100}%` }} />
                  </span>
                  <span className="text-right font-mono text-[11px]">{formatPercent(a.confidence)}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2 border border-graphite-700 bg-graphite-900/80 p-3">
              <BoxLabel>// SUBJECT CARD</BoxLabel>
              <div className="flex items-baseline justify-between">
                <span className="text-[15px] font-semibold">{alert.subject_name}</span>
                <span className="font-mono text-[11px] text-silver-muted">{alert.subject_id}</span>
              </div>
              {subject ? (
                <>
                  <span className="font-mono text-[11px] text-silver-muted">
                    {subject.alias && `alias ${subject.alias} · `}added by {subject.added_by} ·{' '}
                    {formatTimestamp(subject.added_at)}
                  </span>
                  {subject.notes && <span className="text-xs leading-normal">{subject.notes}</span>}
                  <div className="flex flex-wrap gap-[5px]">
                    {subject.tags.map((t) => (
                      <Tag key={t}>{t}</Tag>
                    ))}
                  </div>
                </>
              ) : (
                <span className="text-xs text-silver-muted">Unsaved quick-scan photo.</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 border-t border-graphite-700 bg-void-raised px-[18px] py-3.5">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={!pending || busy}
            placeholder="Optional note for the log (e.g. confirmed via in-person check)"
            className="h-9 border border-graphite-600 bg-graphite-700 px-3 text-xs outline-none focus:border-signal disabled:opacity-50"
          />
          <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] gap-2">
            <HoldToConfirm
              confirmed={alert.status === 'confirmed'}
              disabled={!pending || busy}
              onConfirm={() => void decide('confirmed')}
            />
            <DecisionButton
              disabled={!pending || busy}
              onClick={() => void decide('rejected')}
              className="border-rejected hover:bg-rejected/20"
            >
              ✕ REJECT
            </DecisionButton>
            <DecisionButton
              title="Not sure? Pass it to a senior reviewer for a second opinion. The alert stays unverified."
              disabled={alert.status !== 'unverified' || busy}
              onClick={() => void decide('escalated')}
              className="border-candidate hover:bg-candidate/15"
            >
              ▲ ESCALATE
            </DecisionButton>
            <DecisionButton
              disabled={!subject}
              onClick={() => {
                actions.closeAlert()
                navigate(`/watchlist/${alert.subject_id}`)
              }}
              className="border-graphite-600 hover:border-silver"
            >
              ◉ PROFILE
            </DecisionButton>
          </div>
        </div>
      </div>
      {/* Rendered after the modal so its ref is attached before the lines are measured. */}
      <WebLines cameraId={alert.source_id} modalRef={modalRef} />
    </>
  )
}

function BoxLabel({ children }: { children: ReactNode }) {
  return <span className="font-mono text-[10px] tracking-[.14em] text-silver-muted">{children}</span>
}

function FaceBox({
  label,
  caption,
  className,
  children,
}: {
  label: string
  caption: string
  className: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <BoxLabel>{label}</BoxLabel>
      <div className={cn('relative min-h-[170px] flex-1 overflow-hidden border border-graphite-600', className)}>
        {children}
        <span className="absolute bottom-1.5 left-1.5 bg-void/80 px-1.5 py-px font-mono text-[10px]">{caption}</span>
      </div>
    </div>
  )
}

/** Red targeting reticle that locks onto the captured face. */
function Reticle() {
  const tick = 'absolute bg-signal'
  return (
    <div className="pointer-events-none absolute top-1/2 left-1/2 -mt-[32%] -ml-[32%] aspect-square w-[64%] animate-reticle rounded-full border-[1.5px] border-signal shadow-[0_0_12px_rgba(250,10,26,.6)]">
      <span className={cn(tick, '-top-2.5 left-1/2 h-3.5 w-[1.5px]')} />
      <span className={cn(tick, '-bottom-2.5 left-1/2 h-3.5 w-[1.5px]')} />
      <span className={cn(tick, 'top-1/2 -left-2.5 h-[1.5px] w-3.5')} />
      <span className={cn(tick, 'top-1/2 -right-2.5 h-[1.5px] w-3.5')} />
    </div>
  )
}

function DecisionButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        'h-11 cursor-pointer border bg-transparent font-display text-[11px] tracking-[.12em] disabled:cursor-not-allowed disabled:opacity-40',
        className,
      )}
      {...props}
    />
  )
}
