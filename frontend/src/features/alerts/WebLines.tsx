import { motion } from 'motion/react'
import { useLayoutEffect, useState, type RefObject } from 'react'

/** Curved amber "web" lines drawn from the alert panel to the camera tile that caught the face. */
export function WebLines({ cameraId, modalRef }: { cameraId: string; modalRef: RefObject<HTMLElement | null> }) {
  const [paths, setPaths] = useState<string[]>([])

  useLayoutEffect(() => {
    const measure = () => {
      const tile = document.querySelector(`[data-cam="${cameraId}"]`)
      const modal = modalRef.current
      if (!tile || !modal) {
        setPaths([])
        return
      }
      const a = tile.getBoundingClientRect()
      const b = modal.getBoundingClientRect()
      const startX = b.left
      const endX = Math.min(a.right, startX - 24)
      const starts = [b.top + 60, b.top + b.height * 0.3, b.top + b.height * 0.5]
      const ends = [a.top + a.height * 0.25, a.top + a.height * 0.5, a.top + a.height * 0.75]
      setPaths(
        starts.map((sy, i) => {
          const ey = ends[i]
          const mx = (startX + endX) / 2
          return `M${startX} ${sy} C${mx} ${sy}, ${mx} ${ey}, ${endX} ${ey}`
        }),
      )
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [cameraId, modalRef])

  return (
    <svg className="pointer-events-none fixed inset-0 z-[61] h-screen w-screen" fill="none" aria-hidden>
      {paths.map((d) => (
        <motion.path
          key={d}
          d={d}
          stroke="#F5A524"
          strokeWidth={1}
          className="drop-shadow-[0_0_4px_rgba(245,165,36,.8)]"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.9, ease: 'easeOut' }}
        />
      ))}
    </svg>
  )
}
