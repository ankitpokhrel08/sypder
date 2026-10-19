import { useRef, useState, type DragEvent, type ReactNode } from 'react'

import { cn } from '../lib/cn'

/** Click-or-drop target for one file (photos by default). */
export function PhotoDropZone({
  title,
  hint,
  onPhoto,
  accept = 'image/*',
  icon,
  className,
}: {
  title: string
  hint: string
  onPhoto: (file: File) => void
  accept?: string
  icon?: ReactNode
  className?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const take = (file: File | undefined) => {
    if (file) onPhoto(file)
    if (inputRef.current) inputRef.current.value = ''
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    take(e.dataTransfer.files[0])
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => take(e.target.files?.[0])}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2.5 border border-dashed px-4 text-center hover:border-signal hover:bg-signal/6',
          dragging ? 'border-signal bg-signal/10' : 'border-silver-muted bg-void/40',
          className,
        )}
      >
        {icon ?? (
          <span className="relative h-[46px] w-[46px] rounded-full border border-signal shadow-[0_0_14px_rgba(250,10,26,.4)]">
            <span className="absolute -top-2 -bottom-2 left-1/2 w-px bg-signal" />
            <span className="absolute top-1/2 -right-2 -left-2 h-px bg-signal" />
            <span className="absolute inset-4 rounded-full bg-signal" />
          </span>
        )}
        <span className="font-display text-[13px] tracking-[.14em] text-glow">{title}</span>
        <span className="text-xs text-silver-muted">{hint}</span>
      </button>
    </>
  )
}
