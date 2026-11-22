import { describe, expect, it } from 'vitest'
import { CHARACTER_MAP, type Character } from '../../data/character'
import {
  abilitiesOf, BALANCE, branchExp, cityOutput, escapeChance, governorBonus, grownAbilities, growthUnitLevel, hasSkill, officerAbility,
  skillsOf, unitAbilities, type CharacterGrowth, type CharacterState, type GameState,
} from '..'
import { playing } from '../testing'

/** The state with a character's state changed */
const withCharacter = (state: GameState, id: string, change: Partial<CharacterState>): GameState => ({
  ...state, characters: { ...state.characters, [id]: { ...state.characters[id], ...change } },
})

const growth = (change: Partial<CharacterGrowth>): CharacterGrowth => ({ combat: {}, domestic: 0, gains: {}, ...change })

/** A character of the data changed for the test only (the data has no 方円・鉄壁 yet) */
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

const MARCUS = '029' // マルクス・カルタ: 政治家, カルタ書院の君主

describe('the abilities a knight works with (abilitiesOf)', () => {
  const state = playing('carta')
  const data = CHARACTER_MAP[MARCUS]

  it('are the data\'s with no growth nor conditions', () => {
    expect(abilitiesOf(state, MARCUS)).toEqual({
      politics: data.politics, intelligence: data.intelligence, leadership: data.leadership, strength: data.strength, charm: data.charm,
    })
    expect(abilitiesOf(state, 'no-such-knight')).toBeUndefined()
  })

  it('add what experience raised', () => {
    const grown = withCharacter(state, MARCUS, { growth: growth({ gains: { leadership: 2, charm: 1 } }) })
    expect(abilitiesOf(grown, MARCUS)).toMatchObject({ leadership: data.leadership + 2, charm: data.charm + 1, politics: data.politics })
  })

  it('are lowered by 負傷 (統率 -10%, 武力・知力 -20%) and 病気 (all -20%), both multiplied together, rounded down', () => {
    const injured = withCharacter(state, MARCUS, { conditions: { injured: { until: 4 } } })
    expect(abilitiesOf(injured, MARCUS)).toEqual({
      politics: data.politics,
      intelligence: Math.floor(data.intelligence * 0.8),
      leadership: Math.floor(data.leadership * 0.9),
      strength: Math.floor(data.strength * 0.8),
      charm: data.charm,
    })
    const both = withCharacter(state, MARCUS, { conditions: { injured: { until: 4 }, sick: { until: 4 } }, growth: growth({ gains: { leadership: 3 } }) })
    expect(abilitiesOf(both, MARCUS)).toMatchObject({
      politics: Math.floor(data.politics * 0.8),
      leadership: Math.floor((data.leadership + 3) * 0.9 * 0.8),
    })
    // What they grew to stays apart from what the conditions lower
    expect(grownAbilities(both, MARCUS)?.leadership).toBe(data.leadership + 3)
  })

  it('are a summoned unit\'s own', () => {
    const summoned: GameState = {
      ...state,
      summons: { 'summon-1': { templateId: '991', relicId: 'x', name: 'ドラゴン', unitType: 'dragon', leadership: 70, strength: 80, intelligence: 60, hp: 500, maxHp: 500 } },
    }
    expect(abilitiesOf(summoned, 'summon-1')).toMatchObject({ leadership: 70, strength: 80, intelligence: 60, politics: BALANCE.SUMMON_FIXED_ABILITY })
  })

  it('are what a unit fights with, the officers work with and the governor brings', () => {
    const injured = withCharacter(state, MARCUS, { conditions: { injured: { until: 4 } } })
    const { leadership, strength, intelligence } = abilitiesOf(injured, MARCUS)!
    expect(unitAbilities(injured, MARCUS, null)).toEqual({ leadership, strength, intelligence })
    expect(unitAbilities(injured, null, MARCUS)?.leadership).toBe(Math.floor(leadership * 0.5))
    expect(officerAbility(injured, MARCUS, 'research')).toBe(intelligence)
    expect(officerAbility(injured, MARCUS, 'research')).toBeLessThan(officerAbility(state, MARCUS, 'research'))

    const sick = withCharacter(state, MARCUS, { conditions: { sick: { until: 4 } } })
    expect(governorBonus(sick, MARCUS).market).toBeLessThan(governorBonus(state, MARCUS).market)
    const lordCity = Object.keys(state.cities).find((id) => state.cities[id].assignments.governor === MARCUS)!
    expect(cityOutput(sick, lordCity).market).toBeLessThanOrEqual(cityOutput(state, lordCity).market)
    expect(cityOutput(sick, lordCity).governor).toEqual(governorBonus(sick, MARCUS))
  })

  it('make a prisoner of higher 武力・知力 likelier to escape', () => {
    const prisonerId = Object.keys(state.characters).find((id) => state.characters[id].prisoner && state.characters[id].factionId)
    if (!prisonerId) return
    const grown = withCharacter(state, prisonerId, { growth: growth({ gains: { strength: 10, intelligence: 10 } }) })
    expect(escapeChance(grown, prisonerId)).toBeGreaterThan(escapeChance(state, prisonerId))
  })
})

describe('兵科 LV and the branches\' experience', () => {
  const state = playing('carta')

  it('reach LV 1, 2, 3 at each of UNIT_LEVEL_EXP of the unit type\'s experience alone', () => {
    const [lv1, lv2, lv3] = BALANCE.UNIT_LEVEL_EXP
    const at = (exp: number) => growthUnitLevel(withCharacter(state, MARCUS, { growth: growth({ combat: { cavalry: exp, infantry: lv3 } }) }), MARCUS, 'cavalry')
    expect([at(0), at(lv1 - 1), at(lv1), at(lv2 - 1), at(lv2), at(lv3), at(lv3 * 10)]).toEqual([0, 0, 1, 1, 2, 3, 3])
    expect(growthUnitLevel(state, MARCUS, 'cavalry')).toBe(0)
    // ランツクネヒト and the monsters have no levels
    expect(growthUnitLevel(withCharacter(state, MARCUS, { growth: growth({ combat: { infantry: lv3 } }) }), MARCUS, 'landsknecht')).toBe(0)
  })

  it('are 武芸 the five unit types\' together, 魔術 魔術師\'s, 内政 the domestic experience, never mixed', () => {
    const g = growth({ combat: { cavalry: 100, infantry: 20, archer: 3, rifleman: 4, artillery: 5, mage: 70 }, domestic: 50 })
    expect(branchExp(g, 'martial')).toBe(132)
    expect(branchExp(g, 'arcane')).toBe(70)
    expect(branchExp(g, 'domestic')).toBe(50)
    expect(branchExp(undefined, 'martial')).toBe(0)
  })
})

describe('the abilities of the battle (hasSkill)', () => {
  const state = playing('carta')

  it('give 鼓舞 to a 政治家 of 政治 80 or more and a 君主 of 政治 70 or more', () => {
    const bernd = '132' // ベルント・フレーサー: 政治家, 政治 78
    expect(CHARACTER_MAP[bernd].politics).toBe(78)
    expect(hasSkill(state, bernd, 'inspire')).toBe(false)
    expect(hasSkill(withCharacter(state, bernd, { growth: growth({ gains: { politics: 2 } }) }), bernd, 'inspire')).toBe(true)
    // 病気 does not take it away: the 政治 grown counts, not lowered
    const sick = withCharacter(state, bernd, { growth: growth({ gains: { politics: 2 } }), conditions: { sick: { until: 9 } } })
    expect(hasSkill(sick, bernd, 'inspire')).toBe(true)

    expect(hasSkill(state, MARCUS, 'inspire')).toBe(true)
    // A 君主 of 政治 70..79 who is no 政治家 (アウレリオ・ロザリア: 騎士, 政治 74)
    const aurelio = '070'
    expect(CHARACTER_MAP[aurelio].politics).toBe(74)
    expect(hasSkill(state, aurelio, 'inspire')).toBe(true)
    // Not the 君主 any more: no 鼓舞
    const factionId = state.characters[aurelio].factionId!
    expect(hasSkill({ ...state, rulers: { ...state.rulers, [factionId]: 'someone-else' } }, aurelio, 'inspire')).toBe(false)
  })

  it('give 方円・鉄壁 from the data, 鉄壁 alone when it gives both', () => {
    expect(skillsOf(state, '132')).toEqual([])
    withData('132', { traits: ['formation'] }, () => expect(skillsOf(state, '132')).toEqual(['formation']))
    withData('132', { traits: ['formation', 'ironWall'] }, () => expect(skillsOf(state, '132')).toEqual(['ironWall']))
    expect(skillsOf(state, MARCUS)).toEqual(['inspire'])
  })
})
