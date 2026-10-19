// Drop a photo while the cameras run: SPYDER watches live feeds for that face from
// now on, and can optionally scan saved recordings too.

import { useNavigate } from 'react-router-dom'

import { media } from '../../api/client'
import { PhotoDropZone } from '../../components/PhotoDropZone'
import { Button, ProgressBar, SectionLabel, TextLink, ThresholdBar } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatCount, formatDuration, formatPercent } from '../../lib/format'
import { useStore } from '../../state/context'
import { isQuickScanWatching, onlineSources } from '../../state/selectors'

export function QuickScan() {
  const { state, actions } = useStore()
  const navigate = useNavigate()
  const { phase, id, photoUrl, quality, armedAt, recordings, scanId } = state.quickScan
  const scan = scanId ? state.scans[scanId] : undefined
  const watching = isQuickScanWatching(state)
  const cameras = onlineSources(state).map((s) => s.id)
  const photo = photoUrl ?? (id ? media.quickScanPhoto(id) : null)

  return (
    <section className="relative flex cut-14 flex-col gap-3 border border-graphite-600 bg-graphite-900/80 p-4">
      <div className="flex items-center justify-between">
        <SectionLabel>// QUICK SCAN</SectionLabel>
        {watching && (
          <span className="flex items-center gap-1.5 bg-signal px-2 py-[3px] font-mono text-[10px] tracking-[.12em] text-lens shadow-[0_0_16px_rgba(250,10,26,.5)]">
            <span className="h-1.5 w-1.5 animate-blink rounded-full bg-lens" />
            LIVE WATCH ARMED
          </span>
        )}
      </div>

      {phase === 'idle' ? (
        <PhotoDropZone
          title="DROP PHOTO TO SCAN"
          hint="One clear photo of one face · or click to browse"
          onPhoto={(file) => void actions.quickScan.start(file)}
          className="h-[168px]"
        />
      ) : (
        <div className="grid grid-cols-[96px_minmax(0,1fr)] items-start gap-3">
          <div className="relative h-[120px] w-24 overflow-hidden border border-graphite-600 bg-graphite-800">
            {photo && <img src={photo} alt="Uploaded face" className="absolute inset-0 h-full w-full object-cover grayscale" />}
            {phase === 'analyzing' && (
              <div className="absolute inset-x-0 h-0.5 animate-scan-fast bg-signal shadow-[0_0_10px_#FA0A1A]" />
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            {phase === 'analyzing' ? (
              <>
                <div className="font-mono text-xs">Finding face…</div>
                <div className="font-mono text-[11px] text-silver-muted">Checking photo quality</div>
              </>
            ) : (
              <>
                <div className="font-mono text-[11px] text-silver-muted">1 FACE FOUND</div>
                {quality !== null && (
                  <span
                    className={cn(
                      'self-start border px-2 py-0.5 font-mono text-[10px] tracking-[.1em]',
                      quality >= 0.5 ? 'border-confirmed text-confirmed' : 'border-candidate text-candidate',
                    )}
                  >
                    {quality >= 0.5 ? '✓' : '⚠'} PHOTO QUALITY {formatPercent(quality)}
                  </span>
                )}
                <div className="text-xs leading-[1.45]">
                  {cameras.length ? (
                    <>
                      Watching <b>{cameras.join(', ')}</b> for this face from{' '}
                      <span className="font-mono">{armedAt?.slice(11)}</span> onward.
                    </>
                  ) : (
                    <>Armed. No camera is online yet — it will be watched as soon as one connects.</>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {phase === 'armed' && (
        <button
          type="button"
          onClick={actions.quickScan.openPicker}
          className="h-9 cursor-pointer border border-graphite-600 bg-graphite-800 px-3 text-left font-mono text-[11px] tracking-[.08em] hover:border-silver"
        >
          ＋ Also scan recorded videos…
        </button>
      )}

      {phase === 'picker' && (
        <div className="flex flex-col gap-1.5 border border-graphite-700 bg-void-raised p-2.5">
          <div className="font-mono text-[10px] tracking-[.14em] text-silver-muted">SAVED RECORDINGS</div>
          {state.recordings.length === 0 && (
            <p className="px-1 py-1.5 text-xs text-silver-muted">
              No recordings yet. <TextLink onClick={() => navigate('/search')}>UPLOAD ONE →</TextLink>
            </p>
          )}
          {state.recordings.map((r) => (
            <label key={r.id} className="flex cursor-pointer items-center gap-2.5 px-1 py-1.5 text-xs">
              <input
                type="checkbox"
                checked={recordings.includes(r.id)}
                onChange={() => actions.quickScan.toggleRecording(r.id)}
              />
              <span className="flex-1 truncate">{r.name}</span>
              <span className="font-mono text-[10px] text-silver-muted">{formatDuration(r.duration_s)}</span>
            </label>
          ))}
          <Button
            variant="signal"
            className="mt-1 h-[34px]"
            disabled={recordings.length === 0}
            onClick={() => void actions.quickScan.run()}
          >
            SCAN {recordings.length} RECORDING(S)
          </Button>
        </div>
      )}

      {phase === 'scanning' && (
        <div className="flex flex-col gap-2 border border-graphite-700 bg-void-raised p-2.5 font-mono text-[11px]">
          <div className="flex justify-between">
            <span className="text-silver-muted">{scan?.status === 'searching' ? 'SEARCHING' : 'SCANNING RECORDINGS'}</span>
            <span>{Math.round((scan?.progress ?? 0) * 100)}%</span>
          </div>
          <ProgressBar value={(scan?.progress ?? 0) * 100} />
          <div className="truncate text-silver-muted">{scan?.current || 'starting…'}</div>
        </div>
      )}

      {phase === 'no-match' && scan?.result && (
        <div className="flex flex-col gap-2 border border-rejected bg-void-raised p-3">
          <div className="flex items-center gap-2 font-display text-xs tracking-[.12em]">
            <span className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border-[1.5px] border-rejected text-[10px] text-silver-muted">
              ✕
            </span>
            NO MATCH FOUND
          </div>
          <div className="font-mono text-[11px] leading-relaxed text-silver-muted">
            {formatCount(scan.result.faces_searched)} faces checked
            <br />
            Closest <b className="text-silver">{(scan.result.best_score ?? 0).toFixed(2)}</b> · below threshold{' '}
            <b className="text-silver">{scan.result.threshold.toFixed(2)}</b>
          </div>
          <ThresholdBar
            value={Math.max(0, scan.result.best_score ?? 0)}
            threshold={scan.result.threshold}
            barClassName="bg-rejected"
            className="h-1.5"
          />
          <div className="text-[11px] text-silver-muted">Live watch stays armed.</div>
        </div>
      )}

      {phase === 'found' && scan?.result && (
        <div className="flex flex-col gap-2 border border-candidate bg-candidate/8 p-3">
          <div className="font-display text-[11px] tracking-[.12em] text-candidate">
            ⚠ {scan.result.candidates.length} CANDIDATE MATCH(ES) — UNVERIFIED
          </div>
          <div className="font-mono text-[11px] text-silver-muted">
            {formatCount(scan.result.faces_searched)} faces checked · best {scan.result.candidates[0].score.toFixed(2)}
          </div>
          <div>
            <TextLink
              onClick={() => {
                actions.search.showScan(scan.id)
                navigate('/search')
              }}
            >
              REVIEW SIGHTINGS →
            </TextLink>
          </div>
        </div>
      )}

      {watching && (
        <div className="flex gap-2">
          <Button variant="primary" className="h-9 flex-1 cut-tr-8" onClick={() => navigate('/add', { state: { fromQuickScan: true } })}>
            SAVE AS SUBJECT
          </Button>
          <Button className="h-9" onClick={() => void actions.quickScan.discard()}>
            DISCARD
          </Button>
        </div>
      )}

      <span className="pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t border-l border-signal" />
    </section>
  )
}
