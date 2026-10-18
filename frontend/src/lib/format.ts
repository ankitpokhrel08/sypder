export function formatClock(date: Date): string {
  return date.toLocaleTimeString('en-GB', { hour12: false })
}

export function formatCount(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

export function formatScore(score: number): string {
  return score.toFixed(2)
}

export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`
}
