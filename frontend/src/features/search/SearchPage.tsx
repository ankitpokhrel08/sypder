// Find a subject in saved recordings: pick subject and videos, watch progress, review sightings.

import { Silhouette } from '../../components/Silhouette'
import { Button, PageHeader, ProgressBar, SectionLabel, Stat, ThresholdBar } from '../../components/ui'
import {
  CLOSEST_NON_MATCH,
  RECORDING_WITH_SUBJECT,
  RECORDINGS,
  SIGHTINGS,
  UNCLEAR_FACE_FRACTION,
} from '../../data/mock'
import { cn } from '../../lib/cn'
import { formatCount, formatPercent } from '../../lib/format'
import { matchBand } from '../../lib/matching'
import { useStore } from '../../state/context'
import { facesInRecordings } from '../../state/simulation'

export function SearchPage() {
  const { state, actions } = useStore()
  const { phase, recordings } = state.search
  const found = recordings.includes(RECORDING_WITH_SUBJECT)

  const title =
    phase === 'setup'
      ? 'FIND A SUBJECT IN FOOTAGE'
      : phase === 'processing'
        ? 'PROCESSING…'
        : found
          ? `${SIGHTINGS.length} CANDIDATE SIGHTINGS — UNVERIFIED`
          : 'RESULT'

  return (
    <div className="flex max-w-[1300px] flex-col gap-[18px] p-6">
      <PageHeader
        label="SEARCH RECORDINGS"
        title={title}
        action={
          phase !== 'setup' && (
            <Button variant="quiet" className="h-9 bg-transparent text-[11px]" onClick={actions.search.reset}>
              ↺ NEW SEARCH
            </Button>
          )
        }
      />
      {phase === 'setup' && <SearchSetup />}
      {phase === 'processing' && <SearchProgress />}
      {phase === 'results' && (found ? <MatchResults /> : <NoMatchResult />)}
    </div>
  )
}

function SearchSetup() {
  const { state, actions } = useStore()
  const { subjectId, recordings } = state.search

  return (
    <div className="grid grid-cols-2 gap-4">
      <section className="flex flex-col gap-2.5 border border-graphite-700 bg-graphite-900/75 p-4">
        <SectionLabel>01 // PICK SUBJECT</SectionLabel>
        <div className="flex max-h-[300px] flex-col gap-1 overflow-auto">
          {state.subjects.map((s) => {
            const selected = s.id === subjectId
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={selected}
                onClick={() => actions.search.selectSubject(s.id)}
                className={cn(
                  'flex cursor-pointer items-center gap-3 border p-2 text-left',
                  selected ? 'border-signal bg-signal/10' : 'border-graphite-700 bg-transparent',
                )}
              >
                <span className="relative h-[34px] w-[34px] flex-none overflow-hidden rounded-full bg-graphite-700">
                  <Silhouette shape="avatar" head={s.tone.head} body={s.tone.body} />
                </span>
                <span className="flex-1 text-[13px]">{s.name}</span>
                <span className="font-mono text-[10px] text-silver-muted">{s.id}</span>
              </button>
            )
          })}
        </div>
        <div className="border border-dashed border-graphite-600 p-3 text-center font-mono text-[11px] text-silver-muted">
          …or drop a photo on the Command Centre quick scan to search without saving
        </div>
      </section>

      <section className="flex flex-col gap-2.5 border border-graphite-700 bg-graphite-900/75 p-4">
        <SectionLabel>02 // CHOOSE RECORDINGS</SectionLabel>
        {RECORDINGS.map((r) => (
          <label
            key={r.id}
            className="grid cursor-pointer grid-cols-[auto_72px_minmax(0,1fr)_auto] items-center gap-3 border border-graphite-700 p-2.5"
          >
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={recordings.includes(r.id)}
              onChange={() => actions.search.toggleRecording(r.id)}
            />
            <span className="h-[42px] border border-graphite-600 bg-[repeating-linear-gradient(135deg,#202028_0_6px,#1A1A21_6px_12px)]" />
            <span className="flex flex-col gap-[3px]">
              <span className="text-[13px]">{r.name}</span>
              <span className="font-mono text-[10px] text-silver-muted">
                {r.id} · {r.cameraId}
              </span>
            </span>
            <span className="font-mono text-[11px] text-silver-muted">{r.duration}</span>
          </label>
        ))}
        <Button
          variant="primary"
          className="mt-auto h-[42px] text-[11px] tracking-[.14em]"
          onClick={actions.search.start}
        >
          START SEARCH · {recordings.length} VIDEO(S)
        </Button>
      </section>
    </div>
  )
}

function SearchProgress() {
  const { state } = useStore()
  const { progress, recordings, subjectId } = state.search
  const selected = RECORDINGS.filter((r) => recordings.includes(r.id))
  const fraction = progress / 100
  const total = facesInRecordings(recordings)
  const current = selected[Math.min(selected.length - 1, Math.floor(fraction * selected.length))] ?? RECORDINGS[0]
  const secondsLeft = Math.ceil((100 - progress) * 0.4)

  return (
    <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-4">
      <div className="relative aspect-video overflow-hidden border border-graphite-600 bg-hatch-dark">
        <div className="absolute bottom-0 left-[30%] flex h-[70%] w-[14%] flex-col items-center">
          <div className="relative aspect-square w-[44%] rounded-full bg-[#55555F]">
            <div className="absolute -inset-[18%] border border-silver" />
          </div>
          <div className="mt-[8%] w-full flex-1 rounded-t-[45%_28%] bg-[#33333C]" />
        </div>
        <div className="absolute bottom-0 left-[62%] flex h-[46%] w-[9%] flex-col items-center opacity-40">
          <div className="relative aspect-square w-[44%] rounded-full bg-[#55555F]">
            <div className="absolute -inset-[18%] border border-dashed border-silver-muted" />
          </div>
          <div className="mt-[8%] w-full flex-1 rounded-t-[45%_28%] bg-[#33333C]" />
        </div>
        <div className="absolute inset-x-0 h-0.5 animate-scan bg-gradient-to-r from-transparent via-signal to-transparent shadow-[0_0_12px_#FA0A1A]" />
        <div className="absolute top-2.5 left-2.5 bg-void/80 px-[7px] py-0.5 font-mono text-[11px]">
          {current.name} · frame {formatCount(fraction * 21000)}
        </div>
      </div>

      <section className="flex flex-col gap-3.5 border border-graphite-700 bg-graphite-900/75 p-[18px]">
        <div className="flex items-baseline justify-between">
          <SectionLabel>// PROCESSING</SectionLabel>
          <span className="font-mono text-[28px]">{progress}%</span>
        </div>
        <ProgressBar value={progress} className="h-1.5" />
        <div className="grid grid-cols-2 gap-3">
          <Stat label="FACES FOUND" value={formatCount(total * fraction)} />
          <Stat
            label="TOO UNCLEAR"
            value={formatCount(total * fraction * UNCLEAR_FACE_FRACTION)}
            valueClassName="text-silver-muted"
          />
          <Stat label="TIME REMAINING" value={`00:${String(secondsLeft).padStart(2, '0')}`} />
          <Stat label="SUBJECT" value={subjectId} valueClassName="mt-2 text-sm" />
        </div>
      </section>
    </div>
  )
}

/** Deterministic face-density bars for the timeline background. */
const DENSITY = Array.from({ length: 60 }, (_, i) =>
  Math.round(15 + Math.abs(Math.sin(i * 1.7) * 55 + Math.sin(i * 0.4) * 25)),
)

const RESULT_COLUMNS = 'grid-cols-[40px_120px_minmax(0,1.4fr)_90px_110px_minmax(0,1fr)_120px]'

function MatchResults() {
  const { threshold } = useStore()
  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3 border border-graphite-700 bg-graphite-900/75 p-4">
        <div className="flex justify-between font-mono text-[11px]">
          <SectionLabel>// VIDEO TIMELINE · CORRIDOR · 18 OCT</SectionLabel>
          <span className="text-silver-muted">00:00 → 42:10</span>
        </div>
        <div className="relative h-14 border border-graphite-700 bg-void-raised">
          <div className="absolute inset-0 flex items-end gap-0.5 px-0.5 opacity-60">
            {DENSITY.map((h, i) => (
              <span key={i} className="flex-1 bg-graphite-600" style={{ height: `${h}%` }} />
            ))}
          </div>
          {SIGHTINGS.map((s) => (
            <div
              key={s.rank}
              className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-candidate shadow-[0_0_8px_#F5A524]"
              style={{ left: `${s.position}%` }}
            >
              <span className="absolute -top-0.5 left-1 font-mono text-[10px] whitespace-nowrap text-candidate">
                #{s.rank} {s.similarity.toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-col gap-2" role="table" aria-label="Candidate sightings">
        <div
          role="row"
          className={cn('grid gap-4 px-3.5 font-mono text-[10px] tracking-[.12em] text-silver-muted', RESULT_COLUMNS)}
        >
          <span>RANK</span>
          <span>FACE</span>
          <span>SIMILARITY · THRESHOLD {threshold.toFixed(2)}</span>
          <span>CLARITY</span>
          <span>TIME</span>
          <span>CAMERA</span>
          <span>STATUS</span>
        </div>
        {SIGHTINGS.map((s) => (
          <div
            key={s.rank}
            role="row"
            className={cn(
              'grid items-center gap-4 border border-graphite-700 bg-graphite-900/75 px-3.5 py-3 hover:border-candidate',
              RESULT_COLUMNS,
            )}
          >
            <span className="font-display text-lg text-silver-muted">{s.rank}</span>
            <span className="relative h-[68px] overflow-hidden border border-graphite-600 bg-graphite-800">
              <Silhouette shape="thumb" head="#5C5C68" body="#3A3A44" headOpacity={0.4 + s.clarity * 0.85} />
            </span>
            <span className="flex flex-col gap-1.5">
              <span className="flex justify-between font-mono text-[13px]">
                <b className="font-medium text-candidate">{s.similarity.toFixed(2)}</b>
                <span className="text-[10px] tracking-[.08em] text-silver-muted">
                  {matchBand(s.similarity, threshold)}
                </span>
              </span>
              <ThresholdBar value={s.similarity} threshold={threshold} />
            </span>
            <span className="font-mono text-[13px]">{formatPercent(s.clarity)}</span>
            <span className="font-mono text-[13px]">{s.time}</span>
            <span className="text-[13px]">{s.cameraName}</span>
            <span className="border border-candidate px-1.5 py-0.5 text-center font-mono text-[9.5px] tracking-[.06em] text-candidate">
              ◇ UNVERIFIED
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function NoMatchResult() {
  const { state, threshold } = useStore()
  const { recordings } = state.search
  const total = facesInRecordings(recordings)
  const names = RECORDINGS.filter((r) => recordings.includes(r.id)).map((r) => r.name)

  return (
    <div className="grid cut-16 grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-8 border border-rejected bg-graphite-900/60 p-10">
      <div className="flex flex-col items-center gap-[18px]">
        <div className="relative flex h-[140px] w-[140px] items-center justify-center rounded-full border border-rejected">
          <div className="absolute inset-[18px] rounded-full border border-dashed border-graphite-600" />
          <div className="absolute -top-2.5 -bottom-2.5 left-1/2 w-px bg-graphite-600" />
          <div className="absolute top-1/2 -right-2.5 -left-2.5 h-px bg-graphite-600" />
          <span className="font-display text-[28px] text-silver-muted">0</span>
        </div>
        <div className="font-display text-2xl tracking-[.16em] text-glow">NO MATCH FOUND</div>
        <p className="max-w-[320px] text-center text-[13px] leading-normal text-silver-muted">
          No face in the selected recordings scored above the match threshold. This is a result, not
          an error.
        </p>
      </div>
      <div className="flex flex-col gap-[18px]">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="FACES CHECKED" value={formatCount(total)} valueClassName="mt-1.5 text-[22px]" />
          <Stat label="CLOSEST" value={CLOSEST_NON_MATCH.toFixed(2)} valueClassName="mt-1.5 text-[22px]" />
          <Stat label="THRESHOLD" value={threshold.toFixed(2)} valueClassName="mt-1.5 text-[22px] text-signal" />
        </div>
        <div className="flex flex-col gap-2">
          <SectionLabel className="text-[10px] tracking-[.12em]">CLOSEST SIMILARITY VS THRESHOLD</SectionLabel>
          <div className="relative h-7 border border-graphite-700 bg-void-raised">
            <div
              className="absolute inset-y-0 left-0 bg-[repeating-linear-gradient(90deg,#6B7280_0_3px,transparent_3px_5px)]"
              style={{ width: `${CLOSEST_NON_MATCH * 100}%` }}
            />
            <div
              className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-signal shadow-[0_0_8px_#FA0A1A]"
              style={{ left: `${threshold * 100}%` }}
            />
          </div>
          <div className="flex justify-between font-mono text-[10px] text-silver-muted">
            <span>0.00</span>
            <span>
              closest {CLOSEST_NON_MATCH.toFixed(2)} · gap {(threshold - CLOSEST_NON_MATCH).toFixed(2)}
            </span>
            <span>1.00</span>
          </div>
        </div>
        <div className="font-mono text-[11px] text-silver-muted">
          Searched: {names.join(', ')} · {formatCount(total * UNCLEAR_FACE_FRACTION)} faces too unclear to use
        </div>
      </div>
    </div>
  )
}
