import { useEffect, useState, type ReactNode } from 'react'

import { api } from '../../api/client'
import type { Calibration, ModelName } from '../../api/types'
import { PageHeader, SectionLabel } from '../../components/ui'
import { cn } from '../../lib/cn'
import { FALSE_ALARM_OPTIONS, falseAlarmLabel, MODEL_LABELS } from '../../lib/matching'
import { useStore } from '../../state/context'

const MODELS: ModelName[] = ['arcface_r50', 'sface', 'adaface_ir101']
const BINS = 28

export function SettingsPage() {
  const { state, actions } = useStore()
  const system = state.system
  const [calibration, setCalibration] = useState<Calibration | null>(null)
  const [gate, setGate] = useState<number | null>(null)

  useEffect(() => {
    api.calibration().then(setCalibration, () => setCalibration(null))
  }, [system?.model, system?.target_fpir, system?.quality_gate])

  if (!system) return <div className="p-6 font-mono text-xs text-silver-muted">Loading settings…</div>
  const gateValue = gate ?? Math.round(system.quality_gate * 100)

  return (
    <div className="flex max-w-[1300px] flex-col gap-5 p-6">
      <PageHeader label="SETTINGS & CALIBRATION" title="CALIBRATION" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4">
        <div className="flex flex-col gap-4">
          <Card label="// RECOGNITION MODEL">
            <div role="radiogroup" aria-label="Recognition model" className="flex flex-col gap-2.5">
              {MODELS.map((model) => {
                const selected = model === system.model
                const installed = system.models_installed[model]
                return (
                  <button
                    key={model}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={!installed}
                    onClick={() => void actions.updateSettings({ model })}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 border p-3 text-left disabled:cursor-not-allowed disabled:opacity-40',
                      selected ? 'border-signal bg-signal/8' : 'border-graphite-600',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-3.5 w-3.5 flex-none items-center justify-center rounded-full border',
                        selected ? 'border-signal' : 'border-graphite-600',
                      )}
                    >
                      <span className={cn('h-1.5 w-1.5 rounded-full', selected && 'bg-signal')} />
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span className="font-display text-xs tracking-[.08em]">{MODEL_LABELS[model].name}</span>
                      <span className="text-xs text-silver-muted">
                        {installed ? MODEL_LABELS[model].description : 'Not installed — see scripts/export_adaface_onnx.py'}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="text-[11px] text-silver-muted">
              Switching model re-arms every subject from their stored reference photo.
            </p>
          </Card>

          <Card label="// TARGET FALSE-ALARM RATE">
            <div role="radiogroup" aria-label="Target false-alarm rate" className="grid grid-cols-3 border border-graphite-600">
              {FALSE_ALARM_OPTIONS.map((option) => {
                const selected = Math.abs(option.fpir - system.target_fpir) < 1e-9
                return (
                  <button
                    key={option.label}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => void actions.updateSettings({ target_fpir: option.fpir })}
                    className={cn(
                      'h-[38px] cursor-pointer border-r border-graphite-600 font-mono text-xs last:border-r-0',
                      selected ? 'bg-signal text-lens' : 'bg-transparent',
                    )}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
            <div className="flex items-center justify-between border border-graphite-700 bg-void-raised px-3 py-2.5">
              <span className="text-xs text-silver-muted">
                Resulting match threshold{' '}
                <span className={cn('font-mono text-[10px]', system.threshold_source === 'provisional' && 'text-candidate')}>
                  ({system.threshold_source})
                </span>
              </span>
              <span className="font-mono text-xl text-signal">{system.threshold.toFixed(2)}</span>
            </div>
            {system.threshold_source === 'provisional' && (
              <p className="text-[11px] leading-relaxed text-candidate">
                Not calibrated for this model and rate yet. Run <code>uv run spyderweb calibrate</code>{' '}
                once the volunteer gallery is recorded.
              </p>
            )}
          </Card>

          <Card label="// MINIMUM FACE QUALITY" aside={<span className="font-mono text-[13px]">{gateValue}%</span>}>
            <input
              type="range"
              min={0}
              max={100}
              value={gateValue}
              aria-label="Minimum face quality"
              onChange={(e) => setGate(Number(e.target.value))}
              onPointerUp={() => gate !== null && void actions.updateSettings({ quality_gate: gate / 100 })}
              onKeyUp={() => gate !== null && void actions.updateSettings({ quality_gate: gate / 100 })}
            />
            <p className="text-xs leading-normal text-silver-muted">
              Faces below this are tagged LOW QUALITY and are never embedded or matched.
            </p>
          </Card>
        </div>

        <StrangerScores
          calibration={calibration}
          threshold={system.threshold}
          rate={falseAlarmLabel(system.target_fpir)}
        />
      </div>
    </div>
  )
}

function StrangerScores({
  calibration,
  threshold,
  rate,
}: {
  calibration: Calibration | null
  threshold: number
  rate: string
}) {
  const scores = calibration?.non_mated_scores ?? []
  if (scores.length === 0) {
    return (
      <section className="flex flex-col gap-3.5 border border-graphite-700 bg-graphite-900/75 p-[18px]">
        <SectionLabel>// HOW SIMILAR STRANGERS SCORE</SectionLabel>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 border border-dashed border-graphite-600 p-10 text-center">
          <span className="font-display text-sm tracking-[.12em]">NO CALIBRATION DATA YET</span>
          <p className="max-w-md text-xs leading-relaxed text-silver-muted">
            This chart shows how similar faces of <b>different people</b> score, and where the
            threshold cuts them off. It appears after running <code>spyderweb calibrate</code> on the
            validation volunteers.
          </p>
        </div>
      </section>
    )
  }

  const min = Math.min(...scores, threshold) - 0.02
  const max = Math.max(...scores, threshold) + 0.02
  const width = (max - min) / BINS
  const counts = Array.from({ length: BINS }, (_, i) =>
    scores.filter((s) => s >= min + i * width && s < min + (i + 1) * width).length,
  )
  const peak = Math.max(...counts, 1)
  const percent = (value: number) => ((value - min) / (max - min)) * 100

  return (
    <section className="flex flex-col gap-3.5 border border-graphite-700 bg-graphite-900/75 p-[18px]">
      <SectionLabel>// HOW SIMILAR STRANGERS SCORE</SectionLabel>
      <div className="relative mt-5 h-[300px] border-b border-l border-graphite-600">
        <div className="absolute inset-0 flex items-end gap-0.5 px-0.5">
          {counts.map((count, i) => (
            <span
              key={i}
              className={cn('flex-1', min + (i + 0.5) * width >= threshold ? 'bg-signal' : 'bg-graphite-600')}
              style={{ height: `${Math.max(1, (count / peak) * 96)}%` }}
            />
          ))}
        </div>
        <div className="absolute -top-5 bottom-0 w-0.5 bg-signal shadow-[0_0_10px_#FA0A1A]" style={{ left: `${percent(threshold)}%` }}>
          <span className="absolute top-0 left-1.5 font-mono text-[11px] whitespace-nowrap text-signal">
            THRESHOLD {threshold.toFixed(2)}
          </span>
        </div>
      </div>
      <div className="flex justify-between font-mono text-[10px] text-silver-muted">
        <span>{min.toFixed(2)}</span>
        <span>{((min + max) / 2).toFixed(2)}</span>
        <span>{max.toFixed(2)}</span>
      </div>
      <p className="text-[13px] leading-relaxed">
        Bars are similarity scores between faces of <b>different people</b> (
        {calibration?.calibrations[0]?.non_mated_searches ?? scores.length} searches). Only the red
        tail sits above the line, about <b>{rate}</b> stranger searches. Raising the threshold means
        fewer false alarms but more missed sightings.
      </p>
    </section>
  )
}

function Card({ label, aside, children }: { label: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border border-graphite-700 bg-graphite-900/75 p-4">
      <div className="flex justify-between">
        <SectionLabel>{label}</SectionLabel>
        {aside}
      </div>
      {children}
    </section>
  )
}
