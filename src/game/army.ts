import { CHARACTER_MAP } from '../data/character'
import { DEFAULT_UNIT_TYPES, UNIT_TYPES_BY_CHARACTER_TYPE, type UnitTypeId } from '../data/unitTypes'
import { MERCENARY_MORALE, SORTIE_REFUND_RATE, SORTIE_SUMMON_SUPPLIES, SORTIE_SUPPLIES, SUMMON_MORALE } from './economy/balance'
import { equipmentEffects } from './relics/box'
import { abilitiesOf } from './growth/abilities'
import { isSummon } from './summons/character'
import type { ArmyUnit, CharacterId, GameState } from './types'

/** A mercenary (傭兵): a character with Character.mercenaryInfo, hired or not */
export const isMercenary = (characterId: CharacterId): boolean => Boolean(CHARACTER_MAP[characterId]?.mercenaryInfo)

/**
 * A unit of soldiers of its own, apart from any city's: a mercenary's company or a summoned unit (its HP).
 * Its unit type and soldiers are fixed (ownSoldiers), and it fights at its own morale (ownMorale)
 */
export const hasOwnSoldiers = (characterId: CharacterId): boolean => isMercenary(characterId) || isSummon(characterId)

/** The soldiers of its own a mercenary or a summoned unit has now (hasOwnSoldiers); undefined for anyone else */
export function ownSoldiers(state: GameState, characterId: CharacterId): number | undefined {
  if (isMercenary(characterId)) return state.mercenaries[characterId]?.soldiers ?? 0
  if (isSummon(characterId)) return state.summons[characterId]?.hp ?? 0
  return undefined
}

/** The morale a unit of its own fights at, whatever its city's (hasOwnSoldiers); undefined for anyone else */
export function ownMorale(characterId: CharacterId): number | undefined {
  if (isMercenary(characterId)) return MERCENARY_MORALE
  if (isSummon(characterId)) return SUMMON_MORALE
  return undefined
}

/**
 * Supplies a unit of an invasion takes as it sets out (SORTIE_SUPPLIES per soldier of its type); a summoned unit's
 * whatever its HP (SORTIE_SUMMON_SUPPLIES), a mercenary's none. Not rounded
 */
export function unitSupplies(unit: ArmyUnit): number {
  if (unit.knightId !== null && isMercenary(unit.knightId)) return 0
  if (unit.knightId !== null && isSummon(unit.knightId)) return SORTIE_SUMMON_SUPPLIES[unit.unitType] ?? 0
  return unit.soldiers * (SORTIE_SUPPLIES[unit.unitType] ?? 0)
}

/** Supplies an invasion's army takes from its city as it sets out (rounded up) */
export const armySupplies = (units: readonly ArmyUnit[]): number =>
  Math.ceil(units.reduce((sum, u) => sum + unitSupplies(u), 0))

/**
 * Supplies given back for a unit of an invasion coming out of it with `left` soldiers (a summoned unit's HP):
 * SORTIE_REFUND_RATE of what they took, nothing with none left. Not rounded
 */
export const refundedSupplies = (unit: ArmyUnit, left: number): number =>
  (left > 0 ? unitSupplies({ ...unit, soldiers: left }) * SORTIE_REFUND_RATE : 0)

/** Most units of an invasion, those the commander leads indirectly included */
export const MAX_UNITS = 6

/** Morale of soldiers: 0..MAX_MORALE (the battle screen's scale) */
export const MAX_MORALE = 100
/** Morale of two bodies of soldiers joining: their average weighted by soldiers (the first's when there are none) */
export function mixMorale(soldiers: number, morale: number, joining: number, joiningMorale: number): number {
  const total = soldiers + joining
  return total > 0 ? Math.round((soldiers * morale + joining * joiningMorale) / total) : morale
}

/** Most soldiers of a unit, the same for every knight and for the units the commander leads indirectly */
export const MAX_SOLDIERS = 1000

/** The unit type a character leads unless the player picks another; a mercenary's company and a summoned unit always have this one */
export const defaultUnitType = (state: Pick<GameState, 'summons'>, characterId: CharacterId): UnitTypeId => {
  const summon = state.summons[characterId]
  if (summon) return summon.unitType as UnitTypeId
  const character = CHARACTER_MAP[characterId]
  return character?.mercenaryInfo?.unitType ?? DEFAULT_UNIT_TYPES[character?.type ?? 'knight']
}

/** A commander leads the units without a knight of their own with this share of their 統率・武力・知力 */
export const INDIRECT_ABILITY_RATE = 0.5

/**
 * The 統率・武力・知力 a unit fights with: its knight's (実効の能力値: abilitiesOf), or INDIRECT_ABILITY_RATE of the commander's
 * for a unit they lead indirectly (so its attack and defense come from half of theirs). undefined: nobody leads it
 */
export function unitAbilities(state: Pick<GameState, 'summons' | 'characters'>, knightId: CharacterId | null, commander: CharacterId | null) {
  const leader = abilitiesOf(state, knightId ?? commander ?? '')
  if (!leader) return undefined
  const rate = knightId === null ? INDIRECT_ABILITY_RATE : 1
  return {
    leadership: Math.floor(leader.leadership * rate),
    strength: Math.floor(leader.strength * rate),
    intelligence: Math.floor(leader.intelligence * rate),
  }
}

/**
 * The unit types a character can lead: their type's, then those their equipment gives (ライフル → ライフル兵, 大砲 → 砲兵)
 * not among them. A summoned unit leads its monster only
 */
export function unitTypesOf(state: GameState, characterId: CharacterId): readonly UnitTypeId[] {
  const summon = state.summons[characterId]
  if (summon) return [summon.unitType as UnitTypeId]
  const own = UNIT_TYPES_BY_CHARACTER_TYPE[CHARACTER_MAP[characterId]?.type ?? 'knight']
  const added = equipmentEffects(state, characterId).unitTypes.filter((id) => !own.includes(id as UnitTypeId)) as UnitTypeId[]
  return added.length > 0 ? [...own, ...added] : own
}
