import { battleStyleOf, troopStatus, type Portrait, type SpellId, type Troop, type TroopFactory, type UnitStatus, type UnitTallyReport } from '@norden/battle-runtime'
import { SIDE_TEAM } from '@norden/battle-runtime/rules'
import type { UnitType } from '@norden/map-runtime/core/units'
import type { Character } from '../../data/character'
import { characterSheet } from '../../data/characterSheets'
import { characterOf, hasOwnSoldiers, ownMorale, unitAbilities, unitBattleBonus, type Battle, type BattleSide, type BattleTally, type CharacterId, type GameState } from '../../game'

/** Abilities of the leader of units nobody leads (the garrison of a city without knights). Provisional */
const GARRISON_LEADER = { leadership: 40, strength: 40, intelligence: 40 }

const SIDES: readonly BattleSide[] = ['attacker', 'defender']

/** A character's face on the sprite sheet (as CharacterImage cuts it out), for the battle screen */
function portraitOf({ imageInfo: { sprite, faceRect } }: Character): Portrait {
  const { url, width, height } = characterSheet(sprite.sheet)
  return {
    url,
    width,
    height,
    rect: { x: sprite.x + faceRect.x, y: sprite.y + faceRect.y, width: faceRect.width, height: faceRect.height },
  }
}

export interface BattleTroops {
  /** The battle screen's troops: each side's units with their unit type, soldiers, morale, leader and commander */
  troops: TroopFactory
  /** The knight leading the unit of a battle status; null for the units led indirectly or by nobody */
  knightOf: (status: UnitStatus) => CharacterId | null
}

/**
 * The units of both sides as the battle screen's troops. A knight's unit has the knight's id as its
 * troop id (retreats and wipeouts report it back); the others are `<side>-indirect-<n>`. Units led
 * indirectly have half of their commander's abilities (unitAbilities) and the commander's face; the garrison nobody leads has no face.
 * A knight's unit carries the knight's name, so the battle screen calls it "<name>隊".
 * A mercenary's or a summoned unit's (hasOwnSoldiers) has its own morale whatever its side's (ownMorale), and is not captured.
 * Every unit fights with its leader's abilities as they are now (abilitiesOf: grown, lowered by 負傷・病気; `game` for
 * the characters' growth and conditions). A summoned unit fights with its own abilities, its template's face and its name.
 * Units carry their leader's battle style (aggressive / cautious / valiant / pragmatic personality tags), which the CPU thinks with.
 * A knight's own unit casts the spells of what they wear (`spells`: battleSpells; the battle screen casts them for 魔術師 only).
 * Each unit takes its leader's 兵科 LV (attack and defense), and a knight's own unit their 方円・鉄壁 and 鼓舞
 * (unitBattleBonus); a 魔術師 unit of 魔術師 LV3 is drawn as 上級魔術師, fighting as 魔術師.
 */
export function battleTroops(
  battle: Battle, spells: Readonly<Record<CharacterId, readonly SpellId[]>> = {},
  state: Pick<GameState, 'summons' | 'characters' | 'rulers'> = { summons: {}, characters: {}, rulers: {} },
): BattleTroops {
  const knights = new Map<UnitStatus, CharacterId | null>()
  const troops: TroopFactory = () => {
    knights.clear()
    return SIDES.flatMap((side): Troop[] => {
      const army = battle[side]
      let indirect = 0
      return army.units.map((unit) => {
        const leader = characterOf(state, unit.knightId ?? army.commander ?? '')
        const abilities = unitAbilities(state, unit.knightId, army.commander)
        const own = unit.knightId !== null && hasOwnSoldiers(unit.knightId)
        const { attackBonus, defenseBonus, guardBonus, skills, look } = unitBattleBonus(state, unit.knightId, army.commander, unit.unitType)
        const status = troopStatus(unit.unitType as UnitType, {
          soldiers: unit.soldiers,
          morale: own ? ownMorale(unit.knightId!)! : army.morale,
          uncapturable: own,
          ...(unit.knightId !== null && spells[unit.knightId] && { spells: spells[unit.knightId] }),
          ...(leader && abilities ? { ...abilities, portrait: portraitOf(leader) } : GARRISON_LEADER),
          // The CPU's taste in moves: the battle style of the knight leading the unit (the commander's for units led indirectly)
          ...(leader && { personality: battleStyleOf(leader.personality) }),
          // Only a knight's own unit is called by the knight's name; the others keep "<faction> <unit type>"
          ...(unit.knightId && leader ? { name: leader.name } : {}),
          commander: unit.knightId !== null && unit.knightId === army.commander,
          attackBonus, defenseBonus, guardBonus, skills,
        })
        knights.set(status, unit.knightId)
        return { id: unit.knightId ?? `${side}-indirect-${++indirect}`, side, type: unit.unitType as UnitType, ...(look && { look }), status }
      })
    })
  }
  return { troops, knightOf: (status) => knights.get(status) ?? null }
}

/**
 * What each unit did, for resolveBattle: by its index in its side's army. A knight's unit is found by the knight; the
 * n-th unit led indirectly (troop id `<side>-indirect-<n>`: battleTroops) is the n-th of the army without a knight
 */
export function toBattleTallies(battle: Battle, tallies: readonly UnitTallyReport[]): BattleTally[] {
  return tallies.flatMap((t): BattleTally[] => {
    const side: BattleSide = t.unit.team === SIDE_TEAM.attacker ? 'attacker' : 'defender'
    const units = battle[side].units
    const indirect = t.troopId && /^(?:attacker|defender)-indirect-(\d+)$/.exec(t.troopId)
    const unitIndex = indirect
      ? units.map((u, i) => (u.knightId === null ? i : -1)).filter((i) => i >= 0)[Number(indirect[1]) - 1] ?? -1
      : units.findIndex((u) => u.knightId !== null && u.knightId === t.troopId)
    return unitIndex >= 0 ? [{ side, unitIndex, attacks: t.attacks, attacked: t.attacked, kills: t.kills }] : []
  })
}
