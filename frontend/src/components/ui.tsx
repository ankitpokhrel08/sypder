// Small presentational building blocks used across every screen.

import type { ButtonHTMLAttributes, ReactNode } from 'react'

import { cn } from '../lib/cn'

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('font-mono text-[11px] tracking-[.16em] text-silver-muted', className)}>
      {children}
    </span>
  )
}

export function PageHeader({ label, title, action }: { label: string; title: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <SectionLabel>// {label}</SectionLabel>
        <h1 className="font-display text-[22px] tracking-[.08em] text-glow">{title}</h1>
      </div>
      {action}
    </div>
  )
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('border border-graphite-700 bg-graphite-900/75', className)}>{children}</div>
  )
}

type ButtonVariant = 'primary' | 'outline' | 'signal' | 'quiet'

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary:
    'cut-tr-10 border-none bg-signal text-lens shadow-signal hover:bg-signal-bright active:bg-signal-deep font-display tracking-[.12em]',
  outline:
    'border border-graphite-600 bg-transparent text-silver hover:border-silver font-display tracking-[.12em]',
  signal:
    'border border-signal bg-signal/12 text-lens hover:bg-signal/25 font-display tracking-[.14em]',
  quiet:
    'border border-graphite-600 bg-graphite-800 text-silver hover:border-silver font-mono tracking-[.08em]',
}

export function Button({
  variant = 'outline',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type="button"
      className={cn(
        'cursor-pointer px-4 text-[10px] transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        BUTTON_STYLES[variant],
        className,
      )}
      {...props}
    />
  )
}

export function TextLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer font-mono text-[11px] text-silver hover:text-signal"
    >
      {children}
    </button>
  )
}

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="border border-graphite-600 px-[7px] py-px font-mono text-[10px] text-silver-muted">
      {children}
    </span>
  )
}

export function Stat({
  label,
  value,
  valueClassName,
}: {
  label: string
  value: ReactNode
  valueClassName?: string
}) {
  return (
    <div className="border border-graphite-700 p-2.5 font-mono">
      <div className="text-[10px] tracking-[.1em] text-silver-muted">{label}</div>
      <div className={cn('mt-1 text-xl', valueClassName)}>{value}</div>
    </div>
  )
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('h-1 bg-graphite-700', className)}>
      <div className="h-full bg-signal shadow-[0_0_8px_#FA0A1A]" style={{ width: `${value}%` }} />
    </div>
  )
}

/** Horizontal bar of a 0–1 score with the match threshold marked in red. */
export function ThresholdBar({
  value,
  threshold,
  barClassName = 'bg-candidate',
  className,
}: {
  value: number
  threshold: number
  barClassName?: string
  className?: string
}) {
  return (
    <div className={cn('relative h-[5px] bg-graphite-700', className)}>
      <div className={cn('absolute inset-y-0 left-0', barClassName)} style={{ width: `${value * 100}%` }} />
      <div
        className="absolute -inset-y-1 w-0.5 bg-signal"
        style={{ left: `${threshold * 100}%` }}
        aria-label={`threshold ${threshold.toFixed(2)}`}
      />
    </div>
  )
}

/** Thin L-shaped brackets in each corner of the parent (which must be `relative`). */
export function CornerBrackets({ color = 'border-silver-muted' }: { color?: string }) {
  const base = cn('pointer-events-none absolute h-3 w-3', color)
  return (
    <>
      <span className={cn(base, 'top-1 left-1 border-t border-l')} />
      <span className={cn(base, 'top-1 right-1 border-t border-r')} />
      <span className={cn(base, 'bottom-1 left-1 border-b border-l')} />
      <span className={cn(base, 'right-1 bottom-1 border-r border-b')} />
    </>
  )
}

export function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'h-8 cursor-pointer border px-3 font-mono text-[11px] tracking-[.06em]',
        active ? 'border-signal bg-signal/12' : 'border-graphite-600 bg-transparent',
      )}
    >
      {children}
    </button>
  )
}
