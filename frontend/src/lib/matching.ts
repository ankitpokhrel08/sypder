// Plain-language helpers for match thresholds and false-alarm rates.

export const FALSE_ALARM_OPTIONS = [
  { label: '1 in 1,000', fpir: 0.001 },
  { label: '1 in 100', fpir: 0.01 },
  { label: '1 in 20', fpir: 0.05 },
] as const

export function falseAlarmLabel(fpir: number): string {
  const known = FALSE_ALARM_OPTIONS.find((o) => Math.abs(o.fpir - fpir) < 1e-9)
  return known ? known.label : `1 in ${Math.round(1 / fpir).toLocaleString('en-US')}`
}

export type MatchBand = 'STRONG' | 'MODERATE' | 'NEAR THRESHOLD' | 'BELOW THRESHOLD'

/** Plain-language strength of a match relative to the threshold. */
export function matchBand(similarity: number, threshold: number): MatchBand {
  const margin = similarity - threshold
  if (margin < 0) return 'BELOW THRESHOLD'
  if (margin >= 0.12) return 'STRONG'
  if (margin >= 0.05) return 'MODERATE'
  return 'NEAR THRESHOLD'
}

export const MODEL_LABELS: Record<string, { name: string; description: string }> = {
  arcface_r50: { name: 'ArcFace', description: 'Default. Most accurate on clear, frontal faces.' },
  sface: { name: 'SFace', description: 'Lightweight. Faster on a laptop CPU.' },
  adaface_ir101: { name: 'AdaFace', description: 'Adapts to blurry or low-quality faces.' },
}

export function modelLabel(model: string | undefined): string {
  return (model && MODEL_LABELS[model]?.name) || model || '—'
}
