import { CHARACTER_MAP } from '../data/character'
import { hasOwnSoldiers } from './army'
import { withGovernor } from './economy/domestic'
import { GameRuleError } from './errors'
import { collapseFaction } from './fall'
import { isPlayerFaction, movementOf } from './queries'
import { isFamily, relationTo } from './relations'
import type { CharacterId, FactionId, GameState, KnightGrew, RulerSucceeded } from './types'
import { abilityOf, hasSkill } from './growth/abilities'

/**
 * 後継者: a faction whose head (君主) is executed is followed by another of its knights (succeed). A faction the player
 * plays chooses them (pendingSuccession, then appointSuccessor), any other at once (chooseSuccessor). With nobody to
 * follow them it falls (collapseFaction)
 */

/** Who may succeed the head of a faction: the knights serving it (those away on a movement too), in id order; not its mercenaries, summoned units nor those held prisoner */
export function successorCandidates(state: GameState, factionId: FactionId): CharacterId[] {
  return Object.keys(state.characters).sort().filter((id) => {
    const c = state.characters[id]
    return c.factionId === factionId && !c.prisoner && !c.roaming && !hasOwnSoldiers(id)
  })
}

/**
 * The successor a faction not the player's chooses for its head `previous`: one of their family (血縁・配偶者) among the
 * candidates when there is any, or else any candidate; the higher their 政治, the likelier (in proportion to it).
 * undefined with no candidate
 */
export function chooseSuccessor(state: GameState, factionId: FactionId, previous: CharacterId, random: () => number = Math.random): CharacterId | undefined {
  const candidates = successorCandidates(state, factionId)
  const family = candidates.filter((id) => isFamily(relationTo(previous, id)))
  const pool = family.length > 0 ? family : candidates
  const weight = (id: CharacterId) => Math.max(1, abilityOf(state, id, 'politics'))
  let roll = random() * pool.reduce((sum, id) => sum + weight(id), 0)
  for (const id of pool) {
    roll -= weight(id)
    if (roll < 0) return id
  }
  return pool[pool.length - 1]
}

/**
 * A knight becomes the head (君主) of the faction: the lord of the city they serve in (the lord there gives way, as
 * 君主 stays the lord of their city), unless they are away on a move (they become the lord where they arrive, as a
 * head moving does). The faction has no successor to choose any more
 */
export function succeed(state: GameState, factionId: FactionId, characterId: CharacterId): GameState {
  const { cityId } = state.characters[characterId]
  const movement = movementOf(state, characterId)
  const city = cityId ? state.cities[cityId] : undefined
  const governs = city && (!movement || movement.kind === 'transport' || movement.kind === 'return')
  return {
    ...state,
    rulers: { ...state.rulers, [factionId]: characterId },
    pendingSuccession: state.pendingSuccession.filter((id) => id !== factionId),
    ...(governs && { cities: { ...state.cities, [cityId!]: { ...city, assignments: withGovernor(city.assignments, characterId) } } }),
  }
}

/**
 * The head (`ruler`) of a faction is gone (executed by `by`): a faction the player plays is to choose the successor
 * (pendingSuccession: it plays on once it has: appointSuccessor), any other chooses them at once (chooseSuccessor,
 * told: RulerSucceeded). With no candidate the faction falls (collapseFaction)
 */
export function loseRuler(state: GameState, factionId: FactionId, ruler: CharacterId, by: FactionId | null, random: () => number): GameState {
  const rulers = Object.fromEntries(Object.entries(state.rulers).filter(([id]) => id !== factionId))
  const headless = { ...state, rulers }
  if (successorCandidates(headless, factionId).length === 0) return collapseFaction(headless, factionId, ruler, by)
  if (isPlayerFaction(state, factionId)) {
    return state.pendingSuccession.includes(factionId) ? headless : { ...headless, pendingSuccession: [...headless.pendingSuccession, factionId] }
  }
  const successor = chooseSuccessor(headless, factionId, ruler, random)!
  const event: RulerSucceeded = { id: `event-${state.serial}`, kind: 'rulerSucceeded', turn: state.turn, factionId, characterId: successor, previous: ruler }
  return { ...succeed(headless, factionId, successor), events: [...state.events, event], serial: state.serial + 1 }
}

/** Why the faction the player plays cannot make the knight its head now (appointSuccessor), or null */
export function successorProblem(state: GameState, factionId: FactionId, characterId: CharacterId): string | null {
  if (!state.pendingSuccession.includes(factionId)) return '後継者を選ぶ勢力ではありません'
  if (state.phase !== 'strategy' || state.activeFaction !== factionId) return '手番ではありません'
  if (!successorCandidates(state, factionId).includes(characterId)) return `${CHARACTER_MAP[characterId]?.name ?? characterId}は後継者になれません`
  return null
}

/** The faction the player plays, on its turn, makes the knight its head (succeed) */
export function appointSuccessor(state: GameState, factionId: FactionId, characterId: CharacterId): GameState {
  const problem = successorProblem(state, factionId, characterId)
  if (problem) throw new GameRuleError(problem)
  const next = succeed(state, factionId, characterId)
  // 鼓舞 that comes with being 君主 (政治 INSPIRE_RULER_POLITICS or more) is told as their growth is
  if (hasSkill(state, characterId, 'inspire') || !hasSkill(next, characterId, 'inspire')) return next
  const event: KnightGrew = { id: `event-${next.serial}`, kind: 'knightGrew', turn: next.turn, factionId, knights: [{ characterId, gains: {}, newSkills: ['inspire'] }] }
  return { ...next, events: [...next.events, event], serial: next.serial + 1 }
}

/**
 * As a turn starts: a faction the player plays still to choose a successor who has lost every candidate since (in
 * the progress phase) falls (collapseFaction; the head executed and who executed them are not known any more)
 */
export function settleSuccessions(state: GameState): GameState {
  return state.pendingSuccession
    .filter((id) => successorCandidates(state, id).length === 0)
    .reduce((next, id) => collapseFaction(next, id, null, null), state)
}
