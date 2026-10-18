import { useEffect } from 'react'

import { useStore } from '../state/context'

const TOAST_MS = 3200

export function Toast() {
  const { state, actions } = useStore()
  const toast = state.toast

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(actions.clearToast, TOAST_MS)
    return () => clearTimeout(id)
  }, [toast, actions])

  if (!toast) return null
  return (
    <div
      key={toast.id}
      role="status"
      className="fixed bottom-11 left-1/2 z-80 flex -translate-x-1/2 animate-fade-in items-center gap-2.5 border border-l-2 border-graphite-600 border-l-signal bg-graphite-900 px-4 py-2.5 font-mono text-xs shadow-[0_10px_30px_rgba(0,0,0,.6)]"
    >
      {toast.message}
    </div>
  )
}
