// Domain types shared across the UI. Field names follow the backend contracts
// in documentation/WORKFLOW.md §5 where an equivalent exists.

export type ModelName = 'ArcFace' | 'SFace' | 'AdaFace'

/** Target false-alarm rate, shown in plain words. */
export type FalseAlarmRate = '1 in 1,000' | '1 in 100' | '1 in 20'

export type SubjectStatus = 'seen' | 'watching'

export interface Subject {
  id: string
  name: string
  alias: string
  tags: string[]
  lastSeen: string
  alertCount: number
  status: SubjectStatus
  addedBy: string
  addedAt: string
  note: string
  /** Placeholder silhouette tones until real photos are wired in. */
  tone: { head: string; body: string }
}

export interface Recording {
  id: string
  name: string
  duration: string
  faces: number
  cameraId: string
}

export type CameraKind = 'replay' | 'live' | 'network'

export interface FigureInFrame {
  faceId: string
  x: number
  width: number
  height: number
  lowQuality?: boolean
}

export interface Camera {
  id: string
  name: string
  kind: CameraKind
  sourceLabel: string
  resolution: string
  baseFaces: number
  figures: FigureInFrame[]
  /** Network cameras start disconnected until the operator reconnects them. */
  startsOffline?: boolean
}

export type AlertStatus = 'unverified' | 'escalated' | 'confirmed' | 'rejected'

export interface Alert {
  id: string
  subjectId: string
  cameraId: string
  cameraName: string
  faceId: string
  time: string
  similarity: number
  clarity: number
  inViewSeconds: number
  appearance: { label: string; confidence: number }[]
  status: AlertStatus
}

export type LogAction =
  | 'Sign in'
  | 'Alert'
  | 'Add subject'
  | 'Quick scan'
  | 'Search'
  | 'Confirm'
  | 'Reject'
  | 'Escalate'

export interface LogEntry {
  time: string
  operator: string
  action: LogAction
  subject: string
  outcome: string
}

export type FeedKind = 'none' | 'low' | 'candidate' | 'scan'

export interface FeedLine {
  id: number
  time: string
  camera: string
  message: string
  kind: FeedKind
}

export interface Sighting {
  rank: number
  similarity: number
  clarity: number
  time: string
  cameraName: string
  /** Position on the recording timeline, 0–100. */
  position: number
}

export type QuickScanPhase =
  | 'idle'
  | 'analyzing'
  | 'armed'
  | 'picker'
  | 'scanning'
  | 'found'
  | 'no-match'

export type SearchPhase = 'setup' | 'processing' | 'results'

export interface Settings {
  model: ModelName
  falseAlarmRate: FalseAlarmRate
  minQuality: number
}
