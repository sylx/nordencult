import { hasOwnSoldiers } from './army'
import { endContract, mercenaryAt } from './mercenaries/mercenaries'
import { escapeOf } from './movement'
import { citiesOf, prisonerMovementOf } from './queries'
import { relicsOf, withRelics } from './relics/box'
import { wanderer } from './roaming'
import { isSummon } from './summons/character'
import { removeSummons } from './summons/summons'
import type { CharacterId, CharacterState, CityId, CityState, FactionCollapsed, FactionDestroyed, FactionId, GameState, Movement } from './types'

/**
 * A faction falling (滅亡): losing its last city in a battle (destroyFaction), or its head (君主) executed with
 * nobody to succeed them (collapseFaction)
 */

/**
 * What goes with any faction falling, its knights already dealt with in `characters`: its movements end (the
 * prisoners they took along set free where they are: escapeOf), its relics go into the box of `by` as they are
 * (lost when there is none), its summoned units are gone, its mercenaries' contracts end where they are (`at`), and
 * it has no head (君主) any more nor a successor to choose
 */
function dissolve(
  state: GameState, factionId: FactionId, characters: Record<string, CharacterState>, served: readonly CharacterId[], by: FactionId | null,
  at: (state: GameState, id: CharacterId) => CityId,
): GameState {
  let serial = state.serial
  const movements: Movement[] = []
  for (const m of state.movements) {
    if (m.factionId !== factionId) {
      movements.push(m)
      continue
    }
    for (const id of m.prisoners ?? []) {
      const escape = escapeOf({ ...state, characters }, id, m.route[0], `escape-${serial++}`)
      characters[id] = escape.character
      if (escape.movement) movements.push(escape.movement)
    }
  }
  const relics = by ? withRelics(withRelics(state, by, [...relicsOf(state, by), ...relicsOf(state, factionId)]), factionId, []).relics
    : withRelics(state, factionId, []).relics
  const rulers = Object.fromEntries(Object.entries(state.rulers).filter(([id]) => id !== factionId))
  const pendingSuccession = state.pendingSuccession.filter((id) => id !== factionId)
  const dissolved = removeSummons({ ...state, characters, movements, relics, rulers, pendingSuccession, serial }, served.filter(isSummon))
  return served.filter((id) => dissolved.mercenaries[id]?.contract).reduce((next, id) => endContract(next, id, at(next, id)), dissolved)
}

/**
 * A faction that lost its last city (`cityId`, to `by`) is destroyed: every knight of it (`served`, as the battle
 * started: some wandered off in it) wanders (放浪) from that city with a grudge against `by`, those on a move or a
 * transport too (their movements end), and the event is told (FactionDestroyed). The contracts of its mercenaries end
 * there, without a grudge. Its knights held prisoner stay prisoners, of no faction
 * (they no longer escape); the prisoners it was taking along on its moves and transports are set free where they are (escapeOf).
 * Its relics go into the box of `by` as they are, those 法王府 is repairing too (nobody wearing them: resolveBattle releases them).
 * Its summoned units are gone, and it has no head (君主) any more
 */
export function destroyFaction(state: GameState, factionId: FactionId, cityId: CityId, by: FactionId, served: readonly CharacterId[]): GameState {
  const knights = served.filter((id) => !hasOwnSoldiers(id)).sort()
  const characters: Record<string, CharacterState> = { ...state.characters }
  for (const id of knights) {
    const c = characters[id]
    characters[id] = c.prisoner ? { ...c, factionId: null } : wanderer(cityId, by)
  }
  const event: FactionDestroyed = { id: `event-${state.serial}`, kind: 'factionDestroyed', turn: state.turn, factionId, cityId, by, knights }
  const told = { ...state, events: [...state.events, event], serial: state.serial + 1 }
  return dissolve(told, factionId, characters, served, by, () => cityId)
}

/**
 * A faction whose head (`ruler`, executed by `by`) has nobody to succeed them collapses (FactionCollapsed): its cities
 * are neutral, their soldiers and buildings staying (what they were building or repairing is lost, the relics used in
 * it too, and nobody governs them); the prisoners held in them are set free there (escapeOf); its knights held
 * prisoner elsewhere are of no faction; and it dissolves (its relics go to `by`). It has no knight serving it: those
 * left are mercenaries and summoned units
 */
export function collapseFaction(state: GameState, factionId: FactionId, ruler: CharacterId | null, by: FactionId | null): GameState {
  const lost = citiesOf(state, factionId)
  const cityOwners = Object.fromEntries(Object.entries(state.cityOwners).filter(([, owner]) => owner !== factionId))
  const cities: Record<CityId, CityState> = { ...state.cities }
  for (const id of lost) cities[id] = { ...cities[id], construction: null, assignments: { officers: {} } }
  const relics = { ...state.relics, [factionId]: relicsOf(state, factionId).filter((item) => !item.buildingIn || !lost.includes(item.buildingIn)) }
  const neutral: GameState = { ...state, cityOwners, cities, relics }
  const characters: Record<string, CharacterState> = { ...state.characters }
  let serial = state.serial
  const freed: Movement[] = []
  for (const id of Object.keys(characters).sort()) {
    const c = characters[id]
    if (c.prisoner && c.cityId && lost.includes(c.cityId) && !prisonerMovementOf(state, id)) {
      const escape = escapeOf({ ...neutral, characters }, id, c.cityId, `escape-${serial++}`)
      characters[id] = escape.character
      if (escape.movement) freed.push(escape.movement)
    } else if (c.prisoner && c.factionId === factionId) {
      characters[id] = { ...c, factionId: null }
    }
  }
  const served = Object.keys(state.characters).filter((id) => state.characters[id].factionId === factionId && !state.characters[id].prisoner)
  const event: FactionCollapsed = { id: `event-${serial}`, kind: 'factionCollapsed', turn: state.turn, factionId, ruler, by, cities: lost }
  const told: GameState = { ...neutral, movements: [...state.movements, ...freed], events: [...state.events, event], serial: serial + 1 }
  return dissolve(told, factionId, characters, served, by, (next, id) => mercenaryAt(next, id) ?? state.characters[id].cityId ?? lost[0])
}
