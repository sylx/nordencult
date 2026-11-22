// 騎士の成長・状態 (M012): the abilities a knight works with, their levels and the abilities of the battle they have,
// the 勲功 of a battle and the experience it gives, 負傷・病気
export {
  ABILITY_KEYS, ABILITY_LABELS, abilitiesOf, abilityOf, BRANCH_ABILITIES, branchExp, CHARACTER_SKILL_LABELS, combatExp, conditionRates, expToNextGain,
  GROWTH_UNIT_TYPES, growthUnitLevel, grownAbilities, hasSkill, isGrowthUnitType, MARTIAL_UNIT_TYPES, MAX_UNIT_LEVEL, skillsOf, specialtyOf, unitLevelOfExp,
  type Abilities, type CharacterLookup, type CharacterSkill,
} from './abilities'
export { unitBattleBonus, type UnitBattleBonus } from './battleBonus'
export { growFromBattle } from './battleGrowth'
export { afflict, CONDITION_LABELS, conditionMonths, dueToHeal, heal, type ConditionKind } from './conditions'
export { addExperience, grows, growthMultiplier, hasGrown, NO_GROWTH, type ExperienceGain, type GrowthResult } from './experience'
export { runGrowth } from './runGrowth'
export { battleMeritUnits, knightMerits, meritOf, recordMerits, unitMerits, type KnightMeritEntry, type MeritSource, type MeritUnit } from './merit'
