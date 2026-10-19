import { useState } from 'react'

import { cn } from '../lib/cn'
import { Silhouette } from './Silhouette'

type Shape = 'avatar' | 'card' | 'portrait' | 'thumb'

/** A real photo (subject, evidence, candidate) with a neutral silhouette if it cannot load. */
export function Photo({
  src,
  alt,
  shape,
  className,
  grayscale,
}: {
  src: string | null | undefined
  alt: string
  shape: Shape
  className?: string
  grayscale?: boolean
}) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return <Silhouette shape={shape} />
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(src)}
      className={cn('absolute inset-0 h-full w-full object-cover', grayscale && 'grayscale', className)}
    />
  )
}
