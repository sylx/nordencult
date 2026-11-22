import { describe, expect, it } from 'vitest'
import { CHARACTER_MAP } from '../../data/character'
import { afflict, appointSuccessor, assign, BALANCE, growthMultiplier, runEconomy, type CharacterGrowth, type GameState, type KnightGrew, type KnightRecovered } from '..'
import { playing } from '../testing'

const FLUEN = 'P012'

const withGrowth = (state: GameState, id: string, growth: CharacterGrowth): GameState =>
  ({ ...state, characters: { ...state.characters, [id]: { ...state.characters[id], growth } } })

describe('the knights\' month (runGrowth, in the economy run)', () => {
  const state = playing('carta')
  const lord = state.cities[FLUEN].assignments.governor!

  it('gives every lord and officer DOMESTIC_EXP_PER_MONTH × their 成長度\'s multiplier of domestic experience, nothing to the combat', () => {
    const officer = Object.keys(state.characters).find((id) => state.characters[id].cityId === FLUEN && id !== lord && !CHARACTER_MAP[id]?.mercenaryInfo
      && !state.characters[id].prisoner)!
    const working = assign(state, FLUEN, officer, 'commerce')
    const after = runEconomy(working, 2, () => 0.5)
    expect(after.characters[lord].growth).toEqual({ combat: {}, domestic: BALANCE.DOMESTIC_EXP_PER_MONTH * growthMultiplier(lord), gains: {} })
    expect(after.characters[officer].growth?.domestic).toBe(BALANCE.DOMESTIC_EXP_PER_MONTH * growthMultiplier(officer))
    // Nobody else gains any
    const idle = Object.keys(state.characters).find((id) => state.characters[id].factionId === 'carta' && id !== lord && id !== officer
      && !Object.values(state.cities).some((c) => c.assignments.governor === id || Object.values(c.assignments.officers).flat().includes(id)))!
    expect(after.characters[idle].growth).toBeUndefined()
  })

  it('raises 政治・魅力 by GAIN_STEP of it: 成長度 3, about +1〜+2 in 12 months', () => {
    expect(BALANCE.DOMESTIC_EXP_PER_MONTH * BALANCE.GROWTH_RATES[3] * 12 / BALANCE.GAIN_STEP).toBeGreaterThanOrEqual(1)
    expect(BALANCE.DOMESTIC_EXP_PER_MONTH * BALANCE.GROWTH_RATES[3] * 12 / BALANCE.GAIN_STEP).toBeLessThan(3)
    const near = withGrowth(state, lord, { combat: {}, domestic: BALANCE.GAIN_STEP - 1, gains: {} })
    const after = runEconomy(near, 2, () => 0.9)
    expect(after.characters[lord].growth?.gains).toEqual({ politics: 1 })
    // カルタ書院 is the player's: told at the start of its strategy phase
    const told = after.events.find((e): e is KnightGrew => e.kind === 'knightGrew')
    expect(told).toMatchObject({ factionId: 'carta', turn: 2, knights: [{ characterId: lord, gains: { politics: 1 } }] })
  })

  it('tells nothing of a faction the player does not play, though its knights grow alike', () => {
    const cpu = playing('leonis')
    const near = withGrowth(cpu, lord, { combat: {}, domestic: BALANCE.GAIN_STEP - 1, gains: {} })
    const after = runEconomy(near, 2, () => 0.9)
    expect(after.characters[lord].growth?.gains).toEqual({ politics: 1 })
    expect(after.events.some((e) => e.kind === 'knightGrew')).toBe(false)
  })

  it('heals 負傷・病気 as the economy run of the turn they are due comes, and tells the player', () => {
    const id = lord
    const injured = afflict(afflict(state, id, 'injured'), id, 'sick', 2)
    expect(injured.characters[id].conditions).toEqual({ injured: { until: 1 + BALANCE.INJURY_MONTHS }, sick: { until: 3 } })
    const month2 = runEconomy(injured, 2)
    expect(month2.characters[id].conditions).toEqual(injured.characters[id].conditions)
    const month3 = runEconomy({ ...month2, turn: 3 }, 3)
    expect(month3.characters[id].conditions).toEqual({ injured: { until: 4 } })
    expect(month3.events.find((e): e is KnightRecovered => e.kind === 'knightRecovered')).toMatchObject({ knights: [{ characterId: id, conditions: ['sick'] }] })
    const month4 = runEconomy({ ...month3, turn: 4 }, 4)
    expect(month4.characters[id].conditions).toBeUndefined()
  })
})

describe('鼓舞 by becoming 君主', () => {
  it('tells the player\'s faction when its new 君主 gains 鼓舞 by it, nothing when they do not gain it', () => {
    const state = playing('carta')
    const rulers = Object.fromEntries(Object.entries(state.rulers).filter(([id]) => id !== 'carta'))
    const headless: GameState = { ...state, rulers, pendingSuccession: ['carta'] }
    const georg = '067' // 騎士, 政治 78: 鼓舞 as 君主 only
    expect(CHARACTER_MAP[georg].politics).toBeGreaterThanOrEqual(BALANCE.INSPIRE_RULER_POLITICS)
    const appointed = appointSuccessor(headless, 'carta', georg)
    expect(appointed.events.at(-1)).toMatchObject({ kind: 'knightGrew', factionId: 'carta', knights: [{ characterId: georg, gains: {}, newSkills: ['inspire'] }] })
    // エルヴィン (016) has 政治 65: no 鼓舞, nothing told
    expect(appointSuccessor(headless, 'carta', '016').events).toEqual(headless.events)
  })
})
