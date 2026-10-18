// Placeholder screen until the Claude Design UI is implemented.
// It proves the toolchain works: tokens, fonts, motion, and the API proxy.

import { motion } from 'motion/react'
import { useEffect, useState } from 'react'

import { api, type Health } from './lib/api'

type Connection = { state: 'checking' } | { state: 'online'; health: Health } | { state: 'offline' }

export default function App() {
  const [connection, setConnection] = useState<Connection>({ state: 'checking' })

  useEffect(() => {
    api
      .health()
      .then((health) => setConnection({ state: 'online', health }))
      .catch(() => setConnection({ state: 'offline' }))
  }, [])

  return (
    <main className="flex h-full flex-col items-center justify-center gap-8">
      <motion.img
        src="/spyder-logo.png"
        alt="SPYDER logo"
        className="w-72"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.8, ease: 'easeOut' }}
      />
      <StatusLine connection={connection} />
    </main>
  )
}

function StatusLine({ connection }: { connection: Connection }) {
  const base = 'font-mono text-sm tracking-wide'

  if (connection.state === 'checking') {
    return <p className={`${base} text-silver-muted`}>// CONNECTING TO BACKEND…</p>
  }
  if (connection.state === 'offline') {
    return (
      <p className={`${base} text-signal`}>
        ✕ BACKEND OFFLINE — run <code>uv run spyderweb serve</code>
      </p>
    )
  }

  const { version, model, device } = connection.health
  return (
    <p className={`${base} text-silver`}>
      <span className="text-confirmed">●</span> BACKEND ONLINE · v{version} · {model} · {device}
    </p>
  )
}
