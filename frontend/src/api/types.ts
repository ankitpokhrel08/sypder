// Shapes returned by the SPYDER FastAPI backend (src/spyderweb/api/routes).

export type ModelName = 'arcface_r50' | 'sface' | 'adaface_ir101'

export interface SystemInfo {
  model: ModelName
  target_fpir: number
  quality_gate: number
  threshold: number
  threshold_source: 'calibrated' | 'provisional'
  device: string
  version: string
  models_installed: Record<ModelName, boolean>
  subjects: number
  armed: number
  sources_online: number
  sources_total: number
}

export interface Subject {
  id: string
  name: string
  alias: string
  notes: string
  tags: string[]
  added_by: string
  added_at: string
  quality: number
  photos: number
  alert_count: number
  last_seen: string | null
  status: 'seen' | 'watching'
  armed: boolean
}

export interface SubjectDetail extends Subject {
  history: Alert[]
}

export type AlertStatus = 'unverified' | 'escalated' | 'confirmed' | 'rejected'

export interface Alert {
  id: string
  subject_id: string
  subject_name: string
  source_id: string
  camera_name: string
  raised_at: string
  updated_at: string
  similarity: number
  quality: number
  frames_seen: number
  in_view_s: number
  status: AlertStatus
  attributes: { label: string; confidence: number }[]
}

export interface Recording {
  id: string
  name: string
  camera: string
  duration_s: number
  added_at: string
  available: boolean
}

export type SourceKind = 'replay' | 'live' | 'network'

export interface CameraDevice {
  index: number
  name: string
  virtual: boolean
  built_in: boolean
}

export interface Source {
  id: string
  name: string
  kind: SourceKind
  status: 'connecting' | 'online' | 'offline' | 'ended' | 'stopped'
  error: string
  resolution: string
  fps: number
  faces_seen: number
  started_at: string
  /** Flip left-right / rotate 180° (applied on the server before detection). */
  mirror: boolean
  rotate180: boolean
}

export interface QuickScan {
  id: string
  quality: number
  armed_at: string
  operator: string
}

export interface Candidate {
  rank: number
  score: number
  quality: number
  video: string
  time_s: number
  position: number
  track_id: number
}

export interface Scan {
  id: string
  template_id: string
  label: string
  recording_ids: string[]
  status: 'queued' | 'indexing' | 'searching' | 'done' | 'failed'
  progress: number
  current: string
  faces_checked: number
  faces_unclear: number
  error: string
  result: {
    threshold: number
    target_fpir: number
    faces_searched: number
    best_score: number | null
    candidates: Candidate[]
  } | null
}

export interface PhotoAnalysis {
  width: number
  height: number
  faces: {
    bbox: [number, number, number, number] // normalised 0–1
    landmarks: [number, number][]
    quality: number
    breakdown: { detection: number; face_size: number; sharpness: number }
  }[]
}

export interface Calibration {
  model: ModelName
  quality_gate: number
  current: { threshold: number; source: 'calibrated' | 'provisional' }
  provisional_threshold: number | null
  calibrations: {
    target_fpir: number
    threshold: number
    non_mated_searches: number
    reliable: boolean
    calibrated_at: string
  }[]
  non_mated_scores: number[]
}

export interface AuditEntry {
  time: string
  operator: string
  action: string
  subject: string
  outcome: string
}

export interface FeedLine {
  time: string
  camera: string
  message: string
  kind: 'none' | 'low' | 'candidate' | 'scan'
}

/** Messages pushed over the /api/ws WebSocket. */
export type ServerEvent =
  | { type: 'hello' }
  | { type: 'system'; status: 'ready' | 'error'; error?: string }
  | ({ type: 'settings' } & Partial<SystemInfo>)
  | { type: 'subject'; action: 'added' | 'deleted'; id: string }
  | { type: 'quickscan'; action: 'armed' | 'discarded'; id: string }
  | ({ type: 'source' } & Source)
  | ({ type: 'scan' } & Scan)
  | ({ type: 'feed' } & FeedLine)
  | { type: 'alert'; event: 'raised' | 'updated' | 'decided'; alert: Alert }
