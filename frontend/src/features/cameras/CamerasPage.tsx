import type { ReactNode } from 'react'

import { PageHeader } from '../../components/ui'
import { CAMERAS } from '../../data/mock'
import { cn } from '../../lib/cn'
import { useStore } from '../../state/context'
import { isCameraOnline, onlineCameraCount } from '../../state/selectors'

export function CamerasPage() {
  const { state, actions } = useStore()
  const online = onlineCameraCount(state)
  const offline = CAMERAS.length - online

  return (
    <div className="flex max-w-[1300px] flex-col gap-5 p-6">
      <PageHeader
        label="CAMERAS & SOURCES"
        title={`${online} / ${CAMERAS.length} CAMERAS ONLINE${offline > 0 ? ` · ${offline} OFFLINE` : ''}`}
      />

      <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3.5">
        {CAMERAS.map((camera) => {
          const isOnline = isCameraOnline(camera, state)
          const live = camera.kind !== 'replay'
          return (
            <div key={camera.id} className="flex cut-tr-12 flex-col gap-3 border border-graphite-700 bg-graphite-900/75 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[13px]">{camera.name}</span>
                <span
                  className={cn(
                    'border px-[7px] py-0.5 font-mono text-[10px] tracking-[.12em]',
                    !isOnline || live ? 'text-signal' : 'text-silver',
                    !isOnline ? 'border-signal' : live ? 'border-signal/60' : 'border-graphite-600',
                  )}
                >
                  {!isOnline ? '⊘ OFFLINE' : live ? 'LIVE' : 'REPLAY'}
                </span>
              </div>
              <div className="flex h-[120px] items-center justify-center border border-graphite-700 bg-hatch font-mono text-[10px] tracking-[.1em] text-silver-muted">
                {!isOnline ? '⊘ NO SIGNAL' : live ? 'LIVE PREVIEW' : 'REPLAY PREVIEW'}
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs [&_dt]:text-silver-muted">
                <dt>Source</dt>
                <dd>{camera.sourceLabel}</dd>
                <dt>Connection</dt>
                <dd className={cn('font-mono', isOnline ? 'text-confirmed' : 'text-signal')}>
                  {isOnline ? 'CONNECTED' : 'DISCONNECTED'}
                </dd>
                <dt>Resolution</dt>
                <dd className="font-mono">{camera.resolution}</dd>
              </dl>
              <button
                type="button"
                onClick={() => actions.reconnectCamera(camera.id)}
                className="h-8 cursor-pointer border border-graphite-600 bg-graphite-800 font-mono text-[11px] tracking-[.1em] hover:border-silver"
              >
                ↻ RECONNECT
              </button>
            </div>
          )
        })}
      </div>

      <section className="flex flex-col gap-3">
        <span className="font-mono text-[11px] tracking-[.16em] text-silver-muted">// ADD SOURCE</span>
        <div className="grid grid-cols-3 gap-3.5">
          <SourceOption
            title="▶ RECORDED VIDEO"
            description="MP4 or MOV file. Plays on the wall as REPLAY."
            onClick={() => actions.showToast('Choose a video file to add as REPLAY')}
          />
          <SourceOption
            title="● LAPTOP CAMERA"
            description="Built-in webcam. Shown as LIVE."
            onClick={() => actions.showToast('LAPTOP-CAM already connected')}
          />
          <div className="flex flex-col gap-2 border border-dashed border-graphite-700 p-[18px] text-silver-muted">
            <span className="flex items-center justify-between">
              <span className="font-display text-[13px] tracking-[.08em]">◇ NETWORK CAMERA</span>
              <span className="border border-graphite-600 px-1.5 py-px font-mono text-[9px] tracking-[.1em]">
                COMING SOON
              </span>
            </span>
            <span className="text-xs leading-normal">Android phone (IP Webcam) or RTSP CCTV.</span>
          </div>
        </div>
      </section>
    </div>
  )
}

function SourceOption({ title, description, onClick }: { title: ReactNode; description: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex cursor-pointer flex-col gap-2 border border-graphite-600 bg-graphite-900 p-[18px] text-left hover:border-signal"
    >
      <span className="font-display text-[13px] tracking-[.08em]">{title}</span>
      <span className="text-xs leading-normal text-silver-muted">{description}</span>
    </button>
  )
}
