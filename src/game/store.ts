import type { GameState } from './types'

/** Holds the game state above the scenes, so that it survives switching scenes */
export interface GameStore {
  getState: () => GameState
  subscribe: (listener: () => void) => () => void
  /** Replaces the state with what an action (e.g. addOrder) makes of it; actions throw GameRuleError when not allowed */
  update: (action: (state: GameState) => GameState) => void
  /**
   * Puts another game in place of this one (a save loaded, a new game): the state is replaced and the epoch goes up,
   * by which the scenes know to start over (what they hold of the game before no longer goes with it)
   */
  load: (state: GameState) => void
  /** How many games were loaded into the store */
  getEpoch: () => number
}

export function createGameStore(initial: GameState): GameStore {
  let state = initial
  let epoch = 0
  const listeners = new Set<() => void>()
  const notify = () => { for (const listener of listeners) listener() }
  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    update: (action) => {
      const next = action(state)
      if (next === state) return
      state = next
      notify()
    },
    load: (next) => {
      state = next
      epoch += 1
      notify()
    },
    getEpoch: () => epoch,
  }
}
