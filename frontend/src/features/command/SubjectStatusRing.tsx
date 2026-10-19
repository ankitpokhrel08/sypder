import { media } from '../../api/client'
import type { Subject } from '../../api/types'
import { Photo } from '../../components/Photo'
import { cn } from '../../lib/cn'

/** Round avatar with a solid amber ring when recently seen, dashed grey while watching. */
export function SubjectStatusRing({ subject, size = 'h-12 w-12' }: { subject: Subject; size?: string }) {
  const seen = subject.status === 'seen'
  return (
    <span
      className={cn(
        'relative rounded-full border-2 p-0.5',
        size,
        seen ? 'border-solid border-candidate shadow-[0_0_10px_rgba(245,165,36,.4)]' : 'border-dashed border-silver-muted',
      )}
    >
      <span className="relative block h-full w-full overflow-hidden rounded-full bg-graphite-800">
        <Photo src={media.subjectPhoto(subject.id)} alt={subject.name} shape="avatar" grayscale />
      </span>
    </span>
  )
}
