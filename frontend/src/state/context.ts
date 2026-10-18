import { createContext, useContext } from 'react'

import type { AppState } from './reducer'
import type { AppActions } from './store'

export interface Store {
  state: AppState
  actions: AppActions
  /** Match threshold for the current target false-alarm rate. */
  threshold: number
}

export const StoreContext = createContext<Store | null>(null)

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside <StoreProvider>')
  return store
}
