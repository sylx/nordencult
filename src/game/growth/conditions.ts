import { INJURY_MONTHS, SICKNESS_MONTHS } from '../economy/balance'
import type { CharacterConditions, CharacterId, CharacterState, GameState } from '../types'

/**
 * 負傷・病気: each lowers the abilities (abilitiesOf) until the economy run of the turn it heals (CharacterConditions.until).
 * A knight injured or sick still serves, leads and is assigned, at the abilities lowered
 */

export type ConditionKind = keyof CharacterConditions

export const CONDITION_LABELS: Readonly<Record<ConditionKind, string>> = { injured: '負傷', sick: '病気' }

const MONTHS: Readonly<Record<ConditionKind, number>> = { injured: INJURY_MONTHS, sick: SICKNESS_MONTHS }

/** The state with the character's conditions changed (none left: the field gone) */
function withConditions(state: GameState, id: CharacterId, conditions: CharacterConditions): GameState {
  const next: CharacterState = { ...state.characters[id], conditions }
  if (Object.keys(conditions).length === 0) delete next.conditions
  return { ...state, characters: { ...state.characters, [id]: next } }
}

/**
 * The character injured or sick for `months` from this turn (the default: INJURY_MONTHS, SICKNESS_MONTHS): it heals as
 * the economy run of turn + months comes. Already so, the months start again from now. Nothing for one not in the state
 */
export function afflict(state: GameState, id: CharacterId, kind: ConditionKind, months: number = MONTHS[kind]): GameState {
  const character = state.characters[id]
  if (!character) return state
  return withConditions(state, id, { ...character.conditions, [kind]: { until: state.turn + Math.max(1, Math.floor(months)) } })
}

/** The character healed of a condition, or of every one (`kind` omitted) */
export function heal(state: GameState, id: CharacterId, kind?: ConditionKind): GameState {
  const character = state.characters[id]
  if (!character?.conditions) return state
  if (!kind) return withConditions(state, id, {})
  const rest = { ...character.conditions }
  delete rest[kind]
  return withConditions(state, id, rest)
}

/** Months until a condition heals, counting this one (1: it heals as the next turn starts); 0 when they do not have it */
export function conditionMonths(state: GameState, id: CharacterId, kind: ConditionKind): number {
  const until = state.characters[id]?.conditions?.[kind]?.until
  return until === undefined ? 0 : Math.max(0, until - state.turn)
}

/** What heals as the economy run of `turn` comes: each character's conditions due by then, in id order */
export function dueToHeal(state: GameState, turn: number): { characterId: CharacterId; kinds: ConditionKind[] }[] {
  return Object.keys(state.characters).sort().flatMap((characterId) => {
    const conditions = state.characters[characterId].conditions ?? {}
    const kinds = (Object.keys(conditions) as ConditionKind[]).filter((kind) => conditions[kind]!.until <= turn)
    return kinds.length > 0 ? [{ characterId, kinds }] : []
  })
}
