import { CHARACTER_MAP, growthRateOf } from '../../data/character'
import { ABILITY_MAX, GAIN_STEP, GROWTH_RATES } from '../economy/balance'
import { isSummon } from '../summons/character'
import type { AbilityKey, CharacterGrowth, CharacterId, GameState, GrowthBranch, GrowthUnitType, UnitLevelUp } from '../types'
import { BRANCH_ABILITIES, branchExp, GROWTH_UNIT_TYPES, grownAbilities, hasSkill, unitLevelOfExp, type CharacterSkill } from './abilities'

/**
 * Experience gained, and what it raises: each branch's abilities by GAIN_STEP of its experience (one of the pair at a
 * coin's toss, up to ABILITY_MAX: the other one when it is there, none when both are), each unit type's level by
 * UNIT_LEVEL_EXP. A mercenary and a summoned unit never gain any
 */

/** Whether a character grows from experience: not a mercenary nor a summoned unit */
export const grows = (id: CharacterId): boolean => !isSummon(id) && !!CHARACTER_MAP[id] && !CHARACTER_MAP[id].mercenaryInfo

/** A character's 成長度 as the multiplier of experience (GROWTH_RATES) */
export const growthMultiplier = (id: CharacterId): number => GROWTH_RATES[growthRateOf(id)]

/** Experience to add: combat experience by unit type, and domestic experience */
export interface ExperienceGain {
  combat?: Partial<Record<GrowthUnitType, number>>
  domestic?: number
}

/** What experience did to a character */
export interface GrowthResult {
  gains: Partial<Record<AbilityKey, number>>
  levelUps: UnitLevelUp[]
  /** 鼓舞 when their 政治 grew to it */
  newSkills: CharacterSkill[]
}

export const NO_GROWTH: GrowthResult = { gains: {}, levelUps: [], newSkills: [] }

/** Whether experience did anything to see (an ability grown, a level reached, an ability of the battle gained) */
export const hasGrown = (result: GrowthResult): boolean =>
  Object.keys(result.gains).length > 0 || result.levelUps.length > 0 || result.newSkills.length > 0

const EMPTY_GROWTH: CharacterGrowth = { combat: {}, domestic: 0, gains: {} }

const BRANCHES: readonly GrowthBranch[] = ['martial', 'arcane', 'domestic']

/**
 * The state with experience added to a character (as it is, not multiplied by their 成長度: the caller does), and what
 * it raised; nothing for one who does not grow (grows). `random` tosses which of a pair of abilities grows
 */
export function addExperience(
  state: GameState, id: CharacterId, gain: ExperienceGain, random: () => number = Math.random,
): { state: GameState; result: GrowthResult } {
  const character = state.characters[id]
  if (!character || !grows(id)) return { state, result: NO_GROWTH }
  const before = character.growth ?? EMPTY_GROWTH
  const combat = { ...before.combat }
  for (const [unitType, exp] of Object.entries(gain.combat ?? {}) as [GrowthUnitType, number][]) {
    if (exp > 0) combat[unitType] = (combat[unitType] ?? 0) + exp
  }
  const domestic = before.domestic + Math.max(0, gain.domestic ?? 0)
  const after: CharacterGrowth = { combat, domestic, gains: { ...before.gains } }

  const raised: Partial<Record<AbilityKey, number>> = {}
  const grown = { ...grownAbilities(state, id)! }
  for (const branch of BRANCHES) {
    const times = Math.floor(branchExp(after, branch) / GAIN_STEP) - Math.floor(branchExp(before, branch) / GAIN_STEP)
    for (let i = 0; i < times; i++) {
      const pair = BRANCH_ABILITIES[branch]
      const tossed = pair.length > 1 && random() < 0.5 ? pair[1] : pair[0]
      const ability = [tossed, ...pair.filter((a) => a !== tossed)].find((a) => grown[a] < ABILITY_MAX)
      if (!ability) continue
      grown[ability] += 1
      after.gains[ability] = (after.gains[ability] ?? 0) + 1
      raised[ability] = (raised[ability] ?? 0) + 1
    }
  }
  const levelUps: UnitLevelUp[] = GROWTH_UNIT_TYPES.flatMap((unitType) => {
    const [from, to] = [unitLevelOfExp(before.combat[unitType] ?? 0), unitLevelOfExp(combat[unitType] ?? 0)]
    return to > from ? [{ unitType, level: to }] : []
  })

  const next: GameState = { ...state, characters: { ...state.characters, [id]: { ...character, growth: after } } }
  const newSkills = hasSkill(next, id, 'inspire') && !hasSkill(state, id, 'inspire') ? ['inspire' as const] : []
  return { state: next, result: { gains: raised, levelUps, newSkills } }
}
