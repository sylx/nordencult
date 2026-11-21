import { CHARACTER_LIST, CHARACTER_MAP, type RelationType } from '../data/character'
import {
  addPrisonerOrder, debugImprison, debugSetPrisonerMonths, ownerOf, type CharacterId, type CityId, type FactionId, type GameState, type PrisonerOrderDraft,
} from '../game'

/**
 * The situations of the prisoners' dialogues (releasePrisoner, persuadePrisoner, executePrisoner), made from the state
 * the editor starts with: the faction holding them playing its turn
 */

/** `holder`'s turn with `prisoner` held in its city `city` for `months` months; null when the city is not the faction's */
export function holding(state: GameState, holder: FactionId, prisoner: CharacterId, city: CityId, months = 1): GameState | null {
  if (ownerOf(state, city) !== holder) return null
  const turn: GameState = { ...state, phase: 'strategy', activeFaction: holder }
  return debugSetPrisonerMonths(debugImprison(turn, prisoner, city), prisoner, months)
}

/** A knight made to serve `holder` in `city` (to persuade a prisoner there, or to leave it on an execution) */
export function serving(state: GameState, id: CharacterId, holder: FactionId, city: CityId): GameState {
  return { ...state, characters: { ...state.characters, [id]: { cityId: city, factionId: holder } } }
}

/** `holder`'s release, persuasion or execution of a prisoner it holds, ordered */
export function ordering(state: GameState | null, draft: PrisonerOrderDraft): GameState | null {
  return state && addPrisonerOrder(state, draft)
}

/**
 * The first two knights of the character data (in its order) where `persuader` is `relation` to `prisoner`, that a
 * persuasion can be tried with: neither a mercenary nor the head of a faction at the start. Undefined when the data has none
 */
export function relatedPair(matches: (relation: RelationType) => boolean): { prisoner: CharacterId; persuader: CharacterId } | undefined {
  const fit = (id: CharacterId) => Boolean(CHARACTER_MAP[id]) && !CHARACTER_MAP[id].mercenaryInfo && !CHARACTER_MAP[id].isPatriarch
  for (const character of CHARACTER_LIST) {
    const found = character.relations?.find((r) => matches(r.relation) && fit(character.id) && fit(r.characterId))
    if (found) return { prisoner: character.id, persuader: found.characterId }
  }
  return undefined
}

/**
 * A persuasion of a prisoner by a knight related to them (relatedPair), held 11 months so that the draw goes either way:
 * the prisoner held in フルーエン by カルタ書院 (in アンバリア by レオニス帝国 when they are of カルタ書院), the persuader serving there
 */
export function persuadingKin(state: GameState, matches: (relation: RelationType) => boolean) {
  const pair = relatedPair(matches)
  if (!pair) return null
  const [holder, city] = state.characters[pair.prisoner]?.factionId === 'carta' ? ['leonis', 'P004'] : ['carta', 'P012']
  const held = holding(state, holder, pair.prisoner, city, 11)
  const s = ordering(held && serving(held, pair.persuader, holder, city), { kind: 'persuade', factionId: holder, prisoner: pair.prisoner, persuader: pair.persuader })
  return s && { state: s, input: { prisoner: pair.prisoner } }
}
