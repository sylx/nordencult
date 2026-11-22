import { describe, expect, it } from 'vitest'
import { addOrder, endFactionTurn, resolveBattle, startNextBattle, type BattleTally, type GameState, type KnightMerit } from '../../game'
import { playing, stocked } from '../../game/testing'
import { meritNotices, playerMerits } from './merits'

const merit = (change: Partial<KnightMerit>): KnightMerit =>
  ({ characterId: '016', side: 'attacker', merit: 0, combatExp: {}, gains: {}, levelUps: [], injured: false, newSkills: [], ...change })

/** カルタ書院 (the player) attacks アンバリア with エルヴィン (016) and クラリス (015), decided with these tallies */
function fought(winner: 'attacker' | 'defender', tallies: (state: GameState) => BattleTally[]): GameState {
  let state = addOrder(stocked(playing('carta')), { factionId: 'carta', from: 'P012', to: 'P004', commander: '016', knights: ['016', '015'] })
  while (state.phase === 'strategy') state = endFactionTurn(state)
  state = startNextBattle(state)
  const battle = state.march!.current!
  return resolveBattle(state, battle.id, winner, [], 'eliminated', [], () => 0.9, undefined, tallies(state))
}

const attacks = (state: GameState, knightId: string, attacks: number): BattleTally =>
  ({ side: 'attacker', unitIndex: state.march!.current!.attacker.units.findIndex((u) => u.knightId === knightId), attacks, attacked: 0, kills: 0 })

describe('the battle result\'s 勲功', () => {
  it('tells what grew, the levels reached, 鼓舞 learned and an injury, in that order', () => {
    expect(meritNotices(merit({
      gains: { strength: 1, leadership: 2 }, levelUps: [{ unitType: 'cavalry', level: 2 }], newSkills: ['inspire'], injured: true,
    }))).toEqual([
      { text: '統率 +2', kind: 'gain' }, { text: '武力 +1', kind: 'gain' }, { text: '騎兵 LV2', kind: 'level' },
      { text: '鼓舞を習得', kind: 'skill' }, { text: '負傷', kind: 'injury' },
    ])
    expect(meritNotices(merit({}))).toEqual([])
  })

  it('lists the player\'s knights by their 勲功, 勲功第一〜第三 when they won, none of the enemy', () => {
    const won = fought('attacker', (s) => [attacks(s, '015', 3), attacks(s, '016', 1)])
    const merits = playerMerits(won, won.lastBattle!)
    expect(merits.map((m) => [m.characterId, m.rank])).toEqual([['015', 1], ['016', 2]])
    expect(merits.every((m) => m.side === 'attacker')).toBe(true)
    // Lost: in the same order, unranked
    const lost = fought('defender', (s) => [attacks(s, '015', 3), attacks(s, '016', 1)])
    expect(playerMerits(lost, lost.lastBattle!).map((m) => [m.characterId, m.rank])).toEqual([['015', undefined], ['016', undefined]])
  })

  it('shows nobody of a battle the player\'s factions were not in', () => {
    const won = fought('attacker', (s) => [attacks(s, '015', 3)])
    const watched = { ...won, playerFactions: ['nordis'] }
    expect(playerMerits(watched, won.lastBattle!)).toEqual([])
  })

  it('lists the knights of a battle before M012 in the order of the units, nothing grown', () => {
    const won = fought('attacker', () => [])
    const old = { ...won.lastBattle!, merits: undefined }
    expect(playerMerits(won, old).map((m) => [m.characterId, m.rank, meritNotices(m)])).toEqual([['016', undefined, []], ['015', undefined, []]])
  })
})
