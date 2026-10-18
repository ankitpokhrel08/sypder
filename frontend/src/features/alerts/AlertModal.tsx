import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

import { Silhouette } from '../../components/Silhouette'
import { Tag } from '../../components/ui'
import { RECORDING_WITH_SUBJECT } from '../../data/mock'
import { cn } from '../../lib/cn'
import { formatPercent } from '../../lib/format'
import { useStore } from '../../state/context'
import { isPending, openAlert, subjectById } from '../../state/selectors'
import type { Alert, AlertStatus } from '../../types'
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
  const subject = subjectById(state, alert.subjectId)
  const header = HEADER[alert.status]
  const pending = isPending(alert)

  const decide = (status: AlertStatus) => actions.decideAlert(alert.id, status, note)
  const viewSighting = () => {
    actions.search.showResults([RECORDING_WITH_SUBJECT])
    navigate('/search')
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
            <FaceBox label="SUBJECT PHOTO" caption={alert.subjectId} className="bg-hatch">
              <Silhouette shape="portrait" head={subject?.tone.head} body={subject?.tone.body} />
            </FaceBox>
            <FaceBox label="BEST CAPTURED FACE" caption={`${alert.cameraId} · face ${alert.faceId}`} className="bg-graphite-950">
              <Silhouette shape="portrait" head="#55555F" body="#3A3A44" headClassName="blur-[.6px]" />
              <Reticle />
            </FaceBox>
            <SimilarityGauge similarity={alert.similarity} threshold={threshold} />
          </div>

          <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-3.5">
            <div className="flex flex-col gap-1.5">
              <BoxLabel>
                FULL FRAME · {alert.cameraName.toUpperCase()} · {alert.time}
              </BoxLabel>
              <FullFrame faceId={alert.faceId} />
            </div>
            <div className="flex flex-col gap-1.5">
              <BoxLabel>EVIDENCE</BoxLabel>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 border border-graphite-700 bg-void-raised p-3 text-xs [&_dd]:font-mono [&_dt]:text-silver-muted">
                <dt>Similarity</dt>
                <dd>
                  {alert.similarity.toFixed(2)} / threshold {threshold.toFixed(2)}
                </dd>
                <dt>Face clarity</dt>
                <dd>{formatPercent(alert.clarity)} · usable</dd>
                <dt>Camera</dt>
                <dd>{alert.cameraName}</dd>
                <dt>Time</dt>
                <dd>18 Oct 2026 · {alert.time}</dd>
                <dt>In view</dt>
                <dd>{alert.inViewSeconds} s</dd>
                <dt>Model</dt>
                <dd>
                  {state.settings.model} · {state.settings.falseAlarmRate}
                </dd>
              </dl>
              <span className="font-mono text-[10px] leading-normal text-silver-muted">
                One alert per appearance · best face updated 2× as clearer frames arrived
              </span>
            </div>
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3.5">
            <div className="flex flex-col gap-2">
              <BoxLabel>APPEARANCE · ESTIMATED</BoxLabel>
              {alert.appearance.map((a) => (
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
            {subject && (
              <div className="flex flex-col gap-2 border border-graphite-700 bg-graphite-900/80 p-3">
                <BoxLabel>// SUBJECT CARD</BoxLabel>
                <div className="flex items-baseline justify-between">
                  <span className="text-[15px] font-semibold">{subject.name}</span>
                  <span className="font-mono text-[11px] text-silver-muted">{subject.id}</span>
                </div>
                <span className="font-mono text-[11px] text-silver-muted">
                  alias {subject.alias} · added by {subject.addedBy} · {subject.addedAt}
                </span>
                <span className="text-xs leading-normal">{subject.note}</span>
                <div className="flex gap-[5px]">
                  {subject.tags.map((t) => (
                    <Tag key={t}>{t}</Tag>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 border-t border-graphite-700 bg-void-raised px-[18px] py-3.5">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={!pending}
            placeholder="Optional note for the log (e.g. confirmed via in-person check)"
            className="h-9 border border-graphite-600 bg-graphite-700 px-3 text-xs outline-none focus:border-signal disabled:opacity-50"
          />
          <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr] gap-2">
            <HoldToConfirm
              confirmed={alert.status === 'confirmed'}
              disabled={!pending}
              onConfirm={() => decide('confirmed')}
            />
            <DecisionButton disabled={!pending} onClick={() => decide('rejected')} className="border-rejected hover:bg-rejected/20">
              ✕ REJECT
            </DecisionButton>
            <DecisionButton
              disabled={alert.status !== 'unverified'}
              onClick={() => decide('escalated')}
              className="border-candidate hover:bg-candidate/15"
            >
              ▲ ESCALATE
            </DecisionButton>
            <DecisionButton onClick={viewSighting} className="border-graphite-600 hover:border-silver">
              ▶ SIGHTING
            </DecisionButton>
          </div>
        </div>
      </div>
      {/* Rendered after the modal so its ref is attached before the lines are measured. */}
      <WebLines cameraId={alert.cameraId} modalRef={modalRef} />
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
    <div className="absolute top-[36%] left-1/2 -mt-[32%] -ml-[32%] aspect-square w-[64%] animate-reticle rounded-full border-[1.5px] border-signal shadow-[0_0_12px_rgba(250,10,26,.6)]">
      <span className={cn(tick, '-top-2.5 left-1/2 h-3.5 w-[1.5px]')} />
      <span className={cn(tick, '-bottom-2.5 left-1/2 h-3.5 w-[1.5px]')} />
      <span className={cn(tick, 'top-1/2 -left-2.5 h-[1.5px] w-3.5')} />
      <span className={cn(tick, 'top-1/2 -right-2.5 h-[1.5px] w-3.5')} />
    </div>
  )
}

function FullFrame({ faceId }: { faceId: string }) {
  const body = 'mt-[8%] w-full flex-1 rounded-t-[45%_28%] bg-[#33333C]'
  return (
    <div className="relative aspect-video overflow-hidden border border-graphite-600 bg-hatch-dark">
      <div className="absolute bottom-0 left-[18%] flex h-[78%] w-[16%] flex-col items-center">
        <div className="relative aspect-square w-[44%] rounded-full bg-[#55555F]" />
        <div className={body} />
        <div className="absolute -inset-x-[14%] -top-[6%] bottom-0 border-[1.5px] border-candidate">
          <span className="absolute bottom-full -left-px bg-candidate px-[5px] py-px font-mono text-[9px] whitespace-nowrap text-void">
            {faceId} · CANDIDATE
          </span>
        </div>
      </div>
      <div className="absolute bottom-0 left-[52%] flex h-[58%] w-[12%] flex-col items-center opacity-60">
        <div className="aspect-square w-[44%] rounded-full bg-[#55555F]" />
        <div className={body} />
      </div>
    </div>
  )
}

function DecisionButton({
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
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
