// Pure state transitions for the whole app. No timers or I/O here; time is passed in
// on each action so the reducer stays deterministic and easy to test.

import {
  ALERTS,
  RECORDING_WITH_SUBJECT,
  SEED_LOG,
  SUBJECTS,
  WATCHING_CAMERAS,
} from '../data/mock'
import type {
  Alert,
  AlertStatus,
  FeedLine,
  LogAction,
  LogEntry,
  QuickScanPhase,
  SearchPhase,
  Settings,
  Subject,
} from '../types'

const FEED_LENGTH = 14

export interface QuickScanState {
  phase: QuickScanPhase
  photo: string | null
  armedAt: string | null
  recordings: string[]
  progress: number
}

export interface SearchState {
  phase: SearchPhase
  subjectId: string
  recordings: string[]
  progress: number
}

export interface AppState {
  operator: string | null
  settings: Settings
  subjects: Subject[]
  alerts: Alert[]
  openAlertId: string | null
  demoAlertShown: boolean
  log: LogEntry[]
  feed: FeedLine[]
  tick: number
  /** Wall-clock time of the latest tick, for the status bar. */
  clock: string
  reconnectedCameras: string[]
  quickScan: QuickScanState
  search: SearchState
  toast: { id: number; message: string } | null
}

export type Action =
  | { type: 'signIn'; operator: string; time: string }
  | { type: 'tick'; time: string }
  | { type: 'updateSettings'; settings: Partial<Settings> }
  | { type: 'openAlert'; alertId: string }
  | { type: 'closeAlert' }
  | { type: 'decideAlert'; alertId: string; status: AlertStatus; note: string; time: string }
  | { type: 'reconnectCamera'; cameraId: string }
  | { type: 'addSubject'; subject: Subject; time: string }
  | { type: 'showToast'; message: string }
  | { type: 'clearToast' }
  | { type: 'quickScanStart'; photo: string | null }
  | { type: 'quickScanArmed'; time: string }
  | { type: 'quickScanOpenPicker' }
  | { type: 'quickScanToggleRecording'; recordingId: string }
  | { type: 'quickScanRun' }
  | { type: 'quickScanProgress'; progress: number }
  | { type: 'quickScanFinish'; facesChecked: number; time: string }
  | { type: 'quickScanDiscard' }
  | { type: 'quickScanReset' }
  | { type: 'searchSelectSubject'; subjectId: string }
  | { type: 'searchToggleRecording'; recordingId: string }
  | { type: 'searchStart' }
  | { type: 'searchProgress'; progress: number }
  | { type: 'searchFinish'; time: string }
  | { type: 'searchReset' }
  | { type: 'searchShowResults'; recordings: string[] }

export function makeFeedLine(index: number, time: string): FeedLine {
  const cameras = ['CAM-01', 'LAPTOP-CAM', 'CAM-02', 'CAM-01']
  const lowQuality = index % 7 === 3
  return {
    id: index,
    time,
    camera: cameras[index % cameras.length],
    message: `face #${300 + index} · ${lowQuality ? 'low quality — skipped' : 'no match'}`,
    kind: lowQuality ? 'low' : 'none',
  }
}

export function createInitialState(now: Date): AppState {
  const at = (secondsAgo: number) =>
    new Date(now.getTime() - secondsAgo * 1000).toLocaleTimeString('en-GB', { hour12: false })

  // Seeded lines use negative ids so they never collide with ids from live ticks.
  const feed: FeedLine[] = Array.from({ length: 9 }, (_, i) => ({
    ...makeFeedLine(9 - i, at(i * 2)),
    id: -(i + 2),
  }))
  feed.push({
    id: -1,
    time: '20:41:12',
    camera: 'CAM-01',
    message: 'face #118 · CANDIDATE MATCH · SUB-0007 · ALT-0142',
    kind: 'candidate',
  })

  return {
    operator: null,
    settings: { model: 'ArcFace', falseAlarmRate: '1 in 100', minQuality: 45 },
    subjects: SUBJECTS,
    alerts: ALERTS,
    openAlertId: null,
    demoAlertShown: false,
    log: SEED_LOG,
    feed,
    tick: 0,
    clock: at(0),
    reconnectedCameras: [],
    quickScan: { phase: 'idle', photo: null, armedAt: null, recordings: ['REC-0029'], progress: 0 },
    search: { phase: 'setup', subjectId: 'SUB-0007', recordings: ['REC-0031'], progress: 0 },
    toast: null,
  }
}

function logged(
  state: AppState,
  time: string,
  action: LogAction,
  subject: string,
  outcome: string,
): LogEntry[] {
  return [{ time, operator: state.operator ?? '—', action, subject, outcome }, ...state.log]
}

function toast(state: AppState, message: string): AppState['toast'] {
  return { id: (state.toast?.id ?? 0) + 1, message }
}

function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}

const DECISION_TEXT: Record<AlertStatus, { action: LogAction; verb: string; toast: string }> = {
  confirmed: { action: 'Confirm', verb: 'confirmed', toast: '✓ {id} confirmed by {op} · logged' },
  rejected: { action: 'Reject', verb: 'rejected', toast: '✕ {id} rejected · logged' },
  escalated: { action: 'Escalate', verb: 'escalated for second review', toast: '▲ {id} escalated · still unverified' },
  unverified: { action: 'Alert', verb: 'reopened', toast: '{id} reopened' },
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'signIn': {
      const next = { ...state, operator: action.operator }
      return { ...next, log: logged(next, action.time, 'Sign in', '—', 'Operator session started') }
    }

    case 'tick': {
      const tick = state.tick + 1
      if (tick % 2 !== 0) return { ...state, tick, clock: action.time }
      const feed = [makeFeedLine(tick, action.time), ...state.feed].slice(0, FEED_LENGTH)
      return { ...state, tick, clock: action.time, feed }
    }

    case 'updateSettings':
      return { ...state, settings: { ...state.settings, ...action.settings } }

    case 'openAlert':
      return { ...state, openAlertId: action.alertId, demoAlertShown: true }

    case 'closeAlert':
      return { ...state, openAlertId: null }

    case 'decideAlert': {
      const alert = state.alerts.find((a) => a.id === action.alertId)
      if (!alert) return state
      const text = DECISION_TEXT[action.status]
      const note = action.note.trim() ? ` · note: ${action.note.trim()}` : ''
      return {
        ...state,
        alerts: state.alerts.map((a) => (a.id === alert.id ? { ...a, status: action.status } : a)),
        log: logged(state, action.time, text.action, alert.subjectId, `${alert.id} ${text.verb}${note}`),
        toast: toast(state, text.toast.replace('{id}', alert.id).replace('{op}', state.operator ?? '')),
      }
    }

    case 'reconnectCamera':
      return {
        ...state,
        reconnectedCameras: [...state.reconnectedCameras, action.cameraId],
        toast: toast(state, `↻ ${action.cameraId} reconnected`),
      }

    case 'addSubject':
      return {
        ...state,
        subjects: [action.subject, ...state.subjects],
        log: logged(state, action.time, 'Add subject', action.subject.id, 'Enrolled from 1 photo · quality 86%'),
      }

    case 'showToast':
      return { ...state, toast: toast(state, action.message) }

    case 'clearToast':
      return { ...state, toast: null }

    case 'quickScanStart':
      return { ...state, quickScan: { ...state.quickScan, phase: 'analyzing', photo: action.photo } }

    case 'quickScanArmed': {
      const cameras = WATCHING_CAMERAS.join(', ')
      return {
        ...state,
        quickScan: { ...state.quickScan, phase: 'armed', armedAt: action.time },
        feed: [
          { id: -1000 - state.tick, time: action.time, camera: 'QUICK SCAN', message: `live watch armed · ${cameras}`, kind: 'scan' as const },
          ...state.feed,
        ].slice(0, FEED_LENGTH),
        log: logged(state, action.time, 'Quick scan', '(unsaved photo)', `Live watch armed · ${cameras}`),
        toast: toast(state, `◎ LIVE WATCH ARMED · ${cameras}`),
      }
    }

    case 'quickScanOpenPicker':
      return { ...state, quickScan: { ...state.quickScan, phase: 'picker' } }

    case 'quickScanToggleRecording':
      return {
        ...state,
        quickScan: { ...state.quickScan, recordings: toggle(state.quickScan.recordings, action.recordingId) },
      }

    case 'quickScanRun':
      return { ...state, quickScan: { ...state.quickScan, phase: 'scanning', progress: 0 } }

    case 'quickScanProgress':
      return { ...state, quickScan: { ...state.quickScan, progress: action.progress } }

    case 'quickScanFinish': {
      const found = state.quickScan.recordings.includes(RECORDING_WITH_SUBJECT)
      const outcome = found
        ? '3 candidates · best 0.52'
        : `No match · ${action.facesChecked.toLocaleString('en-US')} faces · closest 0.31`
      return {
        ...state,
        quickScan: { ...state.quickScan, phase: found ? 'found' : 'no-match', progress: 100 },
        log: logged(state, action.time, 'Search', '(unsaved photo)', outcome),
      }
    }

    case 'quickScanDiscard':
      return {
        ...state,
        quickScan: { ...state.quickScan, phase: 'idle', photo: null, armedAt: null },
        toast: toast(state, 'Quick scan discarded · live watch disarmed'),
      }

    case 'quickScanReset':
      return { ...state, quickScan: { ...state.quickScan, phase: 'idle', photo: null, armedAt: null } }

    case 'searchSelectSubject':
      return { ...state, search: { ...state.search, subjectId: action.subjectId } }

    case 'searchToggleRecording':
      return { ...state, search: { ...state.search, recordings: toggle(state.search.recordings, action.recordingId) } }

    case 'searchStart':
      if (state.search.recordings.length === 0) {
        return { ...state, toast: toast(state, 'Pick at least one recording') }
      }
      return { ...state, search: { ...state.search, phase: 'processing', progress: 0 } }

    case 'searchProgress':
      return { ...state, search: { ...state.search, progress: action.progress } }

    case 'searchFinish': {
      const found = state.search.recordings.includes(RECORDING_WITH_SUBJECT)
      return {
        ...state,
        search: { ...state.search, phase: 'results', progress: 100 },
        log: logged(
          state,
          action.time,
          'Search',
          state.search.subjectId,
          found ? '3 candidates · best 0.52' : 'No match · closest 0.31',
        ),
      }
    }

    case 'searchReset':
      return { ...state, search: { ...state.search, phase: 'setup', progress: 0 } }

    case 'searchShowResults':
      return {
        ...state,
        openAlertId: null,
        search: { ...state.search, phase: 'results', recordings: action.recordings, progress: 100 },
      }
  }
}
