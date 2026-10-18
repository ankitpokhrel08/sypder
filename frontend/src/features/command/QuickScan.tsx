// Drop a photo while the cameras run: SPYDER watches live feeds for that face from
// now on, and can optionally scan saved recordings too.

import { useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import { Button, ProgressBar, SectionLabel, TextLink, ThresholdBar } from '../../components/ui'
import {
  CLOSEST_NON_MATCH,
  QUICK_SCAN_PHOTO_QUALITY,
  RECORDING_WITH_SUBJECT,
  RECORDINGS,
  WATCHING_CAMERAS,
} from '../../data/mock'
import { cn } from '../../lib/cn'
import { formatCount } from '../../lib/format'
import { useStore } from '../../state/context'
import { isQuickScanWatching } from '../../state/selectors'
import { facesInRecordings } from '../../state/simulation'

export function QuickScan() {
  const { state, actions, threshold } = useStore()
  const navigate = useNavigate()
  const { phase, photo, armedAt, recordings, progress } = state.quickScan
  const watching = isQuickScanWatching(state)
  const selectedNames = RECORDINGS.filter((r) => recordings.includes(r.id)).map((r) => r.name)
  const facesChecked = formatCount((facesInRecordings(recordings) * progress) / 100)

  const saveAsSubject = () => {
    actions.quickScan.reset()
    navigate('/add', { state: { startStep: 4 } })
  }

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
        <>
          <PhotoDropZone onPhoto={actions.quickScan.start} />
          <div>
            <TextLink onClick={() => actions.quickScan.start(null)}>
              <span className="text-silver-muted underline underline-offset-[3px] hover:text-silver">
                Use demo photo (SUB-0007 reference)
              </span>
            </TextLink>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-[96px_minmax(0,1fr)] items-start gap-3">
          <div className="relative h-[120px] w-24 overflow-hidden border border-graphite-600 bg-graphite-800">
            {photo ? (
              <img src={photo} alt="Uploaded face" className="absolute inset-0 h-full w-full object-cover grayscale" />
            ) : (
              <>
                <span className="absolute top-[18%] left-[30%] aspect-square w-[40%] rounded-full bg-[#6A6A78]" />
                <span className="absolute top-[58%] left-[12%] h-1/2 w-[76%] rounded-t-[50%] bg-[#454550]" />
              </>
            )}
            <div
              className={cn(
                'absolute top-[12%] left-[22%] h-[46%] w-[56%] border',
                phase === 'analyzing' ? 'border-signal' : 'border-confirmed',
              )}
            />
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
                <span className="self-start border border-confirmed px-2 py-0.5 font-mono text-[10px] tracking-[.1em] text-confirmed">
                  ✓ PHOTO QUALITY {QUICK_SCAN_PHOTO_QUALITY}% · GOOD
                </span>
                <div className="text-xs leading-[1.45]">
                  Watching <b>{WATCHING_CAMERAS[0]}</b> and <b>{WATCHING_CAMERAS[1]}</b> for this face
                  from <span className="font-mono">{armedAt}</span> onward.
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
          {RECORDINGS.map((r) => (
            <label key={r.id} className="flex cursor-pointer items-center gap-2.5 px-1 py-1.5 text-xs">
              <input
                type="checkbox"
                checked={recordings.includes(r.id)}
                onChange={() => actions.quickScan.toggleRecording(r.id)}
              />
              <span className="flex-1">{r.name}</span>
              <span className="font-mono text-[10px] text-silver-muted">{r.duration}</span>
            </label>
          ))}
          <Button
            variant="signal"
            className="mt-1 h-[34px]"
            disabled={recordings.length === 0}
            onClick={actions.quickScan.run}
          >
            SCAN {recordings.length} RECORDING(S)
          </Button>
        </div>
      )}

      {phase === 'scanning' && (
        <div className="flex flex-col gap-2 border border-graphite-700 bg-void-raised p-2.5 font-mono text-[11px]">
          <div className="flex justify-between">
            <span className="text-silver-muted">SCANNING RECORDINGS</span>
            <span>{progress}%</span>
          </div>
          <ProgressBar value={progress} />
          <div className="flex justify-between text-silver-muted">
            <span>{facesChecked} faces checked</span>
            <span>{Math.ceil((100 - progress) / 40)} s left</span>
          </div>
        </div>
      )}

      {phase === 'no-match' && (
        <div className="flex flex-col gap-2 border border-rejected bg-void-raised p-3">
          <div className="flex items-center gap-2 font-display text-xs tracking-[.12em]">
            <span className="inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border-[1.5px] border-rejected text-[10px] text-silver-muted">
              ✕
            </span>
            NO MATCH FOUND
          </div>
          <div className="font-mono text-[11px] leading-relaxed text-silver-muted">
            {selectedNames.join(', ')} · {facesChecked} faces checked
            <br />
            Closest <b className="text-silver">{CLOSEST_NON_MATCH.toFixed(2)}</b> · below threshold{' '}
            <b className="text-silver">{threshold.toFixed(2)}</b>
          </div>
          <ThresholdBar value={CLOSEST_NON_MATCH} threshold={threshold} barClassName="bg-rejected" className="h-1.5" />
          <div className="text-[11px] text-silver-muted">Live watch stays armed.</div>
        </div>
      )}

      {phase === 'found' && (
        <div className="flex flex-col gap-2 border border-candidate bg-candidate/8 p-3">
          <div className="font-display text-[11px] tracking-[.12em] text-candidate">
            ⚠ 3 CANDIDATE MATCHES — UNVERIFIED
          </div>
          <div className="font-mono text-[11px] text-silver-muted">{facesChecked} faces checked · best 0.52</div>
          <div>
            <TextLink
              onClick={() => {
                actions.search.showResults([RECORDING_WITH_SUBJECT])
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
          <Button variant="primary" className="h-9 flex-1 cut-tr-8" onClick={saveAsSubject}>
            SAVE AS SUBJECT
          </Button>
          <Button className="h-9" onClick={actions.quickScan.discard}>
            DISCARD
          </Button>
        </div>
      )}

      <span className="pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t border-l border-signal" />
    </section>
  )
}

function PhotoDropZone({ onPhoto }: { onPhoto: (dataUrl: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const read = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => onPhoto(reader.result as string)
    reader.readAsDataURL(file)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    read(e.dataTransfer.files[0])
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => read(e.target.files?.[0])}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex h-[168px] cursor-pointer flex-col items-center justify-center gap-2.5 border border-dashed hover:border-signal hover:bg-signal/6',
          dragging ? 'border-signal bg-signal/10' : 'border-silver-muted bg-void/40',
        )}
      >
        <span className="relative h-[46px] w-[46px] rounded-full border border-signal shadow-[0_0_14px_rgba(250,10,26,.4)]">
          <span className="absolute -top-2 -bottom-2 left-1/2 w-px bg-signal" />
          <span className="absolute top-1/2 -right-2 -left-2 h-px bg-signal" />
          <span className="absolute inset-4 rounded-full bg-signal" />
        </span>
        <span className="font-display text-[13px] tracking-[.14em] text-glow">DROP PHOTO TO SCAN</span>
        <span className="text-xs text-silver-muted">One clear photo of one face · or click to browse</span>
      </button>
    </>
  )
}
