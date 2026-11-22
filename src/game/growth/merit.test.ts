import { describe, expect, it } from 'vitest'
import { CHARACTER_MAP, type Character } from '../../data/character'
import {
  abilitiesOf, addExperience, addOrder, BALANCE, battlesOf, endFactionTurn, growthUnitLevel, grownAbilities, hasSkill, knightMerits,
  meritOf, recordMerits, resolveBattle, startNextBattle, type ArmyUnit, type BattleTally, type CharacterGrowth, type GameState, type MeritUnit,
} from '..'
import { playing, stocked } from '../testing'

const FLUEN = 'P012'
const AMBARIA = 'P004'
const ERWIN = '016' // 騎士, 成長度 3 (the default)
const CLARISSE = '015' // 学者, 成長度 4

const { MERIT_ATTACK, MERIT_ATTACKED, MERIT_KILL, GAIN_STEP, GROWTH_RATES, UNIT_LEVEL_EXP } = BALANCE

/** カルタ書院 attacks アンバリア: エルヴィン (016) leading, クラリス (015) with them; the battle under way */
function fighting(knights = [ERWIN, CLARISSE], units?: readonly ArmyUnit[]): GameState {
  let state = addOrder(stocked(playing('carta')), { factionId: 'carta', from: FLUEN, to: AMBARIA, commander: knights[0], knights, ...(units && { units }) })
  while (state.phase === 'strategy') state = endFactionTurn(state)
  return startNextBattle(state)
}

const battleOf = (state: GameState) => state.march!.current!

/** The tally of a knight's unit */
const tallyOf = (state: GameState, knightId: string | null, counts: Partial<BattleTally>, nth = 0): BattleTally => {
  const units = battleOf(state).attacker.units
  const unitIndex = units.map((u, i) => (u.knightId === knightId ? i : -1)).filter((i) => i >= 0)[nth]
  return { side: 'attacker', unitIndex, attacks: 0, attacked: 0, kills: 0, ...counts }
}

const growth = (change: Partial<CharacterGrowth>): CharacterGrowth => ({ combat: {}, domestic: 0, gains: {}, ...change })
const withGrowth = (state: GameState, id: string, g: CharacterGrowth): GameState =>
  ({ ...state, characters: { ...state.characters, [id]: { ...state.characters[id], growth: g } } })

/** A character of the data changed for the test only */
function withData<T>(id: string, change: Partial<Character>, test: () => T): T {
  const map = CHARACTER_MAP as Record<string, Character>
  const original = map[id]
  map[id] = { ...original, ...change }
  try {
    return test()
  } finally {
    map[id] = original
  }
}

describe('勲功', () => {
  it('is MERIT_ATTACK an attack, MERIT_ATTACKED each time attacked, MERIT_KILL an enemy unit wiped out', () => {
    expect(meritOf({ attacks: 3, attacked: 2, kills: 1 })).toBe(3 * MERIT_ATTACK + 2 * MERIT_ATTACKED + MERIT_KILL)
  })

  it('orders the knights by it (ties: the commander, then the units), the commander with half of each unit they led indirectly', () => {
    const units: MeritUnit[] = [
      { side: 'attacker', knightId: 'a', unitType: 'cavalry', merit: 6 },
      { side: 'attacker', knightId: 'b', unitType: 'infantry', merit: 10 },
      { side: 'attacker', knightId: null, unitType: 'archer', merit: 9 },
      { side: 'attacker', knightId: 'c', unitType: 'infantry', merit: 11 },
      { side: 'attacker', knightId: 'd', unitType: 'infantry', merit: 0 },
      { side: 'attacker', knightId: 'e', unitType: 'infantry', merit: 1 },
      { side: 'defender', knightId: 'x', unitType: 'infantry', merit: 30 },
    ]
    const merits = knightMerits(units, { attacker: 'a', defender: 'x' }, 'attacker')
    // a: 6 + round(9 / 2) = 11, level with c, and the commander goes first
    expect(merits.map((m) => [m.characterId, m.merit, m.rank])).toEqual([
      ['x', 30, undefined], ['a', 11, 1], ['c', 11, 2], ['b', 10, 3], ['e', 1, undefined], ['d', 0, undefined],
    ])
    expect(merits.find((m) => m.characterId === 'a')?.sources).toEqual([
      { unitType: 'cavalry', merit: 6, indirect: false }, { unitType: 'archer', merit: 5, indirect: true },
    ])
    // Nobody of the side that lost is ranked, nor anyone of merit 0
    const lost = knightMerits(units, { attacker: 'a', defender: 'x' }, 'defender')
    expect(lost.filter((m) => m.rank).map((m) => m.characterId)).toEqual(['x'])
  })
})

describe('experience', () => {
  const state = playing('carta')

  it('raises one of the branch\'s pair each GAIN_STEP (a coin\'s toss), up to ABILITY_MAX, and 知力 alone for 魔術', () => {
    const data = CHARACTER_MAP[ERWIN]
    // Below 0.5 the second of the pair (武力), from 0.5 the first (統率)
    const { state: twice, result } = addExperience(state, ERWIN, { combat: { cavalry: GAIN_STEP * 2 } }, (() => { const rolls = [0.1, 0.9]; return () => rolls.shift()! })())
    expect(result.gains).toEqual({ strength: 1, leadership: 1 })
    expect(twice.characters[ERWIN].growth).toEqual(growth({ combat: { cavalry: GAIN_STEP * 2 }, gains: { strength: 1, leadership: 1 } }))
    expect(abilitiesOf(twice, ERWIN)).toMatchObject({ leadership: data.leadership + 1, strength: data.strength + 1 })
    // Counted across what they had: 1 short of a step, then 1 more
    const short = addExperience(state, ERWIN, { combat: { infantry: GAIN_STEP - 1 } }, () => 0)
    expect(short.result.gains).toEqual({})
    expect(addExperience(short.state, ERWIN, { combat: { archer: 1 } }, () => 0).result.gains).toEqual({ strength: 1 })
    // 魔術 raises 知力 only, the domestic 政治・魅力
    expect(addExperience(state, ERWIN, { combat: { mage: GAIN_STEP } }, () => 0).result.gains).toEqual({ intelligence: 1 })
    expect(addExperience(state, ERWIN, { domestic: GAIN_STEP }, () => 0.9).result.gains).toEqual({ politics: 1 })
  })

  it('raises the other of the pair once one is at ABILITY_MAX, neither once both are', () => {
    const capped = withGrowth(state, ERWIN, growth({ gains: { strength: 100 - CHARACTER_MAP[ERWIN].strength } }))
    expect(addExperience(capped, ERWIN, { combat: { cavalry: GAIN_STEP } }, () => 0).result.gains).toEqual({ leadership: 1 })
    const both = withGrowth(state, ERWIN, growth({ gains: { strength: 100 - CHARACTER_MAP[ERWIN].strength, leadership: 100 - CHARACTER_MAP[ERWIN].leadership } }))
    const none = addExperience(both, ERWIN, { combat: { cavalry: GAIN_STEP } }, () => 0)
    expect(none.result.gains).toEqual({})
    expect(grownAbilities(none.state, ERWIN)).toMatchObject({ strength: 100, leadership: 100 })
  })

  it('reaches 兵科 LV 1, 2, 3 by the unit type\'s own experience', () => {
    const [lv1, lv2, lv3] = UNIT_LEVEL_EXP
    const first = addExperience(state, ERWIN, { combat: { cavalry: lv1, infantry: lv1 - 1 } }, () => 0)
    expect(first.result.levelUps).toEqual([{ unitType: 'cavalry', level: 1 }])
    const jump = addExperience(first.state, ERWIN, { combat: { cavalry: lv3 - lv1 } }, () => 0)
    expect(jump.result.levelUps).toEqual([{ unitType: 'cavalry', level: 3 }])
    expect(growthUnitLevel(jump.state, ERWIN, 'cavalry')).toBe(3)
    expect(lv2).toBeLessThan(lv3)
  })

  it('tells of 鼓舞 when their 政治 grows to it', () => {
    const bernd = '132' // 政治家, 政治 78
    const near = withGrowth(state, bernd, growth({ gains: { politics: 1 }, domestic: GAIN_STEP - 1 }))
    expect(hasSkill(near, bernd, 'inspire')).toBe(false)
    const { result } = addExperience(near, bernd, { domestic: 1 }, () => 0.9)
    expect(result).toMatchObject({ gains: { politics: 1 }, newSkills: ['inspire'] })
  })

  it('is never gained by a mercenary nor a summoned unit', () => {
    const mercenary = Object.keys(state.characters).find((id) => CHARACTER_MAP[id]?.mercenaryInfo)!
    expect(addExperience(state, mercenary, { combat: { infantry: 5000 } }).state).toBe(state)
  })
})

describe('after a battle', () => {
  it('gives each knight merit × their 成長度\'s multiplier of combat experience in the unit type they led', () => {
    const marching = fighting()
    const units = battleOf(marching).attacker.units
    const erwinType = units.find((u) => u.knightId === ERWIN)!.unitType
    const clarisseType = units.find((u) => u.knightId === CLARISSE)!.unitType
    const tallies = [tallyOf(marching, ERWIN, { attacks: 2, attacked: 1 }), tallyOf(marching, CLARISSE, { attacks: 1, kills: 2 })]
    const state = resolveBattle(marching, battleOf(marching).id, 'attacker', [], 'eliminated', [], () => 0.9, undefined, tallies)
    const erwin = 2 * MERIT_ATTACK + MERIT_ATTACKED
    const clarisse = MERIT_ATTACK + 2 * MERIT_KILL
    expect(state.lastBattle?.tallies).toEqual(tallies)
    const merits = state.lastBattle!.merits!.filter((m) => m.side === 'attacker')
    expect(merits.map((m) => [m.characterId, m.merit, m.rank])).toEqual(
      (clarisse > erwin ? [[CLARISSE, clarisse, 1], [ERWIN, erwin, 2]] : [[ERWIN, erwin, 1], [CLARISSE, clarisse, 2]]),
    )
    expect(merits.find((m) => m.characterId === ERWIN)?.combatExp).toEqual({ [erwinType]: erwin * GROWTH_RATES[3] })
    expect(merits.find((m) => m.characterId === CLARISSE)?.combatExp).toEqual({ [clarisseType]: clarisse * GROWTH_RATES[4] })
    expect(state.characters[ERWIN].growth?.combat).toEqual({ [erwinType]: erwin * GROWTH_RATES[3] })
    // The chronicle keeps each unit's merit and 勲功第一〜第三
    const record = battlesOf(state, ERWIN).at(-1)!.battle
    expect(record.meritRanks).toEqual(merits.filter((m) => m.rank).map((m) => m.characterId))
    expect(record.units.find((u) => u.knightId === ERWIN)?.merit).toBe(erwin)
    expect(recordMerits(record).filter((m) => m.side === 'attacker').map((m) => [m.characterId, m.merit, m.rank])).toEqual(merits.map((m) => [m.characterId, m.merit, m.rank]))
  })

  it('grows a knight of a higher 成長度 faster from the same merit', () => {
    const marching = fighting()
    const tallies = [tallyOf(marching, ERWIN, { attacks: 5 })]
    const run = () => resolveBattle(marching, battleOf(marching).id, 'defender', [], 'eliminated', [], () => 0.9, undefined, tallies)
    const exp = (state: GameState) => Object.values(state.characters[ERWIN].growth!.combat).reduce((a, b) => a + (b ?? 0), 0)
    const slow = withData(ERWIN, { growthRate: 1 }, run)
    const fast = withData(ERWIN, { growthRate: 5 }, run)
    expect(exp(slow)).toBe(5 * MERIT_ATTACK * GROWTH_RATES[1])
    expect(exp(fast)).toBe(5 * MERIT_ATTACK * GROWTH_RATES[5])
    // The side that lost gets no 勲功第一〜第三, but its knights grow all the same
    expect(slow.lastBattle!.merits!.some((m) => m.rank)).toBe(false)
  })

  it('gives the commander half of a unit led indirectly, in that unit\'s type', () => {
    const marching = fighting([ERWIN], [{ knightId: ERWIN, unitType: 'cavalry', soldiers: 100 }, { knightId: null, unitType: 'archer', soldiers: 100 }])
    const units = battleOf(marching).attacker.units
    const indirect = units.findIndex((u) => u.knightId === null)
    expect(indirect, 'a unit led indirectly').toBeGreaterThanOrEqual(0)
    const tallies: BattleTally[] = [{ side: 'attacker', unitIndex: indirect, attacks: 3, attacked: 0, kills: 0 }]
    const state = resolveBattle(marching, battleOf(marching).id, 'attacker', [], 'eliminated', [], () => 0.9, undefined, tallies)
    const merit = Math.round(3 * MERIT_ATTACK * BALANCE.INDIRECT_MERIT_RATE)
    expect(state.lastBattle!.merits!.find((m) => m.characterId === ERWIN)).toMatchObject({
      merit, combatExp: { [units[indirect].unitType]: merit * GROWTH_RATES[3] },
    })
  })

  it('gives nothing decided without fighting it out (no tallies)', () => {
    const marching = fighting()
    const state = resolveBattle(marching, battleOf(marching).id, 'attacker')
    expect(state.characters[ERWIN].growth).toBeUndefined()
    expect(state.lastBattle!.merits!.every((m) => m.merit === 0 && !m.rank)).toBe(true)
  })

  it('injures a knight whose unit was wiped out at INJURY_CHANCE, for INJURY_MONTHS', () => {
    const marching = fighting()
    const wipeouts = [{ side: 'attacker' as const, knightId: CLARISSE, captured: false, to: FLUEN }]
    const roll = (injury: number) => {
      // The rolls of the battle before the injury's are those of no lord to appoint: the injury is the only roll here
      return resolveBattle(marching, battleOf(marching).id, 'attacker', [], 'eliminated', wipeouts, () => injury)
    }
    const injured = roll(BALANCE.INJURY_CHANCE - 0.01)
    expect(injured.characters[CLARISSE].conditions).toEqual({ injured: { until: marching.turn + BALANCE.INJURY_MONTHS } })
    expect(injured.lastBattle!.merits!.find((m) => m.characterId === CLARISSE)?.injured).toBe(true)
    const { leadership, strength, intelligence } = CHARACTER_MAP[CLARISSE]
    expect(abilitiesOf(injured, CLARISSE)).toMatchObject({
      leadership: Math.floor(leadership * 0.9), strength: Math.floor(strength * 0.8), intelligence: Math.floor(intelligence * 0.8),
    })
    const well = roll(BALANCE.INJURY_CHANCE)
    expect(well.characters[CLARISSE].conditions).toBeUndefined()
    expect(well.lastBattle!.merits!.find((m) => m.characterId === CLARISSE)?.injured).toBe(false)
  })
})
