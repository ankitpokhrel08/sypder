// Demo data from the Claude Design prototype.
//
// This file is the single seam between the UI and fake data. Each export is
// replaced by a backend call as milestones land (subjects/recordings in M1,
// live cameras and alerts in M2/M6). Nothing outside src/data and
// src/state/simulation.ts should know the data is fake.

import type { Alert, Camera, LogEntry, Recording, Sighting, Subject } from '../types'

export const SUBJECTS: Subject[] = [
  {
    id: 'SUB-0007',
    name: 'Test Subject A',
    alias: '"Volunteer A"',
    tags: ['demo', 'volunteer'],
    lastSeen: '20:41 today',
    alertCount: 3,
    status: 'seen',
    addedBy: 'op.ankit',
    addedAt: '18 Oct 2026, 14:02',
    note: 'Consenting volunteer for evaluation.',
    tone: { head: '#6A6A78', body: '#454550' },
  },
  {
    id: 'SUB-0006',
    name: 'Test Subject B',
    alias: '"Grey Hoodie"',
    tags: ['demo'],
    lastSeen: '17 Oct, 16:20',
    alertCount: 1,
    status: 'watching',
    addedBy: 'op.riya',
    addedAt: '17 Oct 2026, 11:15',
    note: 'Volunteer. Wears hood in most test clips.',
    tone: { head: '#5E6270', body: '#3E4250' },
  },
  {
    id: 'SUB-0005',
    name: 'Test Subject C',
    alias: '—',
    tags: ['volunteer', 'glasses'],
    lastSeen: 'Never',
    alertCount: 0,
    status: 'watching',
    addedBy: 'op.ankit',
    addedAt: '17 Oct 2026, 10:02',
    note: 'Consenting volunteer. Glasses on and off.',
    tone: { head: '#707080', body: '#4A4A58' },
  },
  {
    id: 'SUB-0004',
    name: 'Panel Member D',
    alias: '"Judge D"',
    tags: ['demo', 'panel'],
    lastSeen: '19:58 today',
    alertCount: 2,
    status: 'seen',
    addedBy: 'op.riya',
    addedAt: '18 Oct 2026, 09:40',
    note: 'Panel member who agreed to a live demo.',
    tone: { head: '#666672', body: '#40404C' },
  },
  {
    id: 'SUB-0003',
    name: 'Test Subject E',
    alias: '"Blue Cap"',
    tags: ['volunteer'],
    lastSeen: '20:43 today',
    alertCount: 1,
    status: 'seen',
    addedBy: 'op.ankit',
    addedAt: '16 Oct 2026, 15:30',
    note: 'Consenting volunteer.',
    tone: { head: '#5A5A66', body: '#383844' },
  },
  {
    id: 'SUB-0002',
    name: 'Test Subject F',
    alias: '—',
    tags: ['demo', 'low-light'],
    lastSeen: 'Never',
    alertCount: 0,
    status: 'watching',
    addedBy: 'op.sita',
    addedAt: '15 Oct 2026, 13:12',
    note: 'Low-light test volunteer.',
    tone: { head: '#62626E', body: '#42424E' },
  },
  {
    id: 'SUB-0001',
    name: 'Test Subject G',
    alias: '"Volunteer G"',
    tags: ['volunteer'],
    lastSeen: '16 Oct, 12:04',
    alertCount: 1,
    status: 'watching',
    addedBy: 'op.sita',
    addedAt: '15 Oct 2026, 12:00',
    note: 'First enrolled volunteer.',
    tone: { head: '#6E6E7A', body: '#464652' },
  },
]

export const RECORDINGS: Recording[] = [
  { id: 'REC-0031', name: 'Corridor · 18 Oct', duration: '00:42:10', faces: 8912, cameraId: 'CAM-01' },
  { id: 'REC-0029', name: 'Lobby · 17 Oct', duration: '01:12:40', faces: 12380, cameraId: 'CAM-02' },
  { id: 'REC-0027', name: 'Gate · 16 Oct', duration: '00:28:05', faces: 3104, cameraId: 'PHONE-01' },
]

/** The demo subject appears only in this recording, so other picks show "no match". */
export const RECORDING_WITH_SUBJECT = 'REC-0031'
export const CLOSEST_NON_MATCH = 0.31
export const UNCLEAR_FACE_FRACTION = 0.14

export const CAMERAS: Camera[] = [
  {
    id: 'CAM-01',
    name: 'CAM-01 · Corridor',
    kind: 'replay',
    sourceLabel: 'Recorded video file',
    resolution: '1920×1080',
    baseFaces: 118,
    figures: [
      { faceId: '#118', x: 18, width: 16, height: 78 },
      { faceId: '#121', x: 52, width: 12, height: 58 },
      { faceId: '#119', x: 76, width: 8, height: 40, lowQuality: true },
    ],
  },
  {
    id: 'LAPTOP-CAM',
    name: 'LAPTOP-CAM · Desk',
    kind: 'live',
    sourceLabel: 'Laptop camera',
    resolution: '1280×720',
    baseFaces: 34,
    figures: [{ faceId: '#034', x: 38, width: 26, height: 96 }],
  },
  {
    id: 'CAM-02',
    name: 'CAM-02 · Lobby',
    kind: 'replay',
    sourceLabel: 'Recorded video file',
    resolution: '1920×1080',
    baseFaces: 207,
    figures: [
      { faceId: '#207', x: 10, width: 10, height: 52 },
      { faceId: '#204', x: 30, width: 9, height: 44, lowQuality: true },
      { faceId: '#209', x: 60, width: 12, height: 60 },
      { faceId: '#202', x: 82, width: 7, height: 34, lowQuality: true },
    ],
  },
  {
    id: 'PHONE-01',
    name: 'PHONE-01 · Gate',
    kind: 'network',
    sourceLabel: 'Network camera (Android)',
    resolution: '—',
    baseFaces: 0,
    figures: [],
    startsOffline: true,
  },
]

/** Cameras that a quick scan or newly armed subject is watched on. */
export const WATCHING_CAMERAS = ['CAM-01', 'LAPTOP-CAM']

export const ALERTS: Alert[] = [
  {
    id: 'ALT-0142',
    subjectId: 'SUB-0007',
    cameraId: 'CAM-01',
    cameraName: 'CAM-01 · Corridor',
    faceId: '#118',
    time: '20:41:12',
    similarity: 0.52,
    clarity: 0.71,
    inViewSeconds: 4.6,
    appearance: [
      { label: 'backpack', confidence: 0.77 },
      { label: 'glasses', confidence: 0.64 },
    ],
    status: 'unverified',
  },
  {
    id: 'ALT-0143',
    subjectId: 'SUB-0003',
    cameraId: 'LAPTOP-CAM',
    cameraName: 'LAPTOP-CAM · Desk',
    faceId: '#034',
    time: '20:43:02',
    similarity: 0.38,
    clarity: 0.62,
    inViewSeconds: 2.1,
    appearance: [{ label: 'cap', confidence: 0.58 }],
    status: 'unverified',
  },
]

/** The alert that pops up automatically a few seconds into the demo. */
export const DEMO_ALERT_ID = 'ALT-0142'

/** Earlier decisions on SUB-0007, shown in its profile history. */
export const PAST_ALERTS: Record<string, { id: string; time: string; camera: string; similarity: number; status: 'confirmed' | 'rejected' }[]> = {
  'SUB-0007': [
    { id: 'ALT-0128', time: '18 Oct · 18:05:40', camera: 'REC · Corridor', similarity: 0.47, status: 'confirmed' },
    { id: 'ALT-0119', time: '18 Oct · 16:12:09', camera: 'LAPTOP-CAM', similarity: 0.38, status: 'rejected' },
  ],
}

export const SIGHTINGS: Sighting[] = [
  { rank: 1, similarity: 0.52, clarity: 0.71, time: '20:41:12', cameraName: 'CAM-01 · Corridor', position: 72 },
  { rank: 2, similarity: 0.44, clarity: 0.58, time: '20:38:50', cameraName: 'CAM-01 · Corridor', position: 66 },
  { rank: 3, similarity: 0.39, clarity: 0.44, time: '20:12:03', cameraName: 'CAM-01 · Corridor', position: 31 },
]

export const SEED_LOG: LogEntry[] = [
  ['20:41:30', 'op.ankit', 'Alert', 'SUB-0007', 'ALT-0142 raised · CAM-01 · 0.52 · unverified'],
  ['19:58:22', 'op.riya', 'Confirm', 'SUB-0004', 'ALT-0139 confirmed · note: in-person check'],
  ['19:31:10', 'op.riya', 'Reject', 'SUB-0006', 'ALT-0137 rejected · different person'],
  ['18:05:40', 'op.ankit', 'Search', 'SUB-0007', 'Corridor · 18 Oct · 3 candidates'],
  ['16:12:09', 'op.ankit', 'Reject', 'SUB-0007', 'ALT-0119 rejected · near threshold 0.38'],
  ['14:02:11', 'op.ankit', 'Add subject', 'SUB-0007', 'Enrolled from 1 photo · quality 86%'],
  ['09:40:05', 'op.riya', 'Add subject', 'SUB-0004', 'Enrolled from 1 photo · quality 79%'],
  ['09:12:44', 'op.sita', 'Quick scan', '(unsaved photo)', 'Live watch armed · discarded after 20 min'],
  ['08:55:00', 'op.sita', 'Search', 'SUB-0002', 'Gate · 16 Oct · no match · closest 0.27'],
].map(([time, operator, action, subject, outcome]) => ({
  time,
  operator,
  action: action as LogEntry['action'],
  subject,
  outcome,
}))

/** Quality breakdown shown for the demo reference photo during enrolment. */
export const DEMO_PHOTO_QUALITY = [
  { label: 'SHARPNESS', value: 88 },
  { label: 'LIGHTING', value: 81 },
  { label: 'FRONTAL POSE', value: 92 },
  { label: 'FACE SIZE', value: 84 },
]
export const DEMO_PHOTO_OVERALL_QUALITY = 86
export const QUICK_SCAN_PHOTO_QUALITY = 84
