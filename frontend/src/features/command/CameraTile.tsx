import { useEffect, useRef, useState } from 'react'
import { media } from '../../api/client'
import type { Source } from '../../api/types'
import { LiveStream } from '../../components/LiveStream'
import { cn } from '../../lib/cn'

interface CameraTileProps {
  source: Source
  /** The open alert came from this camera. */
  highlighted: boolean
  watched: boolean
  onReconnect: () => void
  /** Stop the feed but keep the tile (replay → play again, camera → reconnect). */
  onStop: () => void
  onRemove: () => void
  /** Flip left-right / rotate 180° (server-side, so detection sees an upright face). */
  onOrient: (mirror: boolean, rotate180: boolean) => void
}

export function CameraTile({ source, highlighted, watched, onReconnect, onStop, onRemove, onOrient }: CameraTileProps) {
  const tile = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === tile.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void tile.current?.requestFullscreen()
  }
  const online = source.status === 'online'
  const connecting = source.status === 'connecting'
  const ended = source.status === 'ended'
  const live = source.kind !== 'replay'
  const playing = online || connecting
  const badge = online
    ? live
      ? 'LIVE'
      : 'REPLAY'
    : connecting
      ? 'CONNECTING'
      : ended
        ? 'ENDED'
        : '⊘ OFFLINE'

  return (
    <div
      ref={tile}
      data-cam={source.id}
      onDoubleClick={online ? toggleFullscreen : undefined}
      className={cn(
        'group relative aspect-video overflow-hidden border bg-hatch-dark',
        fullscreen && 'aspect-auto h-screen w-screen border-none bg-void',
        highlighted
          ? 'border-candidate shadow-candidate'
          : online
            ? 'border-graphite-700'
            : 'border-signal/50',
      )}
    >
      {online && (
        <LiveStream
          src={media.stream(source.id)}
          alt={`${source.name} live view`}
          className="absolute inset-0 h-full w-full object-contain"
        />
      )}

      {ended ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-void/80 px-4 text-center">
          <div className="font-sans font-semibold text-xs tracking-[.03em] text-silver">REPLAY ENDED</div>
          <div className="font-mono text-[11px] text-silver-muted">
            {source.faces_seen} faces seen · alerts stay in the alert list
          </div>
          <div className="flex gap-2">
            <TileButton onClick={onReconnect}>▶ PLAY AGAIN</TileButton>
            <TileButton onClick={onRemove}>✕ REMOVE</TileButton>
          </div>
        </div>
      ) : online ? null : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-void/80 px-4 text-center">
          <div className={cn('text-[26px]', connecting ? 'animate-blink text-silver-muted' : 'text-signal')}>
            {connecting ? '◌' : '⊘'}
          </div>
          <div
            className={cn(
              'font-sans font-semibold text-xs tracking-[.03em]',
              connecting ? 'text-silver-muted' : 'text-signal',
            )}
          >
            {connecting ? 'CONNECTING' : 'CAMERA OFFLINE'}
          </div>
          {source.error && <div className="font-mono text-[11px] text-silver-muted">{source.error}</div>}
          {!connecting && (
            <div className="flex gap-2">
              <TileButton onClick={onReconnect}>↻ RECONNECT</TileButton>
              <TileButton onClick={onRemove}>✕ REMOVE</TileButton>
            </div>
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
        <button
          type="button"
          onClick={playing ? onStop : onRemove}
          title={playing ? 'Stop this feed' : 'Remove this camera'}
          aria-label={`${playing ? 'Stop' : 'Remove'} ${source.name}`}
          className="ml-1 flex h-[22px] w-[22px] flex-none cursor-pointer items-center justify-center border border-graphite-600 bg-void/70 font-mono text-[11px] text-silver-muted hover:border-signal hover:text-signal"
        >
          ✕
        </button>
      </div>

      {online && (
        <div className="absolute top-10 right-2 z-[3] flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <ViewButton active={source.mirror} title="Mirror (flip left-right)" onClick={() => onOrient(!source.mirror, source.rotate180)}>
            ⇋
          </ViewButton>
          <ViewButton active={source.rotate180} title="Rotate 180° (upside-down camera)" onClick={() => onOrient(source.mirror, !source.rotate180)}>
            ↻
          </ViewButton>
          <ViewButton active={fullscreen} title={fullscreen ? 'Exit full screen (Esc)' : 'Full screen (or double-click)'} onClick={toggleFullscreen}>
            {fullscreen ? '⤡' : '⛶'}
          </ViewButton>
        </div>
      )}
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
    </div>
  )
}

function TileButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-[30px] cursor-pointer border border-graphite-600 bg-graphite-900 px-3.5 font-mono text-[11px] tracking-[.1em] hover:border-silver"
    >
      {children}
    </button>
  )
}

function ViewButton({ active, title, onClick, children }: { active: boolean; title: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
      onDoubleClick={(e) => e.stopPropagation()}
      className={cn(
        'flex h-[26px] w-[26px] cursor-pointer items-center justify-center border bg-void/75 font-mono text-[13px] hover:border-silver',
        active ? 'border-signal text-lens' : 'border-graphite-600 text-silver-muted',
      )}
    >
      {children}
    </button>
  )
}
