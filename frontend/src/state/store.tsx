// App-wide state: a single reducer exposed through context as named actions.

import { useMemo, useReducer, type Dispatch, type ReactNode } from 'react'

import { formatClock } from '../lib/format'
import { THRESHOLD_BY_RATE } from '../lib/matching'
import type { AlertStatus, Settings, Subject } from '../types'
import { StoreContext } from './context'
import { createInitialState, reducer, type Action } from './reducer'

const now = () => formatClock(new Date())

function useActionsFor(dispatch: Dispatch<Action>) {
  return useMemo(
    () => ({
      signIn: (operator: string) => dispatch({ type: 'signIn', operator, time: now() }),
      tick: () => dispatch({ type: 'tick', time: now() }),
      updateSettings: (settings: Partial<Settings>) => dispatch({ type: 'updateSettings', settings }),
      openAlert: (alertId: string) => dispatch({ type: 'openAlert', alertId }),
      closeAlert: () => dispatch({ type: 'closeAlert' }),
      decideAlert: (alertId: string, status: AlertStatus, note: string) =>
        dispatch({ type: 'decideAlert', alertId, status, note, time: now() }),
      reconnectCamera: (cameraId: string) => dispatch({ type: 'reconnectCamera', cameraId }),
      addSubject: (subject: Subject) => dispatch({ type: 'addSubject', subject, time: now() }),
      showToast: (message: string) => dispatch({ type: 'showToast', message }),
      clearToast: () => dispatch({ type: 'clearToast' }),

      quickScan: {
        start: (photo: string | null) => dispatch({ type: 'quickScanStart', photo }),
        armed: () => dispatch({ type: 'quickScanArmed', time: now() }),
        openPicker: () => dispatch({ type: 'quickScanOpenPicker' }),
        toggleRecording: (recordingId: string) =>
          dispatch({ type: 'quickScanToggleRecording', recordingId }),
        run: () => dispatch({ type: 'quickScanRun' }),
        progress: (progress: number) => dispatch({ type: 'quickScanProgress', progress }),
        finish: (facesChecked: number) =>
          dispatch({ type: 'quickScanFinish', facesChecked, time: now() }),
        discard: () => dispatch({ type: 'quickScanDiscard' }),
        reset: () => dispatch({ type: 'quickScanReset' }),
      },

      search: {
        selectSubject: (subjectId: string) => dispatch({ type: 'searchSelectSubject', subjectId }),
        toggleRecording: (recordingId: string) => dispatch({ type: 'searchToggleRecording', recordingId }),
        start: () => dispatch({ type: 'searchStart' }),
        progress: (progress: number) => dispatch({ type: 'searchProgress', progress }),
        finish: () => dispatch({ type: 'searchFinish', time: now() }),
        reset: () => dispatch({ type: 'searchReset' }),
        showResults: (recordings: string[]) => dispatch({ type: 'searchShowResults', recordings }),
      },
    }),
    [dispatch],
  )
}

export type AppActions = ReturnType<typeof useActionsFor>

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => createInitialState(new Date()))
  const actions = useActionsFor(dispatch)
  const threshold = THRESHOLD_BY_RATE[state.settings.falseAlarmRate]

  const store = useMemo(() => ({ state, actions, threshold }), [state, actions, threshold])
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
