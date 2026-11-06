import { useEffect, useState, type ReactNode } from 'react'

import { api, media } from '../../api/client'
import type { CameraDevice } from '../../api/types'
import { LiveStream } from '../../components/LiveStream'
import { Button, PageHeader, SectionLabel } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatDuration } from '../../lib/format'
import { useStore } from '../../state/context'
import { onlineSources } from '../../state/selectors'

type Panel = null | 'replay' | 'camera' | 'network'

export function CamerasPage() {
  const { state, actions } = useStore()
  const [panel, setPanel] = useState<Panel>(null)
  const online = onlineSources(state).length
  const offline = state.sources.length - online
  const hasLaptop = state.sources.some((s) => s.kind === 'live')

  return (
    <div className="flex max-w-[1300px] flex-col gap-5 p-6">
      <PageHeader
        label="CAMERAS & SOURCES"
        title={`${online} / ${state.sources.length} CAMERAS ONLINE${offline > 0 ? ` · ${offline} OFFLINE` : ''}`}
      />

      {state.sources.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3.5">
          {state.sources.map((source) => {
            const isOnline = source.status === 'online'
            const live = source.kind !== 'replay'
            return (
              <div key={source.id} className="flex cut-tr-12 flex-col gap-3 border border-graphite-700 bg-graphite-900/75 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-[13px]">
                    {source.id} · {source.name}
                  </span>
                  <span
                    className={cn(
                      'flex-none border px-[7px] py-0.5 font-mono text-[10px] tracking-[.12em]',
                      !isOnline || live ? 'text-signal' : 'text-silver',
                      !isOnline ? 'border-signal' : live ? 'border-signal/60' : 'border-graphite-600',
                    )}
                  >
                    {isOnline
                      ? live
                        ? 'LIVE'
                        : 'REPLAY'
                      : { online: 'ONLINE', connecting: 'CONNECTING', ended: 'ENDED', offline: '⊘ OFFLINE', stopped: 'STOPPED' }[
                          source.status
                        ]}
                  </span>
                </div>
                <div className="relative flex h-[140px] items-center justify-center overflow-hidden border border-graphite-700 bg-hatch font-mono text-[10px] tracking-[.1em] text-silver-muted">
                  {isOnline ? (
                    <LiveStream src={media.stream(source.id)} alt={`${source.name} preview`} className="h-full w-full object-contain" />
                  ) : source.status === 'ended' ? (
                    'REPLAY ENDED'
                  ) : (
                    '⊘ NO SIGNAL'
                  )}
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs [&_dt]:text-silver-muted">
                  <dt>Source</dt>
                  <dd>{{ replay: 'Recorded video (plays once)', live: 'Camera', network: 'Network camera' }[source.kind]}</dd>
                  <dt>Connection</dt>
                  <dd className={cn('font-mono', isOnline ? 'text-confirmed' : 'text-signal')}>
                    {isOnline ? 'CONNECTED' : source.error || source.status.toUpperCase()}
                  </dd>
                  <dt>Resolution</dt>
                  <dd className="font-mono">
                    {source.resolution}
                    {source.fps ? ` · ${source.fps} fps` : ''}
                  </dd>
                </dl>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="quiet" className="h-8 text-[11px]" onClick={() => void actions.sources.reconnect(source.id)}>
                    {source.kind === 'replay' ? '▶ PLAY AGAIN' : '↻ RECONNECT'}
                  </Button>
                  <Button className="h-8 text-[10px] hover:border-signal" onClick={() => void actions.sources.remove(source.id)}>
                    REMOVE
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <section className="flex flex-col gap-3">
        <SectionLabel>ADD SOURCE</SectionLabel>
        <div className="grid grid-cols-3 gap-3.5">
          <SourceOption
            title="▶ RECORDED VIDEO"
            description="Plays a saved recording once on the wall as REPLAY, as if it were live."
            active={panel === 'replay'}
            onClick={() => setPanel(panel === 'replay' ? null : 'replay')}
          />
          <SourceOption
            title="● LAPTOP CAMERA"
            description={hasLaptop ? 'Already connected.' : 'Built-in webcam (or pick another camera). Shown as LIVE.'}
            disabled={hasLaptop}
            active={panel === 'camera'}
            onClick={() => setPanel(panel === 'camera' ? null : 'camera')}
          />
          <SourceOption
            title="◇ NETWORK CAMERA"
            badge="BETA"
            description="Android phone (IP Webcam app) or an RTSP CCTV camera, by URL."
            active={panel === 'network'}
            onClick={() => setPanel(panel === 'network' ? null : 'network')}
          />
        </div>
        {panel === 'replay' && <ReplayPicker onDone={() => setPanel(null)} />}
        {panel === 'camera' && <CameraPicker onDone={() => setPanel(null)} />}
        {panel === 'network' && <NetworkForm onDone={() => setPanel(null)} />}
      </section>
    </div>
  )
}

function ReplayPicker({ onDone }: { onDone: () => void }) {
  const { state, actions } = useStore()
  if (state.recordings.length === 0) {
    return (
      <p className="border border-graphite-700 p-4 text-xs text-silver-muted">
        No recordings yet. Upload one on the Search screen (or with <code>spyderweb add-recording</code>).
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-1.5 border border-graphite-700 bg-void-raised p-3">
      {state.recordings.map((r) => (
        <div key={r.id} className="flex gap-1.5">
          <button
            type="button"
            disabled={!r.available}
            onClick={async () => {
              await actions.sources.add('replay', r.id)
              onDone()
            }}
            className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 border border-graphite-700 px-3 py-2 text-left text-xs hover:border-signal disabled:opacity-40"
          >
            <span className="truncate">
              {r.id} · {r.name}
            </span>
            <span className="font-mono text-[10px] text-silver-muted">{formatDuration(r.duration_s)}</span>
          </button>
          <button
            type="button"
            title="Delete recording"
            aria-label={`Delete ${r.name}`}
            onClick={() => {
              if (window.confirm(`Delete ${r.id} · ${r.name}? Its index and uploaded file are removed.`)) {
                void actions.deleteRecording(r.id)
              }
            }}
            className="w-9 flex-none cursor-pointer border border-graphite-700 font-mono text-[11px] text-silver-muted hover:border-signal hover:text-signal"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}

function CameraPicker({ onDone }: { onDone: () => void }) {
  const { actions } = useStore()
  const [devices, setDevices] = useState<CameraDevice[] | null>(null)

  useEffect(() => {
    // Virtual cameras (OBS, Zoom) re-broadcast other video; only real cameras are offered.
    api.cameras().then((all) => setDevices(all.filter((d) => !d.virtual)), () => setDevices([]))
  }, [])

  if (devices === null) return <p className="p-3 font-mono text-xs text-silver-muted">Looking for cameras…</p>
  if (devices.length === 0) {
    return <p className="border border-graphite-700 p-4 text-xs text-silver-muted">No camera found.</p>
  }
  return (
    <div className="flex flex-col gap-1.5 border border-graphite-700 bg-void-raised p-3">
      {devices.map((d) => (
        <button
          key={d.index}
          type="button"
          onClick={async () => {
            await actions.sources.add('live', String(d.index), d.name)
            onDone()
          }}
          className="flex cursor-pointer items-center justify-between gap-3 border border-graphite-700 px-3 py-2 text-left text-xs hover:border-signal"
        >
          <span>{d.name}</span>
          <span className="font-mono text-[10px] text-silver-muted">
            {d.built_in ? 'LAPTOP CAMERA' : `CAMERA ${d.index}`}
          </span>
        </button>
      ))}
      <p className="font-mono text-[10px] text-silver-muted">macOS asks for camera access the first time.</p>
    </div>
  )
}

function NetworkForm({ onDone }: { onDone: () => void }) {
  const { actions } = useStore()
  const [url, setUrl] = useState('http://192.168.1.12:8080/video')
  const [name, setName] = useState('Phone')
  return (
    <form
      className="flex flex-wrap items-end gap-3 border border-graphite-700 bg-void-raised p-3"
      onSubmit={async (e) => {
        e.preventDefault()
        await actions.sources.add('network', url.trim(), name.trim())
        onDone()
      }}
    >
      <label className="flex min-w-[320px] flex-1 flex-col gap-1.5">
        <span className="font-mono text-[10px] tracking-[.14em] text-silver-muted">STREAM URL</span>
        <input value={url} onChange={(e) => setUrl(e.target.value)} className="h-9 border border-graphite-600 bg-graphite-700 px-3 font-mono text-xs outline-none focus:border-signal" />
      </label>
      <label className="flex w-48 flex-col gap-1.5">
        <span className="font-mono text-[10px] tracking-[.14em] text-silver-muted">NAME</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className="h-9 border border-graphite-600 bg-graphite-700 px-3 text-xs outline-none focus:border-signal" />
      </label>
      <Button type="submit" variant="primary" className="h-9">
        CONNECT
      </Button>
      <p className="w-full font-mono text-[10px] text-silver-muted">
        Phone and laptop must be on the same Wi-Fi. In the IP Webcam app, tap “Start server” and use the shown address + /video.
      </p>
    </form>
  )
}

function SourceOption({
  title,
  description,
  badge,
  active,
  disabled,
  onClick,
}: {
  title: ReactNode
  description: string
  badge?: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex cursor-pointer flex-col gap-2 border bg-graphite-900 p-[18px] text-left hover:border-signal disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-graphite-600',
        active ? 'border-signal' : 'border-graphite-600',
      )}
    >
      <span className="flex items-center justify-between">
        <span className="font-sans font-semibold text-[13px] tracking-[.03em]">{title}</span>
        {badge && (
          <span className="border border-graphite-600 px-1.5 py-px font-mono text-[9px] tracking-[.1em] text-silver-muted">{badge}</span>
        )}
      </span>
      <span className="text-xs leading-normal text-silver-muted">{description}</span>
    </button>
  )
}
