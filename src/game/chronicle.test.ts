import { describe, expect, it } from 'vitest'
import {
  addOrder, battlesOf, cityEvents, cityRecords, createInitialState, endFactionTurn, resolveBattle, startNextBattle,
  type BattleRetreat, type BattleSurvivor, type BattleWipeout, type GameState,
} from '.'
import { playing } from './testing'

// カルタ書院 invades アンバリア (P004, レオニス帝国) from フルーエン (P012), as game.test.ts does
const FLUEN = 'P012'
const AMBARIA = 'P004'
const VERSTA = 'P005'

function marching(): GameState {
  let state = addOrder(playing('carta'), { factionId: 'carta', from: FLUEN, to: AMBARIA, commander: '015', knights: ['015', '016'] })
  while (state.phase === 'strategy') state = endFactionTurn(state)
  return startNextBattle(state)
}

describe('the chronicle', () => {
  it('starts with each city\'s numbers of turn 1 and no battle', () => {
    const state = createInitialState()
    expect(state.chronicle.battles).toEqual([])
    expect(cityRecords(state, FLUEN)).toEqual([expect.objectContaining({ turn: 1, population: state.cities[FLUEN].population })])
    expect(cityEvents(state, FLUEN)).toEqual([])
  })

  it('goes through JSON as it is', () => {
    const state = resolveBattle(marching(), marching().march!.current!.id, 'attacker')
    expect(JSON.parse(JSON.stringify(state.chronicle))).toEqual(state.chronicle)
  })

  it('keeps each battle: its units with the soldiers they started and left with, and how they left', () => {
    const battle = marching()
    const { attacker, defender, id } = battle.march!.current!
    const led = defender.units.find((u) => u.knightId !== null)!
    const retreats: BattleRetreat[] = [{ side: 'attacker', knightId: '016', to: FLUEN, captured: false, soldiers: 12 }]
    const wipeouts: BattleWipeout[] = [{ side: 'defender', knightId: led.knightId, captured: true, to: null }]
    const survivors: BattleSurvivor[] = [
      { side: 'attacker', knightId: '015', soldiers: 34 },
      ...defender.units.filter((u) => u !== led).map((u): BattleSurvivor => ({ side: 'defender', knightId: u.knightId, soldiers: 5 })),
    ]
    const state = resolveBattle(battle, id, 'attacker', retreats, 'stronghold', wipeouts, () => 0, survivors)
    const [record] = state.chronicle.battles
    expect(state.chronicle.battles).toHaveLength(1)
    expect(record).toMatchObject({
      id, turn: 1, cityId: AMBARIA, attacker: 'carta', defender: 'leonis', winner: 'attacker', reason: 'stronghold', cityCaptured: true,
    })
    expect(record.units).toHaveLength(attacker.units.length + defender.units.length)
    const unit = (knightId: string) => record.units.find((u) => u.knightId === knightId)!
    const started = (knightId: string) => attacker.units.find((u) => u.knightId === knightId)!.soldiers
    expect(unit('015')).toEqual({ side: 'attacker', knightId: '015', commander: true, unitType: unit('015').unitType, soldiers: started('015'), left: 34, fate: 'survived' })
    expect(unit('016')).toMatchObject({ side: 'attacker', soldiers: started('016'), left: 12, fate: 'retreated' })
    expect(unit('016').commander).toBeUndefined()
    // Captured by the side that won: a prisoner
    expect(unit(led.knightId!)).toMatchObject({ side: 'defender', soldiers: led.soldiers, left: 0, fate: 'wipedOut', captured: true })
    expect(record.units.filter((u) => u.side === 'defender' && u !== unit(led.knightId!)).every((u) => u.fate === 'survived' && u.left === 5)).toBe(true)
    expect(cityEvents(state, AMBARIA)).toEqual([{ turn: 1, kind: 'captured', from: 'leonis', by: 'carta' }])
  })

  it('a battle decided without fighting it out leaves every unit as it started, and a city held is not taken', () => {
    const battle = marching()
    const state = resolveBattle(battle, battle.march!.current!.id, 'defender')
    const [record] = state.chronicle.battles
    expect(record).toMatchObject({ winner: 'defender', reason: null, cityCaptured: false })
    expect(record.units.every((u) => u.fate === 'survived' && u.left === u.soldiers && !u.captured)).toBe(true)
    expect(cityEvents(state, AMBARIA)).toEqual([])
  })

  it('a knight captured retreating by the side that lost is no prisoner', () => {
    const battle = marching()
    const retreats: BattleRetreat[] = [{ side: 'attacker', knightId: '016', to: FLUEN, captured: true }]
    const won = resolveBattle(battle, battle.march!.current!.id, 'attacker', retreats)
    expect(won.chronicle.battles[0].units.find((u) => u.knightId === '016')).toMatchObject({ fate: 'retreated', left: 0 })
    expect(won.chronicle.battles[0].units.find((u) => u.knightId === '016')?.captured).toBeUndefined()
    const lost = resolveBattle(battle, battle.march!.current!.id, 'defender', retreats)
    expect(lost.chronicle.battles[0].units.find((u) => u.knightId === '016')).toMatchObject({ fate: 'retreated', left: 0, captured: true })
  })

  it('tells the battles a knight was in, oldest first', () => {
    const battle = marching()
    const state = resolveBattle(battle, battle.march!.current!.id, 'defender', [{ side: 'attacker', knightId: '016', to: FLUEN, captured: false }])
    expect(battlesOf(state, '016')).toEqual([{ battle: state.chronicle.battles[0], unit: expect.objectContaining({ knightId: '016', fate: 'retreated' }) }])
    expect(battlesOf(state, '029')).toEqual([])
    expect(battlesOf(state, VERSTA)).toEqual([])
  })
})
