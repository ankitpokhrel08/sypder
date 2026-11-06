// Derived values computed from state. Keep components free of this logic.

import type { Alert } from '../api/types'
import type { AppState } from './reducer'

export function isPending(alert: Alert): boolean {
  return alert.status === 'unverified' || alert.status === 'escalated'
}

export function pendingAlerts(state: AppState): Alert[] {
  return state.alerts.filter(isPending)
}

export function openAlert(state: AppState): Alert | undefined {
  return state.alerts.find((a) => a.id === state.openAlertId)
}

/** New, still-unverified alerts from this session other than the one in the popup. */
export function alsoDetected(state: AppState): Alert[] {
  return state.raisedThisSession
    .map((id) => state.alerts.find((a) => a.id === id))
    .filter((a): a is Alert => a !== undefined && a.status === 'unverified' && a.id !== state.openAlertId)
}

export function subjectById(state: AppState, id: string) {
  return state.subjects.find((s) => s.id === id)
}

export function onlineSources(state: AppState) {
  return state.sources.filter((s) => s.status === 'online')
}

export function isQuickScanWatching(state: AppState): boolean {
  return state.quickScan.phase !== 'idle' && state.quickScan.phase !== 'analyzing'
}

export function facesSeen(state: AppState): number {
  return state.sources.reduce((sum, s) => sum + s.faces_seen, 0)
}
