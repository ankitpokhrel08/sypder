// Find a subject in saved recordings: pick subject and videos, watch progress, review sightings.

import { useState } from 'react'

import { media } from '../../api/client'
import type { Scan } from '../../api/types'
import { Photo } from '../../components/Photo'
import { PhotoDropZone } from '../../components/PhotoDropZone'
import { Button, PageHeader, ProgressBar, SectionLabel, Stat, ThresholdBar } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatCount, formatDuration, formatPercent, formatVideoTime } from '../../lib/format'
import { matchBand } from '../../lib/matching'
import { useStore } from '../../state/context'

export function SearchPage() {
  const { state, actions } = useStore()
  const scan = state.search.scanId ? state.scans[state.search.scanId] : undefined
  const finished = scan?.status === 'done' || scan?.status === 'failed'
  const found = (scan?.result?.candidates.length ?? 0) > 0

  const title = !scan
    ? 'FIND A SUBJECT IN FOOTAGE'
    : !finished
      ? 'PROCESSING…'
      : scan.status === 'failed'
        ? 'SCAN FAILED'
        : found
          ? `${scan.result?.candidates.length} CANDIDATE SIGHTING(S) — UNVERIFIED`
          : 'RESULT'

  return (
    <div className="flex max-w-[1300px] flex-col gap-[18px] p-6">
      <PageHeader
        label="SEARCH RECORDINGS"
        title={title}
        action={
          scan && (
            <Button variant="quiet" className="h-9 bg-transparent text-[11px]" onClick={actions.search.reset}>
              ↺ NEW SEARCH
            </Button>
          )
        }
      />
      {!scan && <SearchSetup />}
      {scan && !finished && <SearchProgress scan={scan} />}
      {scan?.status === 'failed' && (
        <div className="border border-signal bg-signal/10 p-4 font-mono text-xs">✕ {scan.error}</div>
      )}
      {scan?.status === 'done' && (found ? <MatchResults scan={scan} /> : <NoMatchResult scan={scan} />)}
    </div>
  )
}

function SearchSetup() {
  const { state, actions } = useStore()
  const { templateId, recordings } = state.search
  const quickId = state.quickScan.id
  const [uploading, setUploading] = useState(false)

  const upload = async (file: File) => {
    setUploading(true)
    try {
      const recording = await actions.uploadRecording(file, file.name.replace(/\.[^.]+$/, ''), '')
      actions.search.toggleRecording(recording.id)
    } catch {
      // toast shown by the store
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="grid grid-cols-2 gap-4">
      <section className="flex flex-col gap-2.5 border border-graphite-700 bg-graphite-900/75 p-4">
        <SectionLabel>01 · PICK SUBJECT</SectionLabel>
        <div className="flex max-h-[340px] flex-col gap-1 overflow-auto">
          {quickId && (
            <TemplateOption
              selected={templateId === quickId}
              onClick={() => actions.search.selectTemplate(quickId)}
              photo={media.quickScanPhoto(quickId)}
              name="Unsaved quick-scan photo"
              id={quickId}
            />
          )}
          {state.subjects.map((s) => (
            <TemplateOption
              key={s.id}
              selected={s.id === templateId}
              onClick={() => actions.search.selectTemplate(s.id)}
              photo={media.subjectPhoto(s)}
              name={s.name}
              id={s.id}
            />
          ))}
          {state.subjects.length === 0 && !quickId && (
            <p className="p-2 text-xs text-silver-muted">
              Nobody to search for yet. Add a subject, or drop a photo on the Command Centre quick scan.
            </p>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-2.5 border border-graphite-700 bg-graphite-900/75 p-4">
        <SectionLabel>02 · CHOOSE RECORDINGS</SectionLabel>
        <div className="flex max-h-[260px] flex-col gap-2 overflow-auto">
          {state.recordings.map((r) => (
            <label
              key={r.id}
              className={cn(
                'grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 border border-graphite-700 p-2.5',
                !r.available && 'text-silver-muted',
              )}
            >
              <input
                type="checkbox"
                className="h-4 w-4"
                disabled={!r.available}
                checked={recordings.includes(r.id)}
                onChange={() => actions.search.toggleRecording(r.id)}
              />
              <span className="flex min-w-0 flex-col gap-[3px]">
                <span className="truncate text-[13px]">{r.name}</span>
                <span className="font-mono text-[10px] text-silver-muted">
                  {r.id}
                  {r.camera && ` · ${r.camera}`}
                  {!r.available && ' · file missing'}
                </span>
              </span>
              <span className="font-mono text-[11px] text-silver-muted">{formatDuration(r.duration_s)}</span>
              <button
                type="button"
                title="Delete recording"
                aria-label={`Delete ${r.name}`}
                onClick={(e) => {
                  e.preventDefault() // do not toggle the row's checkbox
                  if (window.confirm(`Delete ${r.id} · ${r.name}? Its index and uploaded file are removed.`)) {
                    void actions.deleteRecording(r.id)
                  }
                }}
                className="flex h-6 w-6 cursor-pointer items-center justify-center border border-graphite-600 font-mono text-[11px] text-silver-muted hover:border-signal hover:text-signal"
              >
                ✕
              </button>
            </label>
          ))}
        </div>
        <PhotoDropZone
          title={uploading ? 'UPLOADING…' : 'ADD A RECORDING'}
          hint="MP4 / MOV / AVI / MKV · drop or click"
          accept="video/*"
          onPhoto={(file) => void upload(file)}
          className="h-[96px]"
          icon={<span className="font-sans font-semibold text-lg text-signal">▶</span>}
        />
        <Button
          variant="primary"
          className="mt-auto h-[42px] text-[11px] tracking-[.14em]"
          disabled={!templateId || recordings.length === 0}
          onClick={() => void actions.search.start()}
        >
          START SEARCH · {recordings.length} VIDEO(S)
        </Button>
      </section>
    </div>
  )
}

function TemplateOption({
  selected,
  onClick,
  photo,
  name,
  id,
}: {
  selected: boolean
  onClick: () => void
  photo: string
  name: string
  id: string
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'flex cursor-pointer items-center gap-3 border p-2 text-left',
        selected ? 'border-signal bg-signal/10' : 'border-graphite-700 bg-transparent',
      )}
    >
      <span className="relative h-[34px] w-[34px] flex-none overflow-hidden rounded-full bg-graphite-700">
        <Photo src={photo} alt={name} shape="avatar" grayscale />
      </span>
      <span className="flex-1 truncate text-[13px]">{name}</span>
      <span className="font-mono text-[10px] text-silver-muted">{id}</span>
    </button>
  )
}

function SearchProgress({ scan }: { scan: Scan }) {
  const percent = Math.round(scan.progress * 100)
  return (
    <section className="flex flex-col gap-3.5 border border-graphite-700 bg-graphite-900/75 p-[18px]">
      <div className="flex items-baseline justify-between">
        <SectionLabel>{scan.status === 'searching' ? 'SEARCHING' : 'PROCESSING'}</SectionLabel>
        <span className="font-mono text-[28px]">{percent}%</span>
      </div>
      <ProgressBar value={percent} className="h-1.5" />
      <div className="grid grid-cols-4 gap-3">
        <Stat label="SUBJECT" value={scan.label} valueClassName="mt-2 truncate text-sm" />
        <Stat label="NOW" value={scan.current || '—'} valueClassName="mt-2 truncate text-sm" />
        <Stat label="FACES INDEXED" value={formatCount(scan.faces_checked)} />
        <Stat label="TOO UNCLEAR" value={formatCount(scan.faces_unclear)} valueClassName="text-silver-muted" />
      </div>
      <p className="font-mono text-[11px] text-silver-muted">
        The first search of a recording indexes every face; later searches of the same video are instant.
      </p>
    </section>
  )
}

const RESULT_COLUMNS = 'grid-cols-[40px_88px_minmax(0,1.4fr)_80px_90px_minmax(0,1fr)_120px]'

function MatchResults({ scan }: { scan: Scan }) {
  const result = scan.result!
  const videos = [...new Set(result.candidates.map((c) => c.video))]
  return (
    <div className="flex flex-col gap-4">
      {videos.map((video) => (
        <section key={video} className="flex flex-col gap-3 border border-graphite-700 bg-graphite-900/75 p-4">
          <SectionLabel>VIDEO TIMELINE · {video}</SectionLabel>
          <div className="relative h-14 border border-graphite-700 bg-void-raised">
            {result.candidates
              .filter((c) => c.video === video)
              .map((c) => (
                <div
                  key={c.rank}
                  className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-candidate"
                  style={{ left: `${Math.min(99.5, c.position * 100)}%` }}
                >
                  <span className="absolute -top-0.5 left-1 font-mono text-[10px] whitespace-nowrap text-candidate">
                    #{c.rank} {c.score.toFixed(2)}
                  </span>
                </div>
              ))}
          </div>
        </section>
      ))}

      <div className="flex flex-col gap-2" role="table" aria-label="Candidate sightings">
        <div role="row" className={cn('grid gap-4 px-3.5 font-mono text-[10px] tracking-[.12em] text-silver-muted', RESULT_COLUMNS)}>
          <span>RANK</span>
          <span>FACE</span>
          <span>SIMILARITY · THRESHOLD {result.threshold.toFixed(2)}</span>
          <span>CLARITY</span>
          <span>TIME</span>
          <span>VIDEO</span>
          <span>STATUS</span>
        </div>
        {result.candidates.map((c) => (
          <div
            key={c.rank}
            role="row"
            className={cn(
              'grid items-center gap-4 border border-graphite-700 bg-graphite-900/75 px-3.5 py-3 hover:border-candidate',
              RESULT_COLUMNS,
            )}
          >
            <span className="font-sans font-semibold text-lg text-silver-muted">{c.rank}</span>
            <span className="relative h-[88px] overflow-hidden border border-graphite-600 bg-graphite-800">
              <Photo src={media.candidateFace(scan.id, c.rank)} alt={`Candidate ${c.rank}`} shape="thumb" />
            </span>
            <span className="flex flex-col gap-1.5">
              <span className="flex justify-between font-mono text-[13px]">
                <b className="font-medium text-candidate">{c.score.toFixed(2)}</b>
                <span className="text-[10px] tracking-[.08em] text-silver-muted">{matchBand(c.score, result.threshold)}</span>
              </span>
              <ThresholdBar value={c.score} threshold={result.threshold} />
            </span>
            <span className="font-mono text-[13px]">{formatPercent(c.quality)}</span>
            <span className="font-mono text-[13px]">{formatVideoTime(c.time_s)}</span>
            <span className="truncate text-[13px]">{c.video}</span>
            <span className="border border-candidate px-1.5 py-0.5 text-center font-mono text-[9.5px] tracking-[.06em] text-candidate">
              ◇ UNVERIFIED
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function NoMatchResult({ scan }: { scan: Scan }) {
  const result = scan.result!
  const closest = Math.max(0, result.best_score ?? 0)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-8 border border-rejected bg-graphite-900/60 p-10">
      <div className="flex flex-col items-center gap-[18px]">
        <div className="relative flex h-[140px] w-[140px] items-center justify-center rounded-full border border-rejected">
          <div className="absolute inset-[18px] rounded-full border border-dashed border-graphite-600" />
          <div className="absolute -top-2.5 -bottom-2.5 left-1/2 w-px bg-graphite-600" />
          <div className="absolute top-1/2 -right-2.5 -left-2.5 h-px bg-graphite-600" />
          <span className="font-sans font-semibold text-[28px] text-silver-muted">0</span>
        </div>
        <div className="font-sans font-semibold text-2xl tracking-[.03em]">NO MATCH FOUND</div>
        <p className="max-w-[320px] text-center text-[13px] leading-normal text-silver-muted">
          No face in the selected recordings scored above the match threshold. This is a result, not
          an error.
        </p>
      </div>
      <div className="flex flex-col gap-[18px]">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="FACES CHECKED" value={formatCount(result.faces_searched)} valueClassName="mt-1.5 text-[22px]" />
          <Stat label="CLOSEST" value={result.best_score === null ? '—' : closest.toFixed(2)} valueClassName="mt-1.5 text-[22px]" />
          <Stat label="THRESHOLD" value={result.threshold.toFixed(2)} valueClassName="mt-1.5 text-[22px] text-signal" />
        </div>
        <div className="flex flex-col gap-2">
          <SectionLabel className="text-[10px] tracking-[.12em]">CLOSEST SIMILARITY VS THRESHOLD</SectionLabel>
          <div className="relative h-7 border border-graphite-700 bg-void-raised">
            <div
              className="absolute inset-y-0 left-0 bg-[repeating-linear-gradient(90deg,#6B7280_0_3px,transparent_3px_5px)]"
              style={{ width: `${closest * 100}%` }}
            />
            <div
              className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-signal"
              style={{ left: `${result.threshold * 100}%` }}
            />
          </div>
          <div className="flex justify-between font-mono text-[10px] text-silver-muted">
            <span>0.00</span>
            <span>
              closest {closest.toFixed(2)} · gap {(result.threshold - closest).toFixed(2)}
            </span>
            <span>1.00</span>
          </div>
        </div>
        <div className="font-mono text-[11px] text-silver-muted">
          Searched {scan.recording_ids.join(', ')} · {formatCount(scan.faces_unclear)} faces too unclear to use
        </div>
      </div>
    </div>
  )
}
