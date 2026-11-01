import { useEffect, useRef, useState } from 'react'

const HOLD_MS = 1200
const STEP_MS = 60

/** Confirm only after a deliberate press-and-hold, so nobody confirms by accident. */
export function HoldToConfirm({
  confirmed,
  disabled,
  onConfirm,
}: {
  confirmed: boolean
  disabled: boolean
  onConfirm: () => void
}) {
  const [progress, setProgress] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const stop = () => {
    if (timer.current) clearInterval(timer.current)
    timer.current = null
    setProgress(0)
  }

  const start = () => {
    if (disabled) return
    stop()
    let elapsed = 0
    timer.current = setInterval(() => {
      elapsed += STEP_MS
      if (elapsed >= HOLD_MS) {
        stop()
        onConfirm()
      } else setProgress((elapsed / HOLD_MS) * 100)
    }, STEP_MS)
  }

  useEffect(() => stop, [])

  const label = confirmed ? '✓ CONFIRMED' : progress > 0 ? `HOLD… ${Math.round(progress)}%` : 'HOLD TO CONFIRM'

  return (
    <button
      type="button"
      disabled={disabled}
      onMouseDown={start}
      onMouseUp={stop}
      onMouseLeave={stop}
      onTouchStart={start}
      onTouchEnd={stop}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !timer.current) start()
      }}
      onKeyUp={stop}
      className="relative h-11 cursor-pointer overflow-hidden border border-confirmed bg-confirmed/8 font-sans font-semibold text-[11px] tracking-[.03em] select-none disabled:cursor-default"
    >
      <span className="absolute inset-y-0 left-0 bg-confirmed/45" style={{ width: `${progress}%` }} />
      <span className="relative">{label}</span>
    </button>
  )
}
