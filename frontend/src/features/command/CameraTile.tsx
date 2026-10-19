import { media } from '../../api/client'
import type { Source } from '../../api/types'
import { CornerBrackets } from '../../components/ui'
import { cn } from '../../lib/cn'

interface CameraTileProps {
  source: Source
  /** The open alert came from this camera. */
  highlighted: boolean
  watched: boolean
  onReconnect: () => void
}

export function CameraTile({ source, highlighted, watched, onReconnect }: CameraTileProps) {
  const online = source.status === 'online'
  const connecting = source.status === 'connecting'
  const live = source.kind !== 'replay'
  const badge = online ? (live ? 'LIVE' : 'REPLAY') : connecting ? 'CONNECTING' : '⊘ OFFLINE'

  return (
    <div
      data-cam={source.id}
      className={cn(
        'relative aspect-video overflow-hidden border bg-hatch-dark',
        highlighted
          ? 'border-candidate shadow-candidate'
          : online
            ? 'border-graphite-700'
            : 'border-signal/50',
      )}
    >
      {online && (
        <img
          src={media.stream(source.id)}
          alt={`${source.name} live view`}
          className="absolute inset-0 h-full w-full object-contain"
        />
      )}

      {online ? (
        <div className="pointer-events-none absolute inset-x-0 h-0.5 animate-scan bg-gradient-to-r from-transparent via-signal/70 to-transparent shadow-[0_0_12px_rgba(250,10,26,.6)]" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-void/80 px-4 text-center">
          <div className={cn('text-[26px]', connecting ? 'animate-blink text-silver-muted' : 'text-signal')}>
            {connecting ? '◌' : '⊘'}
          </div>
          <div
            className={cn(
              'font-display text-xs tracking-[.14em]',
              connecting ? 'text-silver-muted' : 'text-signal',
            )}
          >
            {connecting ? 'CONNECTING' : 'CAMERA OFFLINE'}
          </div>
          {source.error && <div className="font-mono text-[11px] text-silver-muted">{source.error}</div>}
          {!connecting && (
            <button
              type="button"
              onClick={onReconnect}
              className="h-[30px] cursor-pointer border border-graphite-600 bg-graphite-900 px-3.5 font-mono text-[11px] tracking-[.1em] hover:border-silver"
            >
              ↻ RECONNECT
            </button>
          )}
        </div>
      )}

      <div className="absolute inset-x-0 top-0 z-[3] flex items-center justify-between gap-2 bg-gradient-to-b from-void/85 to-transparent px-2.5 py-2">
        <span className="truncate font-mono text-[11px] tracking-[.06em]">
          {source.id} · {source.name}
        </span>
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
          {source.fps ? `${source.fps} FPS · ` : ''}FACES SEEN <b className="font-medium text-silver">{source.faces_seen}</b>
        </div>
      )}
      {watched && online && (
        <div className="absolute bottom-2 left-2 border border-signal bg-void/75 px-[7px] py-0.5 font-mono text-[10px] tracking-[.1em] text-lens">
          ◎ LIVE WATCH
        </div>
      )}
      <CornerBrackets />
    </div>
  )
}
