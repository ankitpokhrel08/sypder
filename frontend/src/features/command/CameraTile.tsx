import { CornerBrackets } from '../../components/ui'
import { cn } from '../../lib/cn'
import type { Camera, FigureInFrame } from '../../types'

interface CameraTileProps {
  camera: Camera
  online: boolean
  faces: number
  /** Face IDs in this frame that have a pending candidate alert. */
  candidateFaceIds: string[]
  /** The open alert came from this camera. */
  highlighted: boolean
  watched: boolean
  onReconnect: () => void
}

export function CameraTile({
  camera,
  online,
  faces,
  candidateFaceIds,
  highlighted,
  watched,
  onReconnect,
}: CameraTileProps) {
  const live = camera.kind !== 'replay'
  const badge = !online ? '⊘ OFFLINE' : live ? 'LIVE' : 'REPLAY'

  return (
    <div
      data-cam={camera.id}
      className={cn(
        'relative aspect-video overflow-hidden border bg-hatch-dark',
        highlighted
          ? 'border-candidate shadow-candidate'
          : online
            ? 'border-graphite-700'
            : 'border-signal/50',
      )}
    >
      <div className="absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-b from-transparent to-graphite-800" />

      {online &&
        camera.figures.map((figure) => (
          <Figure key={figure.faceId} figure={figure} candidate={candidateFaceIds.includes(figure.faceId)} />
        ))}

      {online ? (
        <div className="absolute inset-x-0 h-0.5 animate-scan bg-gradient-to-r from-transparent via-signal/70 to-transparent shadow-[0_0_12px_rgba(250,10,26,.6)]" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-void/80">
          <div className="text-[26px] text-signal">⊘</div>
          <div className="font-display text-xs tracking-[.14em] text-signal">CAMERA OFFLINE</div>
          <div className="font-mono text-[11px] text-silver-muted">No signal since 20:31:44</div>
          <button
            type="button"
            onClick={onReconnect}
            className="h-[30px] cursor-pointer border border-graphite-600 bg-graphite-900 px-3.5 font-mono text-[11px] tracking-[.1em] hover:border-silver"
          >
            ↻ RECONNECT
          </button>
        </div>
      )}

      <div className="absolute inset-x-0 top-0 z-[3] flex items-center justify-between gap-2 bg-gradient-to-b from-void/85 to-transparent px-2.5 py-2">
        <span className="truncate font-mono text-[11px] tracking-[.06em]">{camera.name}</span>
        <span
          className={cn(
            'flex flex-none items-center gap-[5px] border px-[7px] py-0.5 font-mono text-[10px] tracking-[.12em] whitespace-nowrap',
            !online || live ? 'text-signal' : 'text-silver',
            !online ? 'border-signal' : live ? 'border-signal/60' : 'border-graphite-600',
          )}
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              !online || live ? 'bg-signal' : 'bg-silver',
              online && live && 'animate-[spy-blink_1.4s_infinite]',
            )}
          />
          {badge}
        </span>
      </div>

      {online && (
        <div className="absolute right-2 bottom-2 bg-void/75 px-[7px] py-0.5 font-mono text-[10px] text-silver-muted">
          FACES SEEN <b className="font-medium text-silver">{faces}</b>
        </div>
      )}
      {watched && (
        <div className="absolute bottom-2 left-2 border border-signal bg-void/75 px-[7px] py-0.5 font-mono text-[10px] tracking-[.1em] text-lens">
          ◎ LIVE WATCH
        </div>
      )}
      <CornerBrackets />
    </div>
  )
}

/** A placeholder person in the frame with a tracked face box. */
function Figure({ figure, candidate }: { figure: FigureInFrame; candidate: boolean }) {
  const label = candidate
    ? `${figure.faceId} · CANDIDATE`
    : figure.lowQuality
      ? `${figure.faceId} · LOW QUALITY`
      : figure.faceId

  return (
    <div
      className={cn('absolute bottom-0 flex flex-col items-center', figure.lowQuality && 'opacity-45 blur-[1.2px]')}
      style={{ left: `${figure.x}%`, width: `${figure.width}%`, height: `${figure.height}%` }}
    >
      <div className="relative aspect-square w-[44%] rounded-full bg-[radial-gradient(circle_at_40%_35%,#5C5C68,#33333C)]">
        <div
          className={cn(
            'absolute -inset-[18%] border',
            candidate
              ? 'border-candidate shadow-[0_0_10px_rgba(245,165,36,.6)]'
              : figure.lowQuality
                ? 'border-silver-muted/70'
                : 'border-silver/85',
          )}
        >
          <span
            className={cn(
              'absolute top-full -left-px mt-0.5 px-1 py-px font-mono text-[9px] tracking-[.04em] whitespace-nowrap',
              candidate ? 'bg-candidate text-void' : 'bg-void/80 text-silver',
            )}
          >
            {label}
          </span>
        </div>
      </div>
      <div className="mt-[8%] w-full flex-1 rounded-t-[45%_28%] bg-gradient-to-b from-[#3C3C46] to-[#24242C]" />
    </div>
  )
}
