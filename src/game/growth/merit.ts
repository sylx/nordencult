import { INDIRECT_MERIT_RATE, MERIT_ATTACK, MERIT_ATTACKED, MERIT_KILL } from '../economy/balance'
import type { Battle, BattleRecord, BattleSide, BattleTally, BattleWinner, CharacterId, UnitTypeId } from '../types'

/**
 * 勲功: a knight's points of a battle from what their unit did (attacks, times attacked, enemy units wiped out), with
 * the commander's share of the units they led indirectly. Never shown (the result screen shows the order and, to the
 * side that won, 勲功第一〜第三); the combat experience comes from it (growFromBattle)
 */

const SIDES: readonly BattleSide[] = ['attacker', 'defender']

/** A unit's 勲功 from what it did */
export const meritOf = ({ attacks, attacked, kills }: Pick<BattleTally, 'attacks' | 'attacked' | 'kills'>): number =>
  attacks * MERIT_ATTACK + attacked * MERIT_ATTACKED + kills * MERIT_KILL

/** Each unit's 勲功 of a battle, by side, in the order of its army's units (0: did nothing, or no tally) */
export function unitMerits(battle: Battle, tallies: readonly BattleTally[]): Record<BattleSide, number[]> {
  const merits = Object.fromEntries(SIDES.map((side) => [side, battle[side].units.map(() => 0)])) as Record<BattleSide, number[]>
  for (const t of tallies) if (merits[t.side][t.unitIndex] !== undefined) merits[t.side][t.unitIndex] += meritOf(t)
  return merits
}

/** A unit of a battle with its 勲功: Battle's units, or a BattleRecord's */
export interface MeritUnit {
  side: BattleSide
  knightId: CharacterId | null
  unitType: UnitTypeId
  merit: number
}

/** Where a knight's 勲功 came from: their own unit, or one they led indirectly (its share) */
export interface MeritSource {
  unitType: UnitTypeId
  merit: number
  indirect: boolean
}

/** A knight's 勲功 of a battle, and its order */
export interface KnightMeritEntry {
  characterId: CharacterId
  side: BattleSide
  merit: number
  sources: MeritSource[]
  /** 勲功第一〜第三 of the side that won */
  rank?: 1 | 2 | 3
}

/**
 * Each knight's 勲功 (their unit's, the commander's with INDIRECT_MERIT_RATE of each unit led indirectly, rounded),
 * highest first; ties: the commander, then the order of the units. The side that won has its first three with merit
 * above 0 as 勲功第一〜第三 (`winner` null: none)
 */
export function knightMerits(
  units: readonly MeritUnit[], commanders: Readonly<Record<BattleSide, CharacterId | null>>, winner: BattleWinner | null,
): KnightMeritEntry[] {
  const entries: KnightMeritEntry[] = []
  const entryOf = (side: BattleSide, characterId: CharacterId) => {
    let entry = entries.find((e) => e.side === side && e.characterId === characterId)
    if (!entry) entries.push((entry = { characterId, side, merit: 0, sources: [] }))
    return entry
  }
  for (const side of SIDES) {
    const commander = commanders[side]
    if (commander) entryOf(side, commander)
    for (const unit of units.filter((u) => u.side === side)) {
      const knight = unit.knightId ?? commander
      if (!knight) continue
      const indirect = unit.knightId === null
      const merit = indirect ? Math.round(unit.merit * INDIRECT_MERIT_RATE) : unit.merit
      const entry = entryOf(side, knight)
      entry.merit += merit
      if (merit > 0) entry.sources.push({ unitType: unit.unitType, merit, indirect })
    }
  }
  // A stable sort: ties stay in the order of the units
  const sorted = [...entries].sort((a, b) => b.merit - a.merit || rankOrder(a, commanders) - rankOrder(b, commanders))
  let rank = 0
  return sorted.map((entry) => {
    if (entry.side !== winner || entry.merit <= 0 || rank >= 3) return entry
    return { ...entry, rank: (++rank) as 1 | 2 | 3 }
  })
}

/** The commander before the other knights in a tie */
const rankOrder = (entry: KnightMeritEntry, commanders: Readonly<Record<BattleSide, CharacterId | null>>) =>
  (commanders[entry.side] === entry.characterId ? 0 : 1)

/** The units of a battle with their 勲功 from what they did */
export function battleMeritUnits(battle: Battle, tallies: readonly BattleTally[]): MeritUnit[] {
  const merits = unitMerits(battle, tallies)
  return SIDES.flatMap((side) => battle[side].units.map((unit, index) => ({ side, knightId: unit.knightId, unitType: unit.unitType, merit: merits[side][index] })))
}

/** Each knight's 勲功 of a battle in the chronicle (its units' merit), as knightMerits */
export function recordMerits(record: BattleRecord): KnightMeritEntry[] {
  const commanderOf = (side: BattleSide) => record.units.find((u) => u.side === side && u.commander)?.knightId ?? null
  return knightMerits(
    record.units.map((u) => ({ side: u.side, knightId: u.knightId, unitType: u.unitType, merit: u.merit ?? 0 })),
    { attacker: commanderOf('attacker'), defender: commanderOf('defender') },
    record.winner,
  )
}
