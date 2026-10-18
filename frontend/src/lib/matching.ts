import type { FalseAlarmRate } from '../types'

/**
 * Match threshold for each target false-alarm rate.
 * Placeholder values until calibration (milestone M5) supplies real ones from the API.
 */
export const THRESHOLD_BY_RATE: Record<FalseAlarmRate, number> = {
  '1 in 1,000': 0.44,
  '1 in 100': 0.36,
  '1 in 20': 0.29,
}

export const FALSE_ALARM_RATES = Object.keys(THRESHOLD_BY_RATE) as FalseAlarmRate[]

export type MatchBand = 'STRONG' | 'MODERATE' | 'NEAR THRESHOLD' | 'BELOW THRESHOLD'

/** Plain-language strength of a match relative to the threshold. */
export function matchBand(similarity: number, threshold: number): MatchBand {
  const margin = similarity - threshold
  if (margin < 0) return 'BELOW THRESHOLD'
  if (margin >= 0.12) return 'STRONG'
  if (margin >= 0.05) return 'MODERATE'
  return 'NEAR THRESHOLD'
}
