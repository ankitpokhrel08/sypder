// Derived values computed from state. Keep components free of this logic.

import { CAMERAS } from '../data/mock'
import type { Alert, Camera } from '../types'
import type { AppState } from './reducer'

export function isCameraOnline(camera: Camera, state: AppState): boolean {
  return !camera.startsOffline || state.reconnectedCameras.includes(camera.id)
}

export function onlineCameraCount(state: AppState): number {
  return CAMERAS.filter((c) => isCameraOnline(c, state)).length
}

export function isPending(alert: Alert): boolean {
  return alert.status === 'unverified' || alert.status === 'escalated'
}

export function pendingAlerts(state: AppState): Alert[] {
  return state.alerts.filter(isPending)
}

export function openAlert(state: AppState): Alert | undefined {
  return state.alerts.find((a) => a.id === state.openAlertId)
}

export function subjectById(state: AppState, id: string) {
  return state.subjects.find((s) => s.id === id)
}

export function isQuickScanWatching(state: AppState): boolean {
  return state.quickScan.phase !== 'idle' && state.quickScan.phase !== 'analyzing'
}

export function nextSubjectId(state: AppState): string {
  const highest = Math.max(0, ...state.subjects.map((s) => Number(s.id.replace('SUB-', ''))))
  return `SUB-${String(highest + 1).padStart(4, '0')}`
}

/** Placeholder load and face counters for the status bar until the API reports them. */
export function systemLoad(state: AppState): { faces: number; loadPercent: number } {
  return { faces: 18402 + state.tick * 5, loadPercent: 34 + ((state.tick * 7) % 9) }
}
