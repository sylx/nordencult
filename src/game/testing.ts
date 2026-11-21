import { endFactionTurn } from './actions'
import { addPrisonerOrder, carryOutPrisonerOrder } from './prisoners'
import { createInitialState } from './setup'
import type { CharacterId, FactionId, GameState } from './types'

/** For tests: turn 1 with the player playing `factions`, in the strategy phase of the first of them */
export function playing(...factions: FactionId[]): GameState {
  let state = createInitialState(factions)
  while (state.activeFaction !== factions[0]) state = endFactionTurn(state)
  return state
}

/** For tests: every city with `supplies` stored, for invasions (armySupplies) their supplies would not allow otherwise */
export const stocked = (state: GameState, supplies = 100_000): GameState => ({
  ...state, cities: Object.fromEntries(Object.entries(state.cities).map(([id, city]) => [id, { ...city, storedSupplies: supplies }])),
})

/** A state with no summoned unit, for what looks a character up in the summons only */
export const NO_SUMMONS: Pick<GameState, 'summons'> = { summons: {} }

/**
 * For tests: the active faction orders the execution of a prisoner it holds (addPrisonerOrder) and it is carried out
 * at once (carryOutPrisonerOrder), as it is when the progress phase starts
 */
export function executing(state: GameState, prisoner: CharacterId, random: () => number = Math.random): GameState {
  const ordered = addPrisonerOrder(state, { kind: 'execute', factionId: state.activeFaction ?? '', prisoner })
  return carryOutPrisonerOrder(ordered, ordered.prisonerOrders.at(-1)!.id, random).state
}
