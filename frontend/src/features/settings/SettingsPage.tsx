import type { ReactNode } from 'react'

import { PageHeader, SectionLabel } from '../../components/ui'
import { ALERTS } from '../../data/mock'
import { cn } from '../../lib/cn'
import { FALSE_ALARM_RATES } from '../../lib/matching'
import { useStore } from '../../state/context'
import type { ModelName } from '../../types'

const MODELS: { name: ModelName; description: string }[] = [
  { name: 'ArcFace', description: 'Default. Most accurate on clear, frontal faces.' },
  { name: 'SFace', description: 'Lightweight. Faster on a laptop CPU.' },
  { name: 'AdaFace', description: 'Adapts to blurry or low-quality faces.' },
]

// Histogram x-axis covers similarity −0.10 … 0.60.
const AXIS_MIN = -0.1
const AXIS_SPAN = 0.7
const BIN_WIDTH = 0.025
const BIN_COUNT = 28

/** Illustrative non-mated score distribution until calibration (M5) supplies real data. */
const STRANGER_SCORES = Array.from({ length: BIN_COUNT }, (_, i) => {
  const centre = AXIS_MIN + BIN_WIDTH * (i + 0.5)
  return { centre, height: Math.round(4 + 92 * Math.exp(-((centre - 0.08) ** 2) / (2 * 0.085 ** 2))) }
})

const axisPercent = (score: number) => ((score - AXIS_MIN) / AXIS_SPAN) * 100

export function SettingsPage() {
  const { state, actions, threshold } = useStore()
  const { model, falseAlarmRate, minQuality } = state.settings
  const exampleAlert = ALERTS[0]

  return (
    <div className="flex max-w-[1300px] flex-col gap-5 p-6">
      <PageHeader label="SETTINGS & CALIBRATION" title="CALIBRATION" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4">
        <div className="flex flex-col gap-4">
          <Card label="// RECOGNITION MODEL">
            <div role="radiogroup" aria-label="Recognition model" className="flex flex-col gap-2.5">
              {MODELS.map((m) => {
                const selected = m.name === model
                return (
                  <button
                    key={m.name}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => actions.updateSettings({ model: m.name })}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 border p-3 text-left',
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
                      <span className="font-display text-xs tracking-[.08em]">{m.name}</span>
                      <span className="text-xs text-silver-muted">{m.description}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </Card>

          <Card label="// TARGET FALSE-ALARM RATE">
            <div role="radiogroup" aria-label="Target false-alarm rate" className="grid grid-cols-3 border border-graphite-600">
              {FALSE_ALARM_RATES.map((rate) => {
                const selected = rate === falseAlarmRate
                return (
                  <button
                    key={rate}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => actions.updateSettings({ falseAlarmRate: rate })}
                    className={cn(
                      'h-[38px] cursor-pointer border-r border-graphite-600 font-mono text-xs last:border-r-0',
                      selected ? 'bg-signal text-lens' : 'bg-transparent',
                    )}
                  >
                    {rate}
                  </button>
                )
              })}
            </div>
            <div className="flex items-center justify-between border border-graphite-700 bg-void-raised px-3 py-2.5">
              <span className="text-xs text-silver-muted">
                Resulting match threshold <span className="font-mono text-[10px]">(read-only)</span>
              </span>
              <span className="font-mono text-xl text-signal">{threshold.toFixed(2)}</span>
            </div>
          </Card>

          <Card
            label="// MINIMUM FACE QUALITY"
            aside={<span className="font-mono text-[13px]">{minQuality}%</span>}
          >
            <input
              type="range"
              min={0}
              max={100}
              value={minQuality}
              aria-label="Minimum face quality"
              onChange={(e) => actions.updateSettings({ minQuality: Number(e.target.value) })}
            />
            <p className="text-xs leading-normal text-silver-muted">
              Faces below this are tagged LOW QUALITY and never trigger alerts.
            </p>
          </Card>
        </div>

        <section className="flex flex-col gap-3.5 border border-graphite-700 bg-graphite-900/75 p-[18px]">
          <SectionLabel>// HOW SIMILAR STRANGERS SCORE</SectionLabel>
          <div className="relative mt-5 h-[300px] border-b border-l border-graphite-600">
            <div className="absolute inset-0 flex items-end gap-0.5 px-0.5">
              {STRANGER_SCORES.map((bin) => (
                <span
                  key={bin.centre}
                  className={cn('flex-1', bin.centre >= threshold ? 'bg-signal' : 'bg-graphite-600')}
                  style={{ height: `${bin.height}%` }}
                />
              ))}
            </div>
            <div
              className="absolute -top-5 bottom-0 w-0.5 bg-signal shadow-[0_0_10px_#FA0A1A]"
              style={{ left: `${axisPercent(threshold)}%` }}
            >
              <span className="absolute top-0 left-1.5 font-mono text-[11px] whitespace-nowrap text-signal">
                THRESHOLD {threshold.toFixed(2)}
              </span>
            </div>
            <div
              className="absolute top-[30px] bottom-0 border-l border-dashed border-candidate"
              style={{ left: `${axisPercent(exampleAlert.similarity)}%` }}
            >
              <span className="absolute top-0 right-1.5 font-mono text-[10px] whitespace-nowrap text-candidate">
                {exampleAlert.id} · {exampleAlert.similarity.toFixed(2)}
              </span>
            </div>
          </div>
          <div className="relative h-3.5 font-mono text-[10px] text-silver-muted">
            {[-0.1, 0.1, 0.3, 0.5, 0.6].map((tick) => (
              <span
                key={tick}
                className={cn('absolute', tick === AXIS_MIN ? 'left-0' : tick === 0.6 ? 'right-0' : '-translate-x-1/2')}
                style={tick === AXIS_MIN || tick === 0.6 ? undefined : { left: `${axisPercent(tick)}%` }}
              >
                {tick < 0 ? '−' : ''}
                {Math.abs(tick).toFixed(2)}
              </span>
            ))}
          </div>
          <p className="text-[13px] leading-relaxed">
            Grey bars are similarity scores between faces of <b>different people</b>. Only the red tail
            sits above the line, which is about <b>{falseAlarmRate}</b> stranger comparisons. Raising the
            threshold means fewer false alarms but more missed sightings.
          </p>
        </section>
      </div>
    </div>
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
