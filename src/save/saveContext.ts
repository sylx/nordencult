import { createContext, useContext } from 'react'
import type { SaveStorage } from './storage'

/** Where the game's saves are kept, and whether this game is autosaved (not one started with ?faction=) */
export interface SaveSession {
  storage: SaveStorage
  autosave: boolean
}

export const SaveContext = createContext<SaveSession | null>(null)

export function useSaves(): SaveSession {
  const session = useContext(SaveContext)
  if (!session) throw new Error('useSaves() must be used inside <SaveContext>')
  return session
}
