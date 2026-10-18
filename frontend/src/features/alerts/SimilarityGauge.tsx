import { matchBand } from '../../lib/matching'

const CX = 120
const CY = 120

/** Point on the gauge arc for a 0–1 value at the given radius. */
function arcPoint(value: number, radius: number): [number, number] {
  const angle = Math.PI * value
  return [CX - radius * Math.cos(angle), CY - radius * Math.sin(angle)]
}

export function SimilarityGauge({ similarity, threshold }: { similarity: number; threshold: number }) {
  const [x1, y1] = arcPoint(threshold, 80)
  const [x2, y2] = arcPoint(threshold, 102)
  const [tx, ty] = arcPoint(threshold, 66)
  const margin = similarity - threshold

  return (
    <div className="flex flex-col items-center gap-1 border border-graphite-700 bg-void-raised p-2.5">
      <span className="self-start font-mono text-[10px] tracking-[.14em] text-silver-muted">SIMILARITY</span>
      <svg viewBox="0 0 240 140" className="h-auto w-full" role="img" aria-label={`similarity ${similarity.toFixed(2)}`}>
        <path d="M30 120 A90 90 0 0 1 210 120" stroke="#282830" strokeWidth="12" fill="none" />
        <path
          d="M30 120 A90 90 0 0 1 210 120"
          stroke="#F5A524"
          strokeWidth="12"
          fill="none"
          pathLength={100}
          strokeDasharray={`${Math.round(similarity * 100)} 100`}
          className="drop-shadow-[0_0_6px_rgba(245,165,36,.6)]"
        />
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FA0A1A" strokeWidth="3" />
        <text x={tx} y={ty} fill="#FA0A1A" fontSize="10" fontFamily="JetBrains Mono" textAnchor="end">
          {threshold.toFixed(2)}
        </text>
        <text x="120" y="108" fill="#D0D0E0" fontSize="34" fontFamily="JetBrains Mono" textAnchor="middle">
          {similarity.toFixed(2)}
        </text>
        <text x="30" y="136" fill="#8A8A98" fontSize="9" fontFamily="JetBrains Mono" textAnchor="middle">
          0
        </text>
        <text x="210" y="136" fill="#8A8A98" fontSize="9" fontFamily="JetBrains Mono" textAnchor="middle">
          1
        </text>
      </svg>
      <span className="border border-candidate px-2.5 py-0.5 font-mono text-[11px] tracking-[.12em] text-candidate">
        {matchBand(similarity, threshold)}
      </span>
      <span className="mt-0.5 font-mono text-[10px] text-silver-muted">
        {margin >= 0 ? 'passed' : 'below'} threshold {threshold.toFixed(2)} by {margin >= 0 ? '+' : ''}
        {margin.toFixed(2)}
      </span>
    </div>
  )
}
