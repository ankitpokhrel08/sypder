import { NavLink, Outlet } from 'react-router-dom'

import mark from '../assets/spyder-mark.png'
import { AlertModal } from '../features/alerts/AlertModal'
import { cn } from '../lib/cn'
import { formatCount } from '../lib/format'
import { falseAlarmLabel, modelLabel } from '../lib/matching'
import { useStore } from '../state/context'
import { facesSeen } from '../state/selectors'

const NAV = [
  { to: '/', glyph: '◎', label: 'CMD', title: 'Command Centre' },
  { to: '/watchlist', glyph: '◉', label: 'WATCH', title: 'Watchlist' },
  { to: '/add', glyph: '+', label: 'ADD', title: 'Add subject' },
  { to: '/search', glyph: '⌕', label: 'SEARCH', title: 'Search recordings' },
  { to: '/cameras', glyph: '▣', label: 'CAMS', title: 'Cameras' },
  { to: '/settings', glyph: '◈', label: 'CALIB', title: 'Settings & calibration' },
  { to: '/log', glyph: '≡', label: 'LOG', title: 'Activity log' },
]

export function AppShell() {
  return (
    <div className="relative grid h-screen min-h-[760px] grid-cols-[76px_minmax(0,1fr)] grid-rows-[46px_minmax(0,1fr)_28px] overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-web" />
      <div className="pointer-events-none absolute inset-0 z-50 bg-scanlines" />

      <StatusBar />
      <NavRail />
      <main className="relative min-w-0 overflow-auto">
        <BackendBanner />
        <Outlet />
      </main>
      <footer className="col-span-2 flex items-center justify-center gap-2.5 border-t border-graphite-700 bg-void-raised px-4 text-center text-[11px] text-silver-muted">
        <span className="text-candidate">◇</span>
        <i>SPYDER produces investigative leads only. All candidates require human verification.</i>
      </footer>

      <AlertModal />
    </div>
  )
}

function BackendBanner() {
  const { state, actions } = useStore()
  if (state.backend === 'error') {
    return (
      <div className="m-4 flex items-center justify-between gap-4 border border-signal bg-signal/10 px-4 py-3 font-mono text-xs">
        <span>
          ✕ BACKEND UNREACHABLE — {state.backendError}. Start it with <code>make backend</code>.
        </span>
        <button type="button" onClick={() => void actions.refresh.all()} className="cursor-pointer underline">
          RETRY
        </button>
      </div>
    )
  }
  if (state.backendError) {
    return (
      <div className="m-4 border border-candidate bg-candidate/10 px-4 py-3 font-mono text-xs">
        ⚠ {state.backendError}
      </div>
    )
  }
  return null
}

function StatusBar() {
  const { state } = useStore()
  const system = state.system
  const online = state.sources.filter((s) => s.status === 'online').length
  const stats: [string, string][] = [
    ['MODEL', modelLabel(system?.model)],
    ['THRESHOLD', system ? `${system.threshold.toFixed(2)}${system.threshold_source === 'provisional' ? '*' : ''}` : '—'],
    ['FALSE ALARMS', system ? falseAlarmLabel(system.target_fpir) : '—'],
    ['CAMERAS', `${online}/${state.sources.length}`],
    ['FACES', formatCount(facesSeen(state))],
    ['WATCHLIST', String(state.subjects.length)],
  ]

  return (
    <header className="col-span-2 flex min-w-0 items-center gap-5 border-b border-graphite-700 bg-void-raised pr-4">
      <div className="flex h-full w-[76px] items-center justify-center border-r border-graphite-700">
        <img src={mark} alt="" className="h-[34px] w-[34px] drop-shadow-[0_0_8px_rgba(250,10,26,.5)]" />
      </div>
      <div className="font-display text-[15px] tracking-[.32em] text-glow">
        SP<span className="text-signal text-glow-signal">Y</span>DER
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-[18px] overflow-hidden font-mono text-[11px] tracking-[.06em] whitespace-nowrap text-silver-muted">
        {stats.map(([label, value]) => (
          <span key={label} title={label === 'THRESHOLD' && value.endsWith('*') ? 'Provisional — run calibration' : undefined}>
            {label} <b className="font-medium text-silver">{value}</b>
          </span>
        ))}
      </div>
      <div className="flex items-center gap-3.5 font-mono text-[11px] whitespace-nowrap">
        <span className="flex items-center gap-1.5" title={state.connected ? 'Live connection' : 'Reconnecting…'}>
          <span className={cn('h-1.5 w-1.5 rounded-full', state.connected ? 'bg-confirmed' : 'animate-blink bg-signal')} />
          {state.operator}
        </span>
        <span className="text-[13px]">{state.clock}</span>
      </div>
    </header>
  )
}

function NavRail() {
  return (
    <nav className="flex flex-col gap-0.5 border-r border-graphite-700 bg-void-raised py-2.5">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          title={item.title}
          className={({ isActive }) =>
            cn(
              'relative flex h-[60px] flex-col items-center justify-center gap-[5px] hover:bg-graphite-900 hover:text-silver',
              isActive ? 'bg-graphite-900 text-silver' : 'text-silver-muted',
            )
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={cn('absolute top-3 bottom-3 left-0 w-0.5', isActive && 'bg-signal shadow-[0_0_10px_#FA0A1A]')}
              />
              <span className="text-[19px] leading-none">{item.glyph}</span>
              <span className="font-mono text-[9px] tracking-[.12em]">{item.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
