// App-wide state backed by the SPYDER API. Actions call the backend and update the
// store; WebSocket events keep it current between calls.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  type Dispatch,
  type ReactNode,
} from 'react'

import { api, session, type ProfileFields } from '../api/client'
import { useServerEvents } from '../api/events'
import type { AlertStatus, ModelName, ServerEvent, SourceKind } from '../api/types'
import { formatClock } from '../lib/format'
import { StoreContext } from './context'
import { createInitialState, reducer, type Action, type AppState } from './reducer'

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function useActions(dispatch: Dispatch<Action>, getState: () => AppState) {
  return useMemo(() => {
    const toast = (text: string) => dispatch({ type: 'toast', message: text })

    /** Run an API call; on failure show a toast and rethrow so callers can stop. */
    /** Poll a scan until it finishes, in case a WebSocket update is missed. */
    const follow = async (scanId: string) => {
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 1000))
        const scan = await api.scan(scanId).catch(() => null)
        if (!scan) return
        dispatch({ type: 'upsertScan', scan })
        if (scan.status === 'done' || scan.status === 'failed') return
      }
    }

    async function attempt<T>(call: () => Promise<T>): Promise<T> {
      try {
        return await call()
      } catch (error) {
        toast(message(error))
        throw error
      }
    }

    const refresh = {
      all: async () => {
        try {
          const [system, subjects, recordings, sources, alerts, quickScans] = await Promise.all([
            api.system(),
            api.subjects(),
            api.recordings(),
            api.sources(),
            api.alerts(),
            api.quickScans(),
          ])
          dispatch({
            type: 'loaded',
            snapshot: { system, subjects, recordings, sources, alerts, quickScans },
          })
        } catch (error) {
          dispatch({ type: 'loadFailed', error: message(error) })
        }
      },
      system: async () => dispatch({ type: 'system', system: await api.system() }),
      subjects: async () => dispatch({ type: 'subjects', subjects: await api.subjects() }),
      recordings: async () => dispatch({ type: 'recordings', recordings: await api.recordings() }),
    }

    return {
      refresh,
      toast,
      clearToast: () => dispatch({ type: 'clearToast' }),

      signIn: async (operator: string) => {
        session.operator = operator
        await attempt(() => api.signIn(operator))
        dispatch({ type: 'signedIn', operator })
        await refresh.all()
      },
      signOut: () => {
        session.operator = null
        dispatch({ type: 'signedIn', operator: '' })
      },

      updateSettings: async (changes: { model?: ModelName; target_fpir?: number; quality_gate?: number }) => {
        await attempt(() => api.updateSettings(changes))
        await refresh.system()
      },

      enrol: async (photo: File, fields: ProfileFields) => {
        const subject = await attempt(() => api.enrol(photo, fields))
        await refresh.subjects()
        return subject
      },
      deleteSubject: async (id: string) => {
        await attempt(() => api.deleteSubject(id))
        await refresh.subjects()
        toast(`${id} removed from the watchlist`)
      },

      uploadRecording: async (video: File, name: string, camera: string) => {
        const recording = await attempt(() => api.uploadRecording(video, name, camera))
        await refresh.recordings()
        toast(`${recording.id} · ${recording.name} added`)
        return recording
      },
      deleteRecording: async (id: string) => {
        await attempt(() => api.deleteRecording(id))
        const { search, quickScan } = getState()
        dispatch({ type: 'search', changes: { recordings: search.recordings.filter((r) => r !== id) } })
        dispatch({ type: 'quickScan', changes: { recordings: quickScan.recordings.filter((r) => r !== id) } })
        await refresh.recordings()
        dispatch({ type: 'sources', sources: await api.sources() }) // its replays were stopped
        toast(`${id} deleted`)
      },

      openAlert: (alertId: string) => dispatch({ type: 'openAlert', alertId }),
      closeAlert: () => dispatch({ type: 'closeAlert' }),
      decideAlert: async (id: string, status: Exclude<AlertStatus, 'unverified'>, note: string) => {
        const alert = await attempt(() => api.decideAlert(id, status, note))
        dispatch({ type: 'upsertAlert', alert })
        const verb = { confirmed: '✓ confirmed', rejected: '✕ rejected', escalated: '▲ escalated' }[status]
        toast(`${id} ${verb} by ${getState().operator} · logged`)
      },

      sources: {
        add: async (kind: SourceKind, target: string, name = '') => {
          await attempt(() => api.addSource(kind, target, name))
          dispatch({ type: 'sources', sources: await api.sources() })
        },
        stop: async (id: string) => {
          await attempt(() => api.stopSource(id))
          dispatch({ type: 'sources', sources: await api.sources() })
        },
        remove: async (id: string) => {
          await attempt(() => api.removeSource(id))
          dispatch({ type: 'sources', sources: await api.sources() })
        },
        reconnect: async (id: string) => {
          await attempt(() => api.reconnectSource(id))
          toast(`↻ reconnecting ${id}`)
        },
        orient: async (id: string, mirror: boolean, rotate180: boolean) => {
          await attempt(() => api.orientSource(id, mirror, rotate180))
          dispatch({ type: 'sources', sources: await api.sources() })
        },
      },

      quickScan: {
        start: async (photo: File) => {
          dispatch({ type: 'quickScan', changes: { phase: 'analyzing', photoUrl: URL.createObjectURL(photo) } })
          try {
            const quick = await api.quickScan(photo)
            dispatch({
              type: 'quickScan',
              changes: { phase: 'armed', id: quick.id, quality: quick.quality, armedAt: quick.armed_at },
            })
            toast('◎ LIVE WATCH ARMED')
          } catch (error) {
            dispatch({ type: 'quickScanReset' })
            toast(message(error))
          }
        },
        openPicker: () => dispatch({ type: 'quickScan', changes: { phase: 'picker' } }),
        toggleRecording: (id: string) => {
          const current = getState().quickScan.recordings
          const recordings = current.includes(id) ? current.filter((r) => r !== id) : [...current, id]
          dispatch({ type: 'quickScan', changes: { recordings } })
        },
        run: async () => {
          const { id, recordings } = getState().quickScan
          if (!id) return
          const scan = await attempt(() => api.startScan(id, recordings))
          dispatch({ type: 'upsertScan', scan })
          dispatch({ type: 'quickScan', changes: { phase: 'scanning', scanId: scan.id } })
          void follow(scan.id)
        },
        discard: async () => {
          const { id } = getState().quickScan
          if (id) await attempt(() => api.discardQuickScan(id))
          dispatch({ type: 'quickScanReset' })
          toast('Quick scan discarded · live watch disarmed')
        },
        save: async (fields: ProfileFields) => {
          const { id } = getState().quickScan
          if (!id) throw new Error('No quick scan to save')
          const subject = await attempt(() => api.saveQuickScan(id, fields))
          dispatch({ type: 'quickScanReset' })
          await refresh.subjects()
          return subject
        },
      },

      search: {
        selectTemplate: (templateId: string) => dispatch({ type: 'search', changes: { templateId } }),
        toggleRecording: (id: string) => {
          const current = getState().search.recordings
          const recordings = current.includes(id) ? current.filter((r) => r !== id) : [...current, id]
          dispatch({ type: 'search', changes: { recordings } })
        },
        start: async () => {
          const { templateId, recordings } = getState().search
          if (!templateId) return toast('Pick a subject first')
          if (recordings.length === 0) return toast('Pick at least one recording')
          const scan = await attempt(() => api.startScan(templateId, recordings))
          dispatch({ type: 'upsertScan', scan })
          dispatch({ type: 'search', changes: { scanId: scan.id } })
          void follow(scan.id)
        },
        showScan: (scanId: string) => dispatch({ type: 'search', changes: { scanId } }),
        reset: () => dispatch({ type: 'search', changes: { scanId: null } }),
      },
    }
  }, [dispatch, getState])
}

export type AppActions = ReturnType<typeof useActions>

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    createInitialState(session.operator, formatClock(new Date())),
  )
  // Actions read the latest state through a ref so their identity stays stable.
  const stateRef = useRef(state)
  useLayoutEffect(() => {
    stateRef.current = state
  }, [state])
  const getState = useCallback(() => stateRef.current, [])
  const actions = useActions(dispatch, getState)
  const signedIn = Boolean(state.operator)

  // Load everything once signed in (also after a page reload with a stored session).
  useEffect(() => {
    if (signedIn) void actions.refresh.all()
  }, [signedIn, actions])

  // Wall clock for the status bar.
  useEffect(() => {
    const id = setInterval(() => dispatch({ type: 'tick', clock: formatClock(new Date()) }), 1000)
    return () => clearInterval(id)
  }, [])

  const onEvent = useCallback(
    (event: ServerEvent) => {
      dispatch({ type: 'server', event })
      if (event.type === 'subject' || event.type === 'alert') void actions.refresh.subjects()
      if (event.type === 'system' && event.status === 'ready') void actions.refresh.all()
    },
    [actions],
  )
  const onConnection = useCallback((connected: boolean) => dispatch({ type: 'connection', connected }), [])
  useServerEvents(signedIn, onEvent, onConnection)

  const store = useMemo(() => ({ state, actions }), [state, actions])
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
