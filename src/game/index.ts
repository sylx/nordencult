// The game state and the rules that change it, independent of React and the map
export * from './types'
export * from './actions'
export * from './queries'
export { MAX_MORALE, MAX_SOLDIERS, MAX_UNITS, armySupplies, defaultUnitType, hasOwnSoldiers, INDIRECT_ABILITY_RATE, isMercenary, mixMorale, ownMorale, ownSoldiers, refundedSupplies, unitAbilities, unitSupplies, unitTypesOf } from './army'
export * from './economy'
export * from './research'
export * from './relics'
export * from './mercenaries'
export * from './summons'
export * from './growth'
export { INITIAL_MORALE } from './economy/balance'
export { defenderArmy } from './defense'
export { battlesOf, cityEvents, cityRecords, prisonerRecords, type KnightBattle } from './chronicle'
export {
  addPrisonerOrder, cancelPrisonerOrder, debugExecute, debugImprison, debugSetPrisonerMonths, ESCAPE_RATE, ESCAPE_RATE_MOVING, escapeChance,
  executionDeserters, executionGrudges, holderOf, persuadeChance, persuadeFactors, persuaderProblem, persuaders, prisonerActionProblem,
  carryOutPrisonerOrder, prisonerMonths, prisonerOrderStands, prisonerProblem, runEscapes, runPrisonerOrders, runQueuedPrisonerOrders, type PrisonerAction,
  type PrisonerOrderOutcome,
  PERSUADE_BELIEF, PERSUADE_BELIEF_NONE, PERSUADE_BEST_FRIEND, PERSUADE_CHARM_RATE, PERSUADE_FALLEN, PERSUADE_FAMILY, PERSUADE_MAX, PERSUADE_MONTHLY,
  PERSUADE_MONTHS_MAX, PERSUADE_RIVAL, PERSUADE_TRAITS,
} from './prisoners'
export { appointSuccessor, chooseSuccessor, settleSuccessions, succeed, successorCandidates, successorProblem } from './succession'
export { collapseFaction } from './fall'
export { isClose, isFamily, RELATION_LABELS, relationTo } from './relations'
export { rejoinCity, runRoaming, wanderer } from './roaming'
export { DEFAULT_PLAYER_FACTION, createInitialState, initialRulers, readPlayerFactions } from './setup'
export { clearFlag, flagOf, isFlagKey, setFlag, type FlagValue } from './flags'
export { buySupplies, buySuppliesProblem } from './trade'
export { createGameStore, type GameStore } from './store'
export { GameContext, useGame } from './gameContext'
export { neighbours } from './world'
export {
  addMoveOrder, addTransportOrder, cancelMoveOrder, cancelTransportOrder, MOVE_HOPS_PER_MONTH, moveFromProblem, moveMonths, moveOrderProblem, moveRoute,
  moveTargets, movementLegs, runMovements, SOLO_HOPS_PER_MONTH, SOLO_MAX_MONTHS, transportFromProblem, transportKnightProblem, transportKnights,
  transportOrderProblem,
} from './movement'
