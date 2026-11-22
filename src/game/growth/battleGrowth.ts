import { INJURY_CHANCE } from '../economy/balance'
import { isSummon } from '../summons/character'
import type { Battle, BattleTally, BattleWinner, BattleWipeout, GameState, GrowthUnitType, KnightMerit } from '../types'
import { isGrowthUnitType } from './abilities'
import { afflict } from './conditions'
import { addExperience, growthMultiplier, grows, NO_GROWTH } from './experience'
import { battleMeritUnits, knightMerits } from './merit'

/**
 * What a battle does for its knights, every faction's alike (resolveBattle, after the rest of it): each knight's 勲功
 * (knightMerits) gives them combat experience, merit × their 成長度's multiplier, in the unit type it came from (the
 * commander's share of a unit led indirectly in that unit's type), raising their abilities and levels; then each
 * knight whose unit was wiped out is injured at INJURY_CHANCE (captured or not; a summoned unit never). A mercenary
 * and a summoned unit gain no experience, but are in the order of 勲功
 */
export function growFromBattle(
  state: GameState, battle: Battle, winner: BattleWinner, tallies: readonly BattleTally[], wipeouts: readonly BattleWipeout[],
  random: () => number,
): { state: GameState; merits: KnightMerit[] } {
  const entries = knightMerits(battleMeritUnits(battle, tallies), { attacker: battle.attacker.commander, defender: battle.defender.commander }, winner)
  let next = state
  const merits: KnightMerit[] = entries.map(({ characterId, side, merit, rank, sources }) => {
    const combatExp: Partial<Record<GrowthUnitType, number>> = {}
    if (grows(characterId) && next.characters[characterId]) {
      const multiplier = growthMultiplier(characterId)
      for (const source of sources) {
        if (isGrowthUnitType(source.unitType)) combatExp[source.unitType] = (combatExp[source.unitType] ?? 0) + source.merit * multiplier
      }
    }
    const { state: grown, result } = Object.keys(combatExp).length > 0
      ? addExperience(next, characterId, { combat: combatExp }, random)
      : { state: next, result: NO_GROWTH }
    next = grown
    return { characterId, side, merit, ...(rank && { rank }), combatExp, gains: result.gains, levelUps: result.levelUps, injured: false, newSkills: result.newSkills }
  })
  for (const w of wipeouts) {
    if (w.knightId === null || isSummon(w.knightId) || !next.characters[w.knightId]) continue
    if (random() >= INJURY_CHANCE) continue
    next = afflict(next, w.knightId, 'injured')
    const merit = merits.find((m) => m.characterId === w.knightId)
    if (merit) merit.injured = true
  }
  return { state: next, merits }
}
