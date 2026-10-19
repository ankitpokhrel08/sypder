export function formatClock(date: Date): string {
  return date.toLocaleTimeString('en-GB', { hour12: false })
}

export function formatCount(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`
}

/** "2026-10-18T20:41:12" → "18 Oct · 20:41:12" (or just the time if today). */
export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const time = formatClock(date)
  const today = new Date().toDateString() === date.toDateString()
  if (today) return `${time} today`
  return `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${time}`
}

export function formatDuration(seconds: number): string {
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}:${pad(s % 60)}`
}

export function formatVideoTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  return `${String(m).padStart(2, '0')}:${(seconds % 60).toFixed(1).padStart(4, '0')}`
}
