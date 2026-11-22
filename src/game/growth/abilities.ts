import { CHARACTER_MAP, type CharacterSpecialty, type CharacterTrait } from '../../data/character'
import {
  CONDITION_RATES, GAIN_STEP, INSPIRE_POLITICIAN_POLITICS, INSPIRE_RULER_POLITICS, UNIT_LEVEL_EXP,
} from '../economy/balance'
import { characterOf } from '../summons/character'
import type { AbilityKey, CharacterGrowth, CharacterId, GameState, GrowthBranch, GrowthUnitType } from '../types'

/**
 * 騎士の成長・状態 read from the state: the abilities a knight works with (abilitiesOf), their unit types' levels
 * (growthUnitLevel), the branches' experience (branchExp) and the abilities of the battle they have (hasSkill).
 *
 * The data's abilities (CHARACTER_MAP) are where a knight starts; whatever uses an ability (a battle, the officers'
 * work, a persuasion, an escape, the screens) asks abilitiesOf, never the data
 */

/** 政治・知力・統率・武力・魅力 */
export type Abilities = Readonly<Record<AbilityKey, number>>

export const ABILITY_KEYS: readonly AbilityKey[] = ['politics', 'intelligence', 'leadership', 'strength', 'charm']

export const ABILITY_LABELS: Readonly<Record<AbilityKey, string>> = {
  politics: '政治', intelligence: '知力', leadership: '統率', strength: '武力', charm: '魅力',
}

/** The unit types with a level and combat experience, in the order the screens list them */
export const GROWTH_UNIT_TYPES: readonly GrowthUnitType[] = ['cavalry', 'infantry', 'archer', 'rifleman', 'artillery', 'mage']

export const isGrowthUnitType = (unitType: string): unitType is GrowthUnitType => (GROWTH_UNIT_TYPES as readonly string[]).includes(unitType)

/** The unit types whose combat experience together is 武芸's */
export const MARTIAL_UNIT_TYPES: readonly GrowthUnitType[] = ['cavalry', 'infantry', 'archer', 'rifleman', 'artillery']

/** The abilities each branch raises: one of the pair at a time (魔術 has 知力 alone) */
export const BRANCH_ABILITIES: Readonly<Record<GrowthBranch, readonly AbilityKey[]>> = {
  martial: ['leadership', 'strength'],
  arcane: ['intelligence'],
  domestic: ['politics', 'charm'],
}

/** The highest 兵科 LV */
export const MAX_UNIT_LEVEL = UNIT_LEVEL_EXP.length

/** What abilitiesOf reads of the state: the characters' growth and conditions, and the summoned units */
export type CharacterLookup = Pick<GameState, 'characters' | 'summons'>

/**
 * A character's abilities grown, before any 負傷・病気: the data's (or a summoned unit's own) with what experience added.
 * undefined: no such character
 */
export function grownAbilities(state: CharacterLookup, id: CharacterId): Abilities | undefined {
  const character = characterOf(state, id)
  if (!character) return undefined
  const gains = state.characters[id]?.growth?.gains ?? {}
  return Object.fromEntries(ABILITY_KEYS.map((key) => [key, character[key] + (gains[key] ?? 0)])) as Abilities
}

/** What a character's 負傷・病気 multiply each ability by (1 each when well) */
export function conditionRates(state: Pick<GameState, 'characters'>, id: CharacterId): Abilities {
  const conditions = state.characters[id]?.conditions
  const kinds = (['injured', 'sick'] as const).filter((kind) => conditions?.[kind])
  return Object.fromEntries(ABILITY_KEYS.map((key) => [key, kinds.reduce((rate, kind) => rate * CONDITION_RATES[kind][key], 1)])) as Abilities
}

/**
 * 実効の能力値: the abilities a character works with, grown (grownAbilities) and lowered by their 負傷・病気 (rounded down).
 * undefined: no such character
 */
export function abilitiesOf(state: CharacterLookup, id: CharacterId): Abilities | undefined {
  const grown = grownAbilities(state, id)
  if (!grown) return undefined
  const rates = conditionRates(state, id)
  return Object.fromEntries(ABILITY_KEYS.map((key) => [key, Math.floor(grown[key] * rates[key])])) as Abilities
}

/** One ability of a character (abilitiesOf), `fallback` when there is no such character */
export const abilityOf = (state: CharacterLookup, id: CharacterId, key: AbilityKey, fallback = 0): number =>
  abilitiesOf(state, id)?.[key] ?? fallback

/** A unit type's combat experience so far */
export const combatExp = (growth: CharacterGrowth | undefined, unitType: GrowthUnitType): number => growth?.combat[unitType] ?? 0

/** 兵科 LV (0..MAX_UNIT_LEVEL) of a unit type's experience: the number of UNIT_LEVEL_EXP it has reached */
export const unitLevelOfExp = (exp: number): number => UNIT_LEVEL_EXP.filter((threshold) => exp >= threshold).length

/** A character's 兵科 LV in a unit type (0..MAX_UNIT_LEVEL); 0 in one without levels (ランツクネヒト, a monster) */
export function growthUnitLevel(state: Pick<GameState, 'characters'>, id: CharacterId, unitType: string): number {
  if (!isGrowthUnitType(unitType)) return 0
  return unitLevelOfExp(combatExp(state.characters[id]?.growth, unitType))
}

/** A branch's experience: 武芸 the five unit types' together, 魔術 魔術師's, 内政 the domestic experience */
export function branchExp(growth: CharacterGrowth | undefined, branch: GrowthBranch): number {
  if (!growth) return 0
  switch (branch) {
    case 'martial': return MARTIAL_UNIT_TYPES.reduce((sum, unitType) => sum + combatExp(growth, unitType), 0)
    case 'arcane': return combatExp(growth, 'mage')
    case 'domestic': return growth.domestic
  }
}

/** The experience a branch still needs to raise an ability next */
export const expToNextGain = (exp: number): number => GAIN_STEP - (exp % GAIN_STEP)

/**
 * The abilities of the battle a character has: 鼓舞 (inspire) by a condition looked into each time, a 政治家 of
 * 政治 INSPIRE_POLITICIAN_POLITICS or more or a 君主 of INSPIRE_RULER_POLITICS or more (the 政治 grown, not lowered
 * by 負傷・病気); 方円・鉄壁 from the data (鉄壁 alone when it gives both: they do not add up)
 */
export type CharacterSkill = 'inspire' | CharacterTrait

export function hasSkill(state: Pick<GameState, 'characters' | 'summons' | 'rulers'>, id: CharacterId, skill: CharacterSkill): boolean {
  if (skill === 'inspire') {
    const politics = grownAbilities(state, id)?.politics ?? 0
    const factionId = state.characters[id]?.factionId
    const ruler = factionId != null && state.rulers[factionId] === id
    return (CHARACTER_MAP[id]?.type === 'politician' && politics >= INSPIRE_POLITICIAN_POLITICS) || (ruler && politics >= INSPIRE_RULER_POLITICS)
  }
  const traits = CHARACTER_MAP[id]?.traits ?? []
  if (skill === 'formation') return traits.includes('formation') && !traits.includes('ironWall')
  return traits.includes('ironWall')
}

/** Every ability of the battle a character has (hasSkill), 鼓舞・方円・鉄壁 in that order */
export const skillsOf = (state: Pick<GameState, 'characters' | 'summons' | 'rulers'>, id: CharacterId): CharacterSkill[] =>
  (['inspire', 'formation', 'ironWall'] as const).filter((skill) => hasSkill(state, id, skill))

/** A character's 専門 (from the data alone); undefined: none */
export const specialtyOf = (id: CharacterId): CharacterSpecialty | undefined => CHARACTER_MAP[id]?.specialty

export const CHARACTER_SKILL_LABELS: Readonly<Record<CharacterSkill, string>> = { inspire: '鼓舞', formation: '方円', ironWall: '鉄壁' }
