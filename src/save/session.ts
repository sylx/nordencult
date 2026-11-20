import { createInitialState, readPlayerFactions, type GameState } from '../game'
import { readAuto, setAsideAuto } from './slots'
import type { SaveStorage } from './storage'

export interface Session {
  state: GameState
  /** Whether the game is autosaved: not with ?faction= nor ?autosave=off (a debug start, always from turn 1) */
  autosave: boolean
  /** Something to tell the player as the game starts (an autosave that could not be read) */
  notice?: string
}

/** ?autosave=off: a new game that neither reads nor writes the autosave (the autosave is left as it is) */
export const AUTOSAVE_OFF = 'off'

/** The URL that starts the game over without the autosave (?autosave=off), keeping what else `search` says (?faction=) */
export function autosaveOffSearch(search: string): string {
  const params = new URLSearchParams(search)
  params.set('autosave', AUTOSAVE_OFF)
  return `?${params}`
}

/**
 * Whether the URL makes a debug start that neither reads nor writes the autosave, always a new game from turn 1: one
 * picking the player's factions (?faction=), or one turning the autosave off (?autosave=off; the default faction
 * unless ?faction= says otherwise). The saves in the slots can still be written and loaded
 */
export function isDebugStart(search: string): boolean {
  const params = new URLSearchParams(search)
  return params.has('faction') || params.get('autosave') === AUTOSAVE_OFF
}

/**
 * The state the game starts with: with ?faction= or ?autosave=off (isDebugStart) a new game (of those factions);
 * otherwise the autosave, or a new game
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
