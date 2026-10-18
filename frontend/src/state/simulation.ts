// Fake "backend" for the demo: clock ticks, the activity feed, a candidate alert
// that pops up shortly after arriving on the Command Centre, and progress for
// quick scans and recording searches.
//
// Each effect here is replaced by real backend events (WebSocket alerts and
// progress) in milestones M2 and M6. Components never start timers themselves.

import { useEffect, useRef } from 'react'

import { DEMO_ALERT_ID, RECORDINGS } from '../data/mock'
import { useStore } from './context'

const DEMO_ALERT_DELAY_TICKS = 6
const QUICK_SCAN_ANALYZE_MS = 1600
const QUICK_SCAN_STEP = { everyMs: 100, by: 4 }
const SEARCH_STEP = { everyMs: 80, by: 2 }

export function facesInRecordings(recordingIds: string[]): number {
  return RECORDINGS.filter((r) => recordingIds.includes(r.id)).reduce((sum, r) => sum + r.faces, 0)
}

export function useSimulation(onCommandCentre: boolean) {
  const { state, actions } = useStore()
  const signedIn = state.operator !== null

  // Clock and activity feed.
  useEffect(() => {
    if (!signedIn) return
    const id = setInterval(actions.tick, 1000)
    return () => clearInterval(id)
  }, [signedIn, actions])

  // Demo alert: pops once after a few seconds on the Command Centre.
  const ticksOnCommand = useRef(0)
  useEffect(() => {
    if (!onCommandCentre || state.demoAlertShown || state.openAlertId) return
    ticksOnCommand.current += 1
    if (ticksOnCommand.current >= DEMO_ALERT_DELAY_TICKS) actions.openAlert(DEMO_ALERT_ID)
  }, [state.tick, onCommandCentre, state.demoAlertShown, state.openAlertId, actions])

  // Quick scan: face analysis, then recorded-video scan progress.
  const { phase: qsPhase, recordings: qsRecordings } = state.quickScan
  useEffect(() => {
    if (qsPhase !== 'analyzing') return
    const id = setTimeout(actions.quickScan.armed, QUICK_SCAN_ANALYZE_MS)
    return () => clearTimeout(id)
  }, [qsPhase, actions])

  useEffect(() => {
    if (qsPhase !== 'scanning') return
    let progress = 0
    const id = setInterval(() => {
      progress = Math.min(100, progress + QUICK_SCAN_STEP.by)
      if (progress < 100) actions.quickScan.progress(progress)
      else {
        clearInterval(id)
        actions.quickScan.finish(facesInRecordings(qsRecordings))
      }
    }, QUICK_SCAN_STEP.everyMs)
    return () => clearInterval(id)
  }, [qsPhase, qsRecordings, actions])

  // Recording search progress.
  const searchPhase = state.search.phase
  useEffect(() => {
    if (searchPhase !== 'processing') return
    let progress = 0
    const id = setInterval(() => {
      progress = Math.min(100, progress + SEARCH_STEP.by)
      if (progress < 100) actions.search.progress(progress)
      else {
        clearInterval(id)
        actions.search.finish()
      }
    }, SEARCH_STEP.everyMs)
    return () => clearInterval(id)
  }, [searchPhase, actions])
}
