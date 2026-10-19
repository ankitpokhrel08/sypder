import { NavLink, Outlet } from 'react-router-dom'

import { AlertModal } from '../features/alerts/AlertModal'
import { cn } from '../lib/cn'
import { useStore } from '../state/context'
import { StatusBar } from './StatusBar'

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
