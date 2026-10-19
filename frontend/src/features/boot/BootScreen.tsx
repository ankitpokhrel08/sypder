import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'

import { api } from '../../api/client'
import type { SystemInfo } from '../../api/types'
import mark from '../../assets/spyder-mark.png'
import wordmark from '../../assets/spyder-wordmark.png'
import { SectionLabel } from '../../components/ui'
import { modelLabel } from '../../lib/matching'
import { useStore } from '../../state/context'

/** When each system check appears; the sign-in form appears with the last one. */
const CHECK_TIMES_MS = [1500, 1850, 2200, 2550, 3000]

type Check = { label: string; value: string; ok: boolean }

function checksFor(system: SystemInfo | null, error: string | null): Check[] {
  if (error) return [{ label: 'BACKEND', value: 'OFFLINE — run make backend', ok: false }]
  if (!system) return [{ label: 'BACKEND', value: 'CONNECTING…', ok: true }]
  const installed = system.models_installed[system.model]
  return [
    { label: 'FACE DETECTOR', value: 'ONLINE', ok: true },
    {
      label: 'RECOGNITION MODEL',
      value: installed ? `${modelLabel(system.model).toUpperCase()} READY` : 'NOT INSTALLED',
      ok: installed,
    },
    { label: 'CAMERAS', value: `${system.sources_online} / ${system.sources_total}`, ok: true },
    { label: 'WATCHLIST', value: `${system.subjects} SUBJECTS`, ok: true },
  ]
}

export function BootScreen() {
  const { state, actions } = useStore()
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const [step, setStep] = useState(reduceMotion ? CHECK_TIMES_MS.length : 0)
  const [operator, setOperator] = useState('op.ankit')
  const [system, setSystem] = useState<SystemInfo | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.system().then(setSystem, (e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    if (reduceMotion) return
    const timers = CHECK_TIMES_MS.map((ms, i) => setTimeout(() => setStep(i + 1), ms))
    return () => timers.forEach(clearTimeout)
  }, [reduceMotion])

  if (state.operator) return <Navigate to="/" replace />

  const signIn = async () => {
    if (!operator.trim()) {
      actions.toast('Enter an operator ID')
      return
    }
    try {
      await actions.signIn(operator.trim())
      navigate('/')
    } catch {
      // the store already showed the error
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-7 px-5 py-10">
      <div className="pointer-events-none absolute inset-0 bg-web" />
      <div className="pointer-events-none absolute inset-0 z-50 bg-scanlines" />

      <BootMark />

      <motion.img
        src={wordmark}
        alt="SPYDER — See. Identify. Investigate."
        className="block w-[380px] max-w-[80vw]"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 1.3 }}
      />

      <div className="flex min-h-[110px] w-[380px] max-w-[90vw] flex-col gap-2 font-mono text-xs tracking-[.08em]">
        {checksFor(system, error)
          .slice(0, step)
          .map((check) => (
            <div key={check.label} className="flex animate-fade-in justify-between gap-3">
              <span>{check.label}</span>
              <span className={check.ok ? 'text-confirmed' : 'text-signal'}>
                {check.ok ? '✓' : '✕'} {check.value}
              </span>
            </div>
          ))}
      </div>

      {step >= CHECK_TIMES_MS.length && (
        <form
          className="flex w-[380px] max-w-[90vw] animate-fade-in flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void signIn()
          }}
        >
          <SectionLabel>// OPERATOR SIGN-IN</SectionLabel>
          <div className="flex gap-2">
            <input
              value={operator}
              onChange={(e) => setOperator(e.target.value)}
              placeholder="Operator ID"
              aria-label="Operator ID"
              autoFocus
              className="h-11 min-w-0 flex-1 cut-bl-10 border border-graphite-600 bg-graphite-900 px-3.5 font-mono text-sm outline-none focus:border-signal focus:shadow-[0_0_0_1px_#FA0A1A]"
            />
            <button
              type="submit"
              disabled={Boolean(error)}
              className="h-11 cursor-pointer cut-tr-10 bg-signal px-[18px] font-display text-[11px] tracking-[.14em] text-lens shadow-signal-strong hover:bg-signal-bright active:bg-signal-deep disabled:cursor-not-allowed disabled:opacity-40"
            >
              AUTHENTICATE
            </button>
          </div>
          <p className="text-xs leading-normal text-silver-muted">
            Sign-in is required. Every action you take is written to the activity log under your
            operator ID.
          </p>
        </form>
      )}
    </div>
  )
}

/** The spider mark: legs extend, the lens iris opens, then a reticle locks on. */
function BootMark() {
  const lens = { left: '49%', top: '56.5%', x: '-50%', y: '-50%' }
  return (
    <div className="relative aspect-square w-[300px]">
      <motion.img
        src={mark}
        alt="SPYDER"
        className="block h-full w-full drop-shadow-[0_0_22px_rgba(250,10,26,.35)]"
        initial={{ clipPath: 'circle(6% at 49% 56%)', scale: 0.82, opacity: 0.2 }}
        animate={{ clipPath: 'circle(80% at 49% 56%)', scale: 1, opacity: 1 }}
        transition={{ duration: 1.3, ease: [0.3, 0, 0.2, 1] }}
      />
      <motion.div
        className="absolute aspect-square w-[22%] rounded-full border border-graphite-600 bg-[radial-gradient(circle,#0A0B10_55%,#181820)]"
        style={lens}
        initial={{ scale: 1 }}
        animate={{ scale: 0 }}
        transition={{ duration: 0.7, delay: 0.8, ease: 'easeIn' }}
      />
      <motion.div
        className="absolute aspect-square w-[44%] rounded-full border-2 border-dashed border-signal"
        style={lens}
        initial={{ scale: 2.2, rotate: -120, opacity: 0 }}
        animate={{ scale: [2.2, 1, 1], rotate: [-120, 0, 0], opacity: [0, 1, 0] }}
        transition={{ duration: 1, delay: 1.1, times: [0, 0.7, 1], ease: 'easeOut' }}
      />
    </div>
  )
}
