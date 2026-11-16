import { createInitialState, readPlayerFactions, type GameState } from '../game'
import { readAuto, setAsideAuto } from './slots'
import type { SaveStorage } from './storage'

export interface Session {
  state: GameState
  /** Whether the game is autosaved: not with ?faction= (a debug start, always from turn 1) */
  autosave: boolean
  /** Something to tell the player as the game starts (an autosave that could not be read) */
  notice?: string
}

/** Whether the URL picks the player's factions (?faction=): a debug start that neither reads nor writes the autosave */
export const isDebugStart = (search: string): boolean => new URLSearchParams(search).has('faction')

/**
 * The state the game starts with: with ?faction= a new game of those factions; otherwise the autosave, or a new game
 * when there is none. An autosave that cannot be read is set aside (not lost) and a new game starts
 */
export function startSession(search: string, storage: SaveStorage): Session {
  if (isDebugStart(search)) return { state: createInitialState(readPlayerFactions(search)), autosave: false }
  const auto = readAuto(storage)
  if (auto.kind === 'ok') return { state: auto.state, autosave: true }
  if (auto.kind === 'none') return { state: createInitialState(), autosave: true }
  setAsideAuto(storage)
  return { state: createInitialState(), autosave: true, notice: `前回のオートセーブを読み込めなかったので、最初から始めます。${auto.problem}` }
}
