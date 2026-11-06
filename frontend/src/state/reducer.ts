// Pure state transitions. Server data arrives via `loaded`, `server` (WebSocket) and
// small upserts after API calls; no fetching or timers here.

import type {
  Alert,
  FeedLine,
  QuickScan,
  Recording,
  Scan,
  ServerEvent,
  Source,
  Subject,
  SystemInfo,
} from '../api/types'

const FEED_LENGTH = 14

export type QuickScanPhase =
  | 'idle'
  | 'analyzing'
  | 'armed'
  | 'picker'
  | 'scanning'
  | 'found'
  | 'no-match'

export interface QuickScanState {
  phase: QuickScanPhase
  id: string | null
  photoUrl: string | null
  quality: number | null
  armedAt: string | null
  recordings: string[]
  scanId: string | null
}

export interface SearchState {
  templateId: string | null
  recordings: string[]
  scanId: string | null
}

export interface AppState {
  operator: string | null
  connected: boolean
  backend: 'loading' | 'ready' | 'error'
  backendError: string
  system: SystemInfo | null
  subjects: Subject[]
  recordings: Recording[]
  sources: Source[]
  alerts: Alert[]
  feed: (FeedLine & { id: number })[]
  scans: Record<string, Scan>
  quickScan: QuickScanState
  search: SearchState
  openAlertId: string | null
  /** Alerts raised while this app is open, newest first (the popup's "also detected" stack). */
  raisedThisSession: string[]
  toast: { id: number; message: string } | null
  clock: string
}

export interface Snapshot {
  system: SystemInfo
  subjects: Subject[]
  recordings: Recording[]
  sources: Source[]
  alerts: Alert[]
  quickScans: QuickScan[]
}

export type Action =
  | { type: 'signedIn'; operator: string }
  | { type: 'loaded'; snapshot: Snapshot }
  | { type: 'loadFailed'; error: string }
  | { type: 'connection'; connected: boolean }
  | { type: 'server'; event: ServerEvent }
  | { type: 'tick'; clock: string }
  | { type: 'system'; system: SystemInfo }
  | { type: 'subjects'; subjects: Subject[] }
  | { type: 'recordings'; recordings: Recording[] }
  | { type: 'sources'; sources: Source[] }
  | { type: 'upsertAlert'; alert: Alert }
  | { type: 'openAlert'; alertId: string }
  | { type: 'closeAlert' }
  | { type: 'toast'; message: string }
  | { type: 'clearToast' }
  | { type: 'quickScan'; changes: Partial<QuickScanState> }
  | { type: 'quickScanReset' }
  | { type: 'search'; changes: Partial<SearchState> }
  | { type: 'upsertScan'; scan: Scan }

export const IDLE_QUICK_SCAN: QuickScanState = {
  phase: 'idle',
  id: null,
  photoUrl: null,
  quality: null,
  armedAt: null,
  recordings: [],
  scanId: null,
}

export function createInitialState(operator: string | null, clock: string): AppState {
  return {
    operator,
    connected: false,
    backend: 'loading',
    backendError: '',
    system: null,
    subjects: [],
    recordings: [],
    sources: [],
    alerts: [],
    feed: [],
    scans: {},
    quickScan: IDLE_QUICK_SCAN,
    search: { templateId: null, recordings: [], scanId: null },
    openAlertId: null,
    raisedThisSession: [],
    toast: null,
    clock,
  }
}

let feedCounter = 0

function upsert<T extends { id: string }>(items: T[], item: T): T[] {
  const index = items.findIndex((x) => x.id === item.id)
  if (index === -1) return [item, ...items]
  const copy = items.slice()
  copy[index] = item
  return copy
}

function toast(state: AppState, message: string): AppState['toast'] {
  return { id: (state.toast?.id ?? 0) + 1, message }
}

const isFinished = (scan: Scan | undefined) => scan?.status === 'done' || scan?.status === 'failed'

/** Store a scan update and advance the quick-scan panel when its scan finishes. */
function withScan(state: AppState, scan: Scan): AppState {
  // Updates can arrive out of order (a cached scan may finish before its start request
  // returns); never let a finished scan fall back to an earlier state.
  if (isFinished(state.scans[scan.id]) && !isFinished(scan)) return state
  const scans = { ...state.scans, [scan.id]: scan }
  let { quickScan } = state
  const finished = scan.status === 'done' || scan.status === 'failed'
  if (quickScan.scanId === scan.id && finished) {
    const found = scan.status === 'done' && (scan.result?.candidates.length ?? 0) > 0
    const phase = scan.status === 'failed' ? 'armed' : found ? 'found' : 'no-match'
    quickScan = { ...quickScan, phase }
  }
  const message = scan.status === 'failed' ? toast(state, `Scan failed: ${scan.error}`) : state.toast
  return { ...state, scans, quickScan, toast: message }
}

function onServer(state: AppState, event: ServerEvent): AppState {
  switch (event.type) {
    case 'hello':
    case 'subject':
    case 'quickscan':
      return state // handled as side effects (refetch) in the store
    case 'system':
      return event.status === 'error' ? { ...state, backendError: event.error ?? 'Backend error' } : state
    case 'settings': {
      if (!state.system) return state
      const { type: _type, ...changes } = event
      return { ...state, system: { ...state.system, ...changes } }
    }
    case 'source': {
      const { type: _type, ...source } = event
      const sources =
        source.status === 'stopped'
          ? state.sources.filter((s) => s.id !== source.id)
          : upsert(state.sources, source)
      return { ...state, sources }
    }
    case 'feed': {
      const { type: _type, ...line } = event
      feedCounter += 1
      return { ...state, feed: [{ ...line, id: feedCounter }, ...state.feed].slice(0, FEED_LENGTH) }
    }
    case 'scan': {
      const { type: _type, ...scan } = event
      return withScan(state, scan)
    }
    case 'alert': {
      const alerts = upsert(state.alerts, event.alert)
      // The hero moment: a new candidate pops up unless the operator is already reviewing one.
      // Alerts raised while it is open stack up inside it, so no detection is hidden.
      if (event.event !== 'raised') return { ...state, alerts }
      const id = event.alert.id
      return {
        ...state,
        alerts,
        openAlertId: state.openAlertId ?? id,
        raisedThisSession: [id, ...state.raisedThisSession.filter((a) => a !== id)],
      }
    }
  }
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'signedIn':
      return { ...state, operator: action.operator }
    case 'loaded': {
      const { snapshot } = action
      const armed = snapshot.quickScans[0]
      const quickScan: QuickScanState = armed
        ? {
            ...IDLE_QUICK_SCAN,
            phase: 'armed',
            id: armed.id,
            quality: armed.quality,
            armedAt: armed.armed_at,
          }
        : state.quickScan
      return {
        ...state,
        backend: 'ready',
        backendError: '',
        system: snapshot.system,
        subjects: snapshot.subjects,
        recordings: snapshot.recordings,
        sources: snapshot.sources,
        alerts: snapshot.alerts,
        quickScan,
      }
    }
    case 'loadFailed':
      return { ...state, backend: 'error', backendError: action.error }
    case 'connection':
      return { ...state, connected: action.connected }
    case 'server':
      return onServer(state, action.event)
    case 'tick':
      return { ...state, clock: action.clock }
    case 'system':
      return { ...state, system: action.system }
    case 'subjects':
      return { ...state, subjects: action.subjects }
    case 'recordings':
      return { ...state, recordings: action.recordings }
    case 'sources':
      return { ...state, sources: action.sources }
    case 'upsertAlert':
      return { ...state, alerts: upsert(state.alerts, action.alert) }
    case 'openAlert':
      return { ...state, openAlertId: action.alertId }
    case 'closeAlert':
      return { ...state, openAlertId: null }
    case 'toast':
      return { ...state, toast: toast(state, action.message) }
    case 'clearToast':
      return { ...state, toast: null }
    case 'quickScan':
      return { ...state, quickScan: { ...state.quickScan, ...action.changes } }
    case 'quickScanReset':
      return { ...state, quickScan: IDLE_QUICK_SCAN }
    case 'search':
      return { ...state, search: { ...state.search, ...action.changes } }
    case 'upsertScan':
      return withScan(state, action.scan)
  }
}
