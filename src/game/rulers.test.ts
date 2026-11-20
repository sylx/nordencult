import { describe, expect, it } from 'vitest'
import { CHARACTER_LIST } from '../data/character'
import { FACTION_LIST } from '../data/faction'
import { commandRank, createInitialState, isRuler, leadingKnight, lordChangeProblem, rejoinCity, rulerOf, type GameState } from '.'
import { initialRulers } from './setup'

const FLUEN = 'P012' // カルタ書院, マルクス (029) its head and lord

describe('the heads of the factions (君主)', () => {
  it('start from the character data: each faction its one head, serving it', () => {
    const state = createInitialState()
    const heads = CHARACTER_LIST.filter((c) => c.isPatriarch).map((c) => c.id).sort()
    expect(Object.values(state.rulers).sort()).toEqual(heads)
    for (const { id } of FACTION_LIST) {
      const head = rulerOf(state, id)!
      expect(head, `${id} の君主`).toBeDefined()
      expect(state.characters[head].factionId).toBe(id)
      expect(isRuler(state, head)).toBe(true)
    }
    expect(rulerOf(state, 'carta')).toBe('029')
    expect(rulerOf(state, null)).toBeUndefined()
  })

  it('are made from the characters as they are: one serving nobody is no head', () => {
    const state = createInitialState()
    expect(initialRulers(state.characters)).toEqual(state.rulers)
    const characters = { ...state.characters, '029': { cityId: null, factionId: null, roaming: FLUEN } }
    expect(initialRulers(characters).carta).toBeUndefined()
  })

  it('are read from the state, not the character data: another knight made the head leads and keeps the lordship', () => {
    const state = createInitialState()
    const succeeded: GameState = {
      ...state,
      rulers: { ...state.rulers, carta: '016' },
      cities: { ...state.cities, [FLUEN]: { ...state.cities[FLUEN], assignments: { governor: '016', officers: {} } } },
    }
    expect(isRuler(succeeded, '029')).toBe(false)
    expect(isRuler(succeeded, '016')).toBe(true)
    expect(commandRank(succeeded, '029')).toBe(0)
    expect(commandRank(succeeded, '016')).toBe(1)
    expect(leadingKnight(succeeded, ['029', '016'])).toBe('016')
    expect(lordChangeProblem(succeeded, FLUEN)).toBe('君主のいる都市の領主は交代できません')
    expect(rejoinCity(succeeded, 'carta', FLUEN)).toBe(succeeded.characters['016'].cityId)
  })

  it('a head who left the faction is not its head', () => {
    const state = createInitialState()
    const left: GameState = { ...state, characters: { ...state.characters, '029': { cityId: null, factionId: null, roaming: FLUEN } } }
    expect(rulerOf(left, 'carta')).toBe('029')
    expect(isRuler(left, '029')).toBe(false)
    expect(commandRank(left, '029')).toBe(0)
  })
})
