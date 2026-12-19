// Typed client for the SPYDER backend. Every request carries the signed-in operator,
// which the backend writes to the activity log.

import type {
  Alert,
  AlertStatus,
  AuditEntry,
  Calibration,
  CameraDevice,
  ModelName,
  PhotoAnalysis,
  QuickScan,
  Recording,
  Scan,
  Source,
  SourceKind,
  Subject,
  SubjectDetail,
  SystemInfo,
} from './types'

const OPERATOR_KEY = 'spyder.operator'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const session = {
  get operator(): string | null {
    return sessionStorage.getItem(OPERATOR_KEY)
  },
  set operator(value: string | null) {
    if (value) sessionStorage.setItem(OPERATOR_KEY, value)
    else sessionStorage.removeItem(OPERATOR_KEY)
  },
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'X-Operator': session.operator ?? 'op.unknown' }
  let payload: BodyInit | undefined
  if (body instanceof FormData) payload = body
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  const response = await fetch(`/api${path}`, { method, headers, body: payload })
  if (!response.ok) {
    let message = `${method} ${path} failed (${response.status})`
    try {
      const detail = (await response.json()).detail
      message = typeof detail === 'string' ? detail : (detail?.[0]?.msg ?? message)
    } catch {
      // keep the generic message
    }
    throw new ApiError(response.status, message)
  }
  return response.status === 204 ? (undefined as T) : (response.json() as Promise<T>)
}

function form(fields: Record<string, string | Blob>): FormData {
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) data.append(key, value)
  return data
}

export interface ProfileFields {
  name: string
  alias: string
  notes: string
  tags: string
}

export const api = {
  signIn: (operator: string) => request<{ operator: string }>('POST', '/signin', { operator }),
  system: () => request<SystemInfo>('GET', '/system'),
  updateSettings: (changes: { model?: ModelName; target_fpir?: number; quality_gate?: number }) =>
    request<SystemInfo>('PUT', '/settings', changes),
  calibration: () => request<Calibration>('GET', '/calibration'),

  subjects: () => request<Subject[]>('GET', '/subjects'),
  subject: (id: string) => request<SubjectDetail>('GET', `/subjects/${id}`),
  enrol: (photo: File, fields: ProfileFields) =>
    request<Subject>('POST', '/subjects', form({ photo, ...fields })),
  deleteSubject: (id: string) => request<void>('DELETE', `/subjects/${id}`),
  analyzePhoto: (photo: File) => request<PhotoAnalysis>('POST', '/faces/analyze', form({ photo })),

  recordings: () => request<Recording[]>('GET', '/recordings'),
  uploadRecording: (video: File, name: string, camera: string) =>
    request<Recording>('POST', '/recordings', form({ video, name, camera })),
  deleteRecording: (id: string) => request<void>('DELETE', `/recordings/${id}`),
  startScan: (templateId: string, recordingIds: string[]) =>
    request<Scan>('POST', '/scans', { template_id: templateId, recording_ids: recordingIds }),
  scan: (id: string) => request<Scan>('GET', `/scans/${id}`),

  cameras: () => request<CameraDevice[]>('GET', '/cameras'),
  sources: () => request<Source[]>('GET', '/sources'),
  addSource: (kind: SourceKind, target: string, name = '') =>
    request<Source>('POST', '/sources', { kind, target, name }),
  stopSource: (id: string) => request<Source>('POST', `/sources/${id}/stop`),
  removeSource: (id: string) => request<void>('DELETE', `/sources/${id}`),
  reconnectSource: (id: string) => request<Source>('POST', `/sources/${id}/reconnect`),
  orientSource: (id: string, mirror: boolean, rotate180: boolean) =>
    request<Source>('POST', `/sources/${id}/orientation`, { mirror, rotate180 }),

  quickScans: () => request<QuickScan[]>('GET', '/quickscans'),
  quickScan: (photo: File) => request<QuickScan>('POST', '/quickscans', form({ photo })),
  discardQuickScan: (id: string) => request<void>('DELETE', `/quickscans/${id}`),
  saveQuickScan: (id: string, fields: ProfileFields) =>
    request<Subject>('POST', `/quickscans/${id}/save`, form({ ...fields })),

  alerts: () => request<Alert[]>('GET', '/alerts'),
  decideAlert: (id: string, status: Exclude<AlertStatus, 'unverified'>, note: string) =>
    request<Alert>('POST', `/alerts/${id}/decision`, { status, note }),
  audit: () => request<AuditEntry[]>('GET', '/audit'),
}

/** URLs for images and streams (used directly in <img src>). */
export const media = {
  // Versioned by enrolment time: subject IDs are reused after a delete, and a plain URL
  // would keep showing the previous person's cached photo.
  subjectPhoto: (subject: { id: string; added_at: string }) =>
    `/api/subjects/${subject.id}/photo?v=${encodeURIComponent(subject.added_at)}`,
  quickScanPhoto: (id: string) => `/api/quickscans/${id}/photo`,
  alertFace: (id: string, version = '') => `/api/alerts/${id}/face.jpg?v=${version}`,
  alertFrame: (id: string, version = '') => `/api/alerts/${id}/frame.jpg?v=${version}`,
  stream: (sourceId: string) => `/api/sources/${sourceId}/stream`,
  candidateFace: (scanId: string, rank: number) => `/api/scans/${scanId}/candidates/${rank}/face.jpg`,
}
