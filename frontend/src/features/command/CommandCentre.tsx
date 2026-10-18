import { useNavigate } from 'react-router-dom'

import { SectionLabel, TextLink } from '../../components/ui'
import { CAMERAS, WATCHING_CAMERAS } from '../../data/mock'
import { cn } from '../../lib/cn'
import { matchBand } from '../../lib/matching'
import { useStore } from '../../state/context'
import {
  isCameraOnline,
  isQuickScanWatching,
  onlineCameraCount,
  pendingAlerts,
  subjectById,
} from '../../state/selectors'
import type { FeedKind } from '../../types'
import { CameraTile } from './CameraTile'
import { QuickScan } from './QuickScan'
import { SubjectStatusRing } from './SubjectStatusRing'

export function CommandCentre() {
  return (
    <div className="grid min-h-full grid-cols-[minmax(0,1fr)_340px] gap-4 p-4">
      <div className="flex min-w-0 flex-col gap-4">
        <CameraWall />
        <div className="grid min-h-[200px] flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-4">
          <WatchlistStrip />
          <ActivityFeed />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <QuickScan />
        <AlertStack />
      </div>
    </div>
  )
}

function CameraWall() {
  const { state, actions } = useStore()
  const pending = pendingAlerts(state)
  const watching = isQuickScanWatching(state)
  const online = onlineCameraCount(state)
  const offline = CAMERAS.length - online

  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <SectionLabel>// CAMERA WALL</SectionLabel>
        <span className="font-mono text-[11px] text-silver-muted">
          {online} / {CAMERAS.length} CAMERAS ONLINE{offline > 0 && ` · ${offline} OFFLINE`}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {CAMERAS.map((camera) => (
          <CameraTile
            key={camera.id}
            camera={camera}
            online={isCameraOnline(camera, state)}
            faces={camera.baseFaces + Math.floor(state.tick / 3)}
            candidateFaceIds={pending.filter((a) => a.cameraId === camera.id).map((a) => a.faceId)}
            highlighted={state.alerts.some((a) => a.id === state.openAlertId && a.cameraId === camera.id)}
            watched={watching && WATCHING_CAMERAS.includes(camera.id)}
            onReconnect={() => actions.reconnectCamera(camera.id)}
          />
        ))}
      </div>
    </>
  )
}

function WatchlistStrip() {
  const { state } = useStore()
  const navigate = useNavigate()

  return (
    <section className="flex cut-12 flex-col gap-3 border border-graphite-700 bg-graphite-900/70 p-3.5">
      <div className="flex items-baseline justify-between">
        <SectionLabel>// WATCHLIST · {state.subjects.length}</SectionLabel>
        <TextLink onClick={() => navigate('/watchlist')}>VIEW ALL →</TextLink>
      </div>
      <div className="flex flex-wrap gap-3">
        {state.subjects.map((subject) => (
          <button
            key={subject.id}
            type="button"
            title={subject.name}
            onClick={() => navigate(`/watchlist/${subject.id}`)}
            className="flex w-[58px] cursor-pointer flex-col items-center gap-1.5"
          >
            <SubjectStatusRing subject={subject} />
            <span
              className={cn(
                'font-mono text-[9px] tracking-[.06em] whitespace-nowrap',
                subject.status === 'seen' ? 'text-candidate' : 'text-silver-muted',
              )}
            >
              {subject.status === 'seen' ? 'SEEN' : 'WATCHING'}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-auto flex gap-3.5 font-mono text-[10px] text-silver-muted">
        <span>
          <span className="text-candidate">●</span> SEEN = recently sighted
        </span>
        <span>◌ WATCHING = no sighting yet</span>
      </div>
    </section>
  )
}

const FEED_COLOR: Record<FeedKind, string> = {
  candidate: 'text-candidate',
  low: 'text-rejected',
  scan: 'text-signal',
  none: 'text-silver',
}

function ActivityFeed() {
  const { state } = useStore()
  return (
    <section className="flex min-h-0 cut-12 flex-col gap-2.5 border border-graphite-700 bg-void-raised/85 p-3.5">
      <div className="flex items-baseline justify-between">
        <SectionLabel>// ACTIVITY FEED</SectionLabel>
        <span className="font-mono text-[10px] text-confirmed">● STREAMING</span>
      </div>
      <div className="flex max-h-[220px] min-h-0 flex-1 flex-col gap-[5px] overflow-hidden font-mono text-[11.5px] leading-[1.35] [mask-image:linear-gradient(#000_70%,transparent)]">
        {state.feed.map((line) => (
          <div key={line.id} className={cn('flex gap-2 whitespace-nowrap', FEED_COLOR[line.kind])}>
            <span className="text-silver-muted">{line.time}</span>
            <span>·</span>
            <span className="w-[84px] flex-none">{line.camera}</span>
            <span>·</span>
            <span className="truncate">{line.message}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function AlertStack() {
  const { state, actions, threshold } = useStore()
  const [top, ...rest] = pendingAlerts(state)
  const subject = top && subjectById(state, top.subjectId)

  return (
    <section className="flex flex-col gap-2.5">
      <SectionLabel>// UNCHECKED ALERTS · {rest.length + (top ? 1 : 0)}</SectionLabel>
      {top ? (
        <>
          <div className="relative pb-3">
            <button
              type="button"
              onClick={() => actions.openAlert(top.id)}
              className="relative z-[2] grid w-full cursor-pointer animate-pulse-candidate grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 border border-candidate bg-[#1A160E] p-3 text-left hover:bg-[#221C10]"
            >
              <span className="relative h-11 w-11 overflow-hidden bg-graphite-700">
                <span className="absolute top-[18%] left-[30%] h-[40%] w-[40%] rounded-full bg-[#6A6A78]" />
                <span className="absolute top-[62%] left-[12%] h-1/2 w-[76%] rounded-t-[50%] bg-[#454550]" />
              </span>
              <span className="flex min-w-0 flex-col gap-[3px]">
                <span className="font-mono text-[10px] tracking-[.1em] text-candidate">
                  ⚠ CANDIDATE MATCH — UNVERIFIED
                </span>
                <span className="text-[13px] font-semibold">
                  {top.subjectId} · {subject?.name}
                </span>
                <span className="font-mono text-[10px] text-silver-muted">
                  {top.id} · {top.cameraId} · {top.time}
                </span>
              </span>
              <span className="font-mono text-lg text-candidate">{top.similarity.toFixed(2)}</span>
            </button>
            {rest.length > 0 && (
              <>
                <div className="absolute inset-x-2 bottom-1.5 z-[1] h-5 border border-candidate/50 bg-[#141210]" />
                <div className="absolute inset-x-4 bottom-0 h-5 border border-candidate/30 bg-[#100F0D]" />
              </>
            )}
          </div>
          {rest.map((alert) => (
            <button
              key={alert.id}
              type="button"
              onClick={() => actions.openAlert(alert.id)}
              className="cursor-pointer text-left font-mono text-[10px] text-silver-muted hover:text-silver"
            >
              +1 more · {alert.id} · {alert.cameraId} · {alert.similarity.toFixed(2)} ·{' '}
              {matchBand(alert.similarity, threshold)}
            </button>
          ))}
        </>
      ) : (
        <div className="border border-graphite-700 p-3.5 font-mono text-[11px] text-silver-muted">
          ✓ All alerts reviewed. Cameras still watching.
        </div>
      )}
    </section>
  )
}
