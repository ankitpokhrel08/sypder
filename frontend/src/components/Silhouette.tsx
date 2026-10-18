// Neutral placeholder figures used instead of real faces in the demo.

import type { CSSProperties } from 'react'

import { cn } from '../lib/cn'

type Shape = 'avatar' | 'card' | 'portrait' | 'thumb'

// Head and body boxes as percentages of the container, per layout.
const SHAPES: Record<Shape, { head: CSSProperties; body: CSSProperties }> = {
  avatar: {
    head: { left: '31%', top: '20%', width: '38%', height: '38%' },
    body: { left: '14%', top: '62%', width: '72%', height: '50%' },
  },
  card: {
    head: { left: '36%', top: '18%', width: '28%', aspectRatio: '1' },
    body: { left: '20%', top: '58%', width: '60%', height: '50%' },
  },
  portrait: {
    head: { left: '32%', top: '14%', width: '36%', aspectRatio: '1' },
    body: { left: '14%', top: '54%', width: '72%', height: '55%' },
  },
  thumb: {
    head: { left: '36%', top: '16%', width: '28%', height: '38%' },
    body: { left: '20%', top: '58%', width: '60%', height: '50%' },
  },
}

export function Silhouette({
  shape,
  head = '#6A6A78',
  body = '#454550',
  headOpacity = 1,
  headClassName,
}: {
  shape: Shape
  head?: string
  body?: string
  headOpacity?: number
  headClassName?: string
}) {
  const { head: headBox, body: bodyBox } = SHAPES[shape]
  return (
    <>
      <span
        className={cn('absolute rounded-full', headClassName)}
        style={{ ...headBox, background: head, opacity: headOpacity }}
      />
      <span className="absolute rounded-t-[50%]" style={{ ...bodyBox, background: body }} />
    </>
  )
}
