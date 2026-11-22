import { describe, expect, it, vi } from 'vitest'
import type { UnitStatus } from '@norden/battle-runtime'
import { retreatFailChance } from '../../../norden-battle/battle-runtime/src/retreat'
import { troopStatus } from '../../../norden-battle/battle-runtime/src/unitStatus'
import { wipeoutCaptureChance } from '../../../norden-battle/battle-runtime/src/wipeout'
import { CHARACTER_MAP, type Character } from '../../data/character'
import { BALANCE, type Battle, type CharacterGrowth, type GameState, type SummonState } from '../../game'
import { battleTroops, toBattleTallies } from './battleTroops'

// The runtime needs a window: only what battleTroops uses of it
vi.mock('@norden/battle-runtime', async () => import('../../../norden-battle/battle-runtime/src/unitStatus'))

const army = { knights: [], commander: null, morale: 33 }
const battle: Battle = {
  id: 'battle-1', orderId: 'order-1', cityId: 'P004', undefended: false, pendingDefense: false,
  attacker: {
    ...army, factionId: 'carta', from: 'P012', commander: '015', knights: ['015', '042'],
    units: [{ knightId: '015', unitType: 'cavalry', soldiers: 300 }, { knightId: '042', unitType: 'cavalry', soldiers: 500 }],
  },
  defender: { ...army, factionId: 'leonis', units: [{ knightId: null, unitType: 'infantry', soldiers: 100 }] },
}

describe('battleTroops', () => {
  const statuses: UnitStatus[] = battleTroops(battle).troops({} as never).map((t) => t.status!)

  it('gives a mercenary\'s unit their own morale, and marks it as not captured', () => {
    expect(statuses[1]).toMatchObject({ morale: BALANCE.MERCENARY_MORALE, uncapturable: true })
  })

  it('leaves the others at their side\'s morale, to be captured', () => {
    expect(statuses[0].morale).toBe(33)
    expect(statuses[0].uncapturable).toBeUndefined()
    expect(statuses[2].uncapturable).toBeUndefined()
  })

  it('casts nothing without the spells of what the knights wear', () => {
    expect(statuses.map((s) => s.spells)).toEqual([[], [], []])
  })

  it('gives a knight\'s unit the spells of what they wear (battleSpells), not a unit led indirectly', () => {
    const indirect: Battle = { ...battle, attacker: { ...battle.attacker, units: [...battle.attacker.units, { knightId: null, unitType: 'mage', soldiers: 100 }] } }
    const cast = battleTroops(indirect, { '015': ['flameLance'] }).troops({} as never).map((t) => t.status!.spells)
    expect(cast).toEqual([['flameLance'], [], [], []])
  })

  it('fights a summoned unit with its own abilities, name and morale, not captured', () => {
    const summon: SummonState = {
      templateId: '991', relicId: 'dragon', name: 'イグナーヴ', unitType: 'dragon', leadership: 61, strength: 72, intelligence: 83, hp: 450, maxHp: 600,
    }
    const withSummon: Battle = {
      ...battle,
      attacker: { ...battle.attacker, knights: ['015', 'summon-9'], units: [battle.attacker.units[0], { knightId: 'summon-9', unitType: 'dragon', soldiers: 450 }] },
    }
    const [, status] = battleTroops(withSummon, {}, { summons: { 'summon-9': summon }, characters: {}, rulers: {} }).troops({} as never).map((t) => t.status!)
    expect(status).toMatchObject({
      name: 'イグナーヴ', soldiers: 450, leadership: 61, strength: 72, intelligence: 83, morale: BALANCE.SUMMON_MORALE, uncapturable: true, commander: false,
    })
    expect(status.portrait).toBeDefined()
  })

  it('gives a knight\'s unit the knight\'s battle style, for the CPU; the garrison nobody leads has none', () => {
    expect(statuses[0].personality).toBe('cautious')
    expect(statuses[2].personality).toBeUndefined()
  })
})

describe('units not captured', () => {
  it('never fail to retreat, nor are captured wiped out, however many enemies are next to them', () => {
    for (const enemies of [0, 1, 2, 3, 9]) {
      expect(retreatFailChance(enemies, true)).toBe(0)
      expect(wipeoutCaptureChance(enemies, true)).toBe(0)
      expect(retreatFailChance(enemies)).toBeGreaterThan(0)
      expect(wipeoutCaptureChance(enemies)).toBeGreaterThan(0)
    }
  })

  it('carry the mark from what the game hands over', () => {
    const init = { soldiers: 10, morale: 50, leadership: 1, strength: 1, intelligence: 1 }
    expect(troopStatus('infantry', { ...init, uncapturable: true }).uncapturable).toBe(true)
    expect(troopStatus('infantry', init).uncapturable).toBeUndefined()
  })
})

describe('toBattleTallies', () => {
  it('finds a knight\'s unit by the knight, the n-th unit led indirectly by `<side>-indirect-<n>`', () => {
    const mixed: Battle = { ...battle, attacker: { ...battle.attacker, units: [battle.attacker.units[0], { knightId: null, unitType: 'archer', soldiers: 100 }, battle.attacker.units[1], { knightId: null, unitType: 'infantry', soldiers: 100 }] } }
    const counts = { attacks: 1, attacked: 2, kills: 3 }
    // The attacker is blue, the defender red (SIDE_TEAM)
    const tally = (team: string, troopId: string | null) => ({ unit: { team } as never, troopId, ...counts })
    expect(toBattleTallies(mixed, [
      tally('blue', '042'), tally('blue', 'attacker-indirect-2'), tally('blue', 'attacker-indirect-1'), tally('red', 'defender-indirect-1'),
      tally('blue', 'nobody'), tally('blue', null),
    ])).toEqual([
      { side: 'attacker', unitIndex: 2, ...counts },
      { side: 'attacker', unitIndex: 3, ...counts },
      { side: 'attacker', unitIndex: 1, ...counts },
      { side: 'defender', unitIndex: 0, ...counts },
    ])
  })
})

describe('what a unit takes from its leader\'s growth (M012)', () => {
  const [, lv2, lv3] = BALANCE.UNIT_LEVEL_EXP
  const growing = (combat: CharacterGrowth['combat']): Pick<GameState, 'summons' | 'characters' | 'rulers'> => ({
    summons: {}, rulers: {}, characters: { '015': { cityId: 'P012', factionId: 'carta', growth: { combat, domestic: 0, gains: {} } } },
  })
  const troopsOf = (b: Battle, state: Pick<GameState, 'summons' | 'characters' | 'rulers'>) => battleTroops(b, {}, state).troops({} as never)

  it('gives a unit its leader\'s 兵科 LV as attack and defense, a unit led indirectly the commander\'s in its type', () => {
    const withIndirect: Battle = { ...battle, attacker: { ...battle.attacker, units: [...battle.attacker.units, { knightId: null, unitType: 'infantry', soldiers: 100 }] } }
    const [cavalry, , infantry] = troopsOf(withIndirect, growing({ cavalry: lv2, infantry: lv3 }))
    expect(cavalry.status).toMatchObject({ attackBonus: BALANCE.UNIT_LEVEL_BONUS.cavalry[1].attack })
    expect(cavalry.status!.defenseBonus).toBeUndefined()
    expect(infantry.status).toMatchObject({ attackBonus: 0.1, defenseBonus: 0.1 })
    // Nothing without levels
    expect(troopsOf(battle, growing({}))[0].status!.attackBonus).toBeUndefined()
  })

  it('draws a 魔術師 unit of 魔術師 LV3 as 上級魔術師, fighting as 魔術師', () => {
    const mages: Battle = { ...battle, attacker: { ...battle.attacker, units: [{ knightId: '015', unitType: 'mage', soldiers: 300 }] } }
    expect(troopsOf(mages, growing({ mage: lv3 }))[0]).toMatchObject({ type: 'mage', look: 'wizard' })
    expect(troopsOf(mages, growing({ mage: lv2 }))[0].look).toBeUndefined()
  })

  it('gives a knight\'s own unit their 鼓舞 and 方円・鉄壁, not a unit they lead indirectly', () => {
    const marcus: Battle = {
      ...battle,
      attacker: { ...battle.attacker, commander: '029', knights: ['029'], units: [{ knightId: '029', unitType: 'infantry', soldiers: 300 }, { knightId: null, unitType: 'infantry', soldiers: 100 }] },
    }
    const state = { summons: {}, rulers: { carta: '029' }, characters: { '029': { cityId: 'P012', factionId: 'carta' } } }
    const map = CHARACTER_MAP as Record<string, Character>
    const original = map['029']
    map['029'] = { ...original, traits: ['ironWall'] }
    try {
      const [own, indirect] = troopsOf(marcus, state)
      expect(own.status).toMatchObject({ skills: ['inspire'], guardBonus: BALANCE.TRAIT_GUARD_BONUS.ironWall })
      expect(indirect.status).toMatchObject({ skills: [] })
      expect(indirect.status!.guardBonus).toBeUndefined()
    } finally {
      map['029'] = original
    }
    // Nobody has 鼓舞 who does not meet its condition
    expect(troopsOf(battle, growing({}))[0].status!.skills).toEqual([])
  })
})
