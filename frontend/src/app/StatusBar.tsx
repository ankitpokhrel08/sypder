// Top status bar. MODEL, THRESHOLD and FALSE ALARMS open a dropdown on hover
// (or keyboard focus) so they can be tuned from any screen.

import { useEffect, useState, type ReactNode } from 'react'

import { api } from '../api/client'
import type { Calibration, ModelName } from '../api/types'
import mark from '../assets/spyder-mark.png'
import { cn } from '../lib/cn'
import { formatCount } from '../lib/format'
import { FALSE_ALARM_OPTIONS, falseAlarmLabel, MODEL_LABELS, modelLabel } from '../lib/matching'
import { useStore } from '../state/context'
import { facesSeen } from '../state/selectors'

const MODELS: ModelName[] = ['arcface_r50', 'sface', 'adaface_ir101']

interface Option {
  key: string
  label: ReactNode
  hint?: string
  selected: boolean
  disabled?: boolean
  onSelect: () => void
}

export function StatusBar() {
  const { state, actions } = useStore()
  const system = state.system
  const [calibration, setCalibration] = useState<Calibration | null>(null)
  const online = state.sources.filter((s) => s.status === 'online').length

  useEffect(() => {
    if (system) api.calibration().then(setCalibration, () => setCalibration(null))
  }, [system])

  const thresholdFor = (fpir: number): { value: number; calibrated: boolean } => {
    const c = calibration?.calibrations.find((x) => Math.abs(x.target_fpir - fpir) < 1e-9 && x.reliable)
    return c
      ? { value: c.threshold, calibrated: true }
      : { value: calibration?.provisional_threshold ?? system?.threshold ?? 0, calibrated: false }
  }

  const modelOptions: Option[] = MODELS.map((model) => ({
    key: model,
    label: MODEL_LABELS[model].name,
    hint: system?.models_installed[model] ? MODEL_LABELS[model].description : 'Not installed',
    selected: system?.model === model,
    disabled: !system?.models_installed[model],
    onSelect: () => void actions.updateSettings({ model }),
  }))

  const rateOptions: Option[] = FALSE_ALARM_OPTIONS.map((o) => ({
    key: o.label,
    label: o.label,
    hint: `match threshold ${thresholdFor(o.fpir).value.toFixed(2)}${thresholdFor(o.fpir).calibrated ? '' : '*'}`,
    selected: system ? Math.abs(system.target_fpir - o.fpir) < 1e-9 : false,
    onSelect: () => void actions.updateSettings({ target_fpir: o.fpir }),
  }))

  const thresholdOptions: Option[] = FALSE_ALARM_OPTIONS.map((o) => {
    const t = thresholdFor(o.fpir)
    return {
      key: o.label,
      label: `${t.value.toFixed(2)}${t.calibrated ? '' : '*'}`,
      hint: `false alarms ${o.label}`,
      selected: system ? Math.abs(system.target_fpir - o.fpir) < 1e-9 : false,
      onSelect: () => void actions.updateSettings({ target_fpir: o.fpir }),
    }
  })
  const provisional = system?.threshold_source === 'provisional'

  return (
    <header className="relative z-[70] col-span-2 flex min-w-0 items-center gap-5 border-b border-graphite-700 bg-void-raised pr-4">
      <div className="flex h-full w-[76px] items-center justify-center border-r border-graphite-700">
        <img src={mark} alt="" className="h-[34px] w-[34px] drop-shadow-[0_0_8px_rgba(250,10,26,.5)]" />
      </div>
      <div className="font-display text-[15px] tracking-[.32em] text-glow">
        SP<span className="text-signal text-glow-signal">Y</span>DER
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-[18px] font-mono text-[11px] tracking-[.06em] whitespace-nowrap text-silver-muted">
        <HoverMenu label="MODEL" value={modelLabel(system?.model)} options={modelOptions} />
        <HoverMenu
          label="THRESHOLD"
          value={system ? `${system.threshold.toFixed(2)}${provisional ? '*' : ''}` : '—'}
          options={thresholdOptions}
          note={
            provisional
              ? '* provisional — not calibrated yet, so every rate uses the same value. Run spyderweb calibrate.'
              : 'Each threshold is calibrated for its false-alarm rate.'
          }
        />
        <HoverMenu
          label="FALSE ALARMS"
          value={system ? falseAlarmLabel(system.target_fpir) : '—'}
          options={rateOptions}
          note="How often a stranger may be flagged. Stricter = fewer false alarms, more missed sightings."
        />
        <Stat label="CAMERAS" value={`${online}/${state.sources.length}`} />
        <Stat label="FACES" value={formatCount(facesSeen(state))} />
        <Stat label="WATCHLIST" value={String(state.subjects.length)} />
      </div>
      <div className="flex items-center gap-3.5 font-mono text-[11px] whitespace-nowrap">
        <span className="flex items-center gap-1.5" title={state.connected ? 'Live connection' : 'Reconnecting…'}>
          <span className={cn('h-1.5 w-1.5 rounded-full', state.connected ? 'bg-confirmed' : 'animate-blink bg-signal')} />
          {state.operator}
        </span>
        <span className="text-[13px]">{state.clock}</span>
      </div>
    </header>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span>
      {label} <b className="font-medium text-silver">{value}</b>
    </span>
  )
}

/** A status value that reveals a dropdown while hovered or focused. */
function HoverMenu({
  label,
  value,
  options,
  note,
}: {
  label: string
  value: string
  options: Option[]
  note?: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'flex cursor-pointer items-center gap-1 border-b border-dashed py-1 hover:text-silver',
          open ? 'border-signal text-silver' : 'border-transparent',
        )}
      >
        {label} <b className="font-medium text-silver">{value}</b>
        <span className={cn('text-[9px] transition-opacity', open ? 'text-signal opacity-100' : 'opacity-0')}>▾</span>
      </button>

      {open && (
        <div className="absolute top-full left-0 z-[80] min-w-[240px] animate-fade-in pt-1.5">
          <div role="listbox" aria-label={label} className="flex flex-col border border-graphite-600 bg-graphite-900 p-1 shadow-[0_12px_30px_rgba(0,0,0,.6)]">
            {options.map((o) => (
              <button
                key={o.key}
                type="button"
                role="option"
                aria-selected={o.selected}
                disabled={o.disabled}
                onClick={() => {
                  if (!o.selected) o.onSelect()
                  setOpen(false)
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-4 px-2.5 py-2 text-left disabled:cursor-not-allowed disabled:opacity-40',
                  o.selected ? 'bg-signal/12 text-silver' : 'hover:bg-graphite-800',
                )}
              >
                <span className="flex items-center gap-2">
                  <span className={cn('h-1.5 w-1.5 rounded-full', o.selected ? 'bg-signal' : 'bg-graphite-600')} />
                  <span className="text-silver">{o.label}</span>
                </span>
                {o.hint && <span className="text-[10px] text-silver-muted">{o.hint}</span>}
              </button>
            ))}
            {note && (
              <p className="mt-1 max-w-[280px] border-t border-graphite-700 px-2.5 pt-2 pb-1 text-[10px] leading-relaxed whitespace-normal text-silver-muted">
                {note}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
