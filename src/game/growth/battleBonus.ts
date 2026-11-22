import { TRAIT_GUARD_BONUS, UNIT_LEVEL_BONUS, WIZARD_LOOK_LEVEL } from '../economy/balance'
import type { CharacterId, GameState } from '../types'
import { growthUnitLevel, hasSkill, isGrowthUnitType } from './abilities'

/** What a unit takes into a battle from its leader's growth and abilities (battle-runtime's TroopInit) */
export interface UnitBattleBonus {
  /** 兵科 LV's attack and defense (0.05 = +5%) */
  attackBonus: number
  defenseBonus: number
  /** 方円・鉄壁: the melee intercept stance this much stronger */
  guardBonus: number
  /** 鼓舞 */
  skills: 'inspire'[]
  /** Drawn as another unit type (魔術師 LV3: 上級魔術師), the rules its own type's */
  look?: 'wizard'
}

const NONE: UnitBattleBonus = { attackBonus: 0, defenseBonus: 0, guardBonus: 0, skills: [] }

/**
 * A unit's 兵科 LV bonus, 方円・鉄壁, 鼓舞 and picture, from the knight leading it. A unit led indirectly has the
 * commander's 兵科 LV in its type (their experience in it comes from such units too), but not their abilities of the
 * battle (鼓舞・方円・鉄壁 are what the knight does with their own unit). Nobody leading it: none
 */
export function unitBattleBonus(
  state: Pick<GameState, 'characters' | 'summons' | 'rulers'>, knightId: CharacterId | null, commander: CharacterId | null, unitType: string,
): UnitBattleBonus {
  const leader = knightId ?? commander
  if (!leader || !state.characters[leader]) return NONE
  const level = isGrowthUnitType(unitType) ? growthUnitLevel(state, leader, unitType) : 0
  const bonus = level > 0 && isGrowthUnitType(unitType) ? UNIT_LEVEL_BONUS[unitType][level - 1] : { attack: 0, defense: 0 }
  const own = knightId !== null
  const trait = own && hasSkill(state, leader, 'ironWall') ? 'ironWall' : own && hasSkill(state, leader, 'formation') ? 'formation' : null
  return {
    attackBonus: bonus.attack,
    defenseBonus: bonus.defense,
    guardBonus: trait ? TRAIT_GUARD_BONUS[trait] : 0,
    skills: own && hasSkill(state, leader, 'inspire') ? ['inspire'] : [],
    ...(unitType === 'mage' && level >= WIZARD_LOOK_LEVEL && { look: 'wizard' as const }),
  }
}
