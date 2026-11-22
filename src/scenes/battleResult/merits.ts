import { UNIT_TYPE_MAP } from '../../data/unitTypes'
import { ABILITY_KEYS, ABILITY_LABELS, CHARACTER_SKILL_LABELS, isPlayerFaction, type BattleReport, type BattleSide, type GameState, type KnightMerit } from '../../game'

/** What the battle result screen shows of the 勲功 (MeritList) */

const SIDES: readonly BattleSide[] = ['attacker', 'defender']

/** What a knight's row tells: the abilities grown, the 兵科 LV reached, 鼓舞 learned, an injury */
export function meritNotices(merit: KnightMerit): { text: string; kind: 'gain' | 'level' | 'skill' | 'injury' }[] {
  return [
    ...ABILITY_KEYS.filter((key) => merit.gains[key]).map((key) => ({ text: `${ABILITY_LABELS[key]} +${merit.gains[key]}`, kind: 'gain' as const })),
    ...merit.levelUps.map(({ unitType, level }) => ({ text: `${UNIT_TYPE_MAP[unitType]?.name ?? unitType} LV${level}`, kind: 'level' as const })),
    ...merit.newSkills.map((skill) => ({ text: `${CHARACTER_SKILL_LABELS[skill]}を習得`, kind: 'skill' as const })),
    ...(merit.injured ? [{ text: '負傷', kind: 'injury' as const }] : []),
  ]
}

/**
 * The knights of the player's sides of the battle by their 勲功 (none of a faction the player does not play). A battle
 * of a save before M012 has no merits: its knights in the order of the units, nothing grown
 */
export function playerMerits(game: GameState, report: BattleReport): KnightMerit[] {
  const sides = SIDES.filter((side) => isPlayerFaction(game, report.battle[side].factionId))
  const merits = report.merits ?? SIDES.flatMap((side) => report.battle[side].units.flatMap((u): KnightMerit[] => (u.knightId
    ? [{ characterId: u.knightId, side, merit: 0, combatExp: {}, gains: {}, levelUps: [], injured: false, newSkills: [] }]
    : [])))
  return merits.filter((m) => sides.includes(m.side))
}
