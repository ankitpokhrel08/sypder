import type { AlertStatus, Subject } from '../../api/types'

type SubjectStatus = Subject['status']

export function statusStyle(status: SubjectStatus) {
  return status === 'seen'
    ? { long: '● RECENTLY SEEN', text: 'text-candidate', border: 'border-candidate' }
    : { long: '◌ WATCHING', text: 'text-silver-muted', border: 'border-silver-muted' }
}

export function alertStatusChip(status: AlertStatus) {
  if (status === 'confirmed') return { label: '✓ CONFIRMED', text: 'text-confirmed', border: 'border-confirmed' }
  if (status === 'rejected') return { label: '✕ REJECTED', text: 'text-silver-muted', border: 'border-silver-muted' }
  return { label: '◇ UNVERIFIED', text: 'text-candidate', border: 'border-candidate' }
}
