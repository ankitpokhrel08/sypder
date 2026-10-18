import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import { Toast } from '../components/Toast'
import { BootScreen } from '../features/boot/BootScreen'
import { CamerasPage } from '../features/cameras/CamerasPage'
import { CommandCentre } from '../features/command/CommandCentre'
import { AddSubjectPage } from '../features/enrol/AddSubjectPage'
import { ActivityLogPage } from '../features/log/ActivityLogPage'
import { SearchPage } from '../features/search/SearchPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { SubjectProfile } from '../features/watchlist/SubjectProfile'
import { WatchlistPage } from '../features/watchlist/WatchlistPage'
import { useStore } from '../state/context'
import { StoreProvider } from '../state/store'
import { AppShell } from './AppShell'

function RequireOperator({ children }: { children: ReactNode }) {
  const { state } = useStore()
  return state.operator ? children : <Navigate to="/boot" replace />
}

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/boot" element={<BootScreen />} />
          <Route
            element={
              <RequireOperator>
                <AppShell />
              </RequireOperator>
            }
          >
            <Route index element={<CommandCentre />} />
            <Route path="watchlist" element={<WatchlistPage />} />
            <Route path="watchlist/:subjectId" element={<SubjectProfile />} />
            <Route path="add" element={<AddSubjectPage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="cameras" element={<CamerasPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="log" element={<ActivityLogPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toast />
      </BrowserRouter>
    </StoreProvider>
  )
}
