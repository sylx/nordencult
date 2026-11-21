import { afterEach, describe, expect, it, vi } from 'vitest'
import { CHARACTER_MAP, type Relation } from '../../data/character'
import { addMoveOrder, addPrisonerOrder, collapseFaction, debugImprison, type GameState } from '../../game'
import { executing, playing } from '../../game/testing'
import { executedRuler, executionWarnings, persuaderViews, prisonerView, prisonerViews, successorViews } from './prisonerViews'
import { knightView } from './views'

vi.mock('@norden/battle-runtime', () => ({}))
vi.mock('../../components/CharacterImage', () => ({ CharacterImage: () => null }))

const AMBARIA = 'P004' // レオニス帝国: 013, 046 (its lord), 087
const FLUEN = 'P012' // カルタ書院: 015, 016, 027, 029 (its head and lord)
/** クラリス (015, カルタ書院): cautious, loyal, enigmatic */
const CLARIS = '015'

/** レオニス帝国's turn with クラリス held in アンバリア */
const holdingClaris = () => debugImprison(playing('leonis'), CLARIS, AMBARIA)
/** カルタ書院's turn with the head of レオニス帝国 (039) held in フルーエン */
const holdingHead = (...factions: string[]) => debugImprison(playing(...(factions.length > 0 ? factions : ['carta'])), '039', FLUEN)

/** Relations added to the character data for a test, taken back after it */
const added: { id: string; relations: Relation[] | undefined }[] = []
function relate(id: string, relation: Relation['relation'], other: string) {
  for (const [a, b] of [[id, other], [other, id]]) {
    added.push({ id: a, relations: CHARACTER_MAP[a].relations })
    ;(CHARACTER_MAP[a] as { relations?: Relation[] }).relations = [...CHARACTER_MAP[a].relations ?? [], { relation, characterId: b }]
  }
}
afterEach(() => {
  for (const { id, relations } of added.reverse()) (CHARACTER_MAP[id] as { relations?: Relation[] }).relations = relations
  added.length = 0
})

describe('the prisoner screen', () => {
  it('shows a prisoner: the faction they served, the months held and their personality in short words', () => {
    const view = prisonerView(holdingClaris(), CLARIS)
    expect(view.knight.name).toBe('クラリス・マーレ')
    expect(view.formerFaction?.name).toBe('カルタ書院')
    expect(view.fallen).toBe(false)
    expect(view.months).toBe(1)
    expect(view.personality).toEqual(['慎重・深謀遠慮', '忠義一筋', '不思議'])
    expect(view.rulerTitle).toBeUndefined()
    expect(view.unavailable).toEqual({})
    expect(view.order).toBeUndefined()
    expect(prisonerViews(holdingClaris(), AMBARIA).map((p) => p.knight.id)).toEqual([CLARIS])
  })

  it('shows the head of a faction by their title, who cannot be persuaded, and what executing them brings about', () => {
    const view = prisonerView(holdingHead(), '039')
    expect(view.rulerTitle).toBe('レオニス帝国皇帝')
    expect(view.unavailable).toEqual({ persuade: '君主は登用できません' })
    expect(view.executionWarnings).toEqual(['レオニス帝国は後継者を立てます'])
  })

  it('warns of those close to the prisoner who leave the faction executing them', () => {
    relate('013', 'best_friend', CLARIS)
    expect(executionWarnings(holdingClaris(), CLARIS)).toEqual(['ミレイ・ダウン（クラリス・マーレの親友）が出奔します'])
  })

  it('shows what was ordered for them, and the persuader as persuading', () => {
    const released = addPrisonerOrder(holdingClaris(), { kind: 'release', factionId: 'leonis', prisoner: CLARIS })
    expect(prisonerView(released, CLARIS).order).toEqual({ kind: 'release' })
    expect(knightView(released, CLARIS).subtitle).toContain('解放予約中')
    const persuaded = addPrisonerOrder(holdingClaris(), { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '013' })
    expect(prisonerView(persuaded, CLARIS).order).toEqual({ kind: 'persuade', persuader: 'ミレイ・ダウン' })
    expect(knightView(persuaded, CLARIS).subtitle).toContain('登用予約中')
    expect(knightView(persuaded, '013').subtitle).toContain('クラリス・マーレを説得予約中')
    const sentenced = addPrisonerOrder(holdingClaris(), { kind: 'execute', factionId: 'leonis', prisoner: CLARIS })
    expect(prisonerView(sentenced, CLARIS).order).toEqual({ kind: 'execute' })
    expect(prisonerView(sentenced, CLARIS).unavailable).toMatchObject({ release: '処断を予約しています' })
    expect(knightView(sentenced, CLARIS).subtitle).toContain('処断予約中')
  })

  it('shows the faction a prisoner served after it fell, from the battle they were captured in', () => {
    let state: GameState = holdingClaris()
    state = {
      ...state,
      chronicle: {
        ...state.chronicle,
        battles: [{
          id: 'battle-1', turn: 1, cityId: AMBARIA, attacker: 'carta', defender: 'leonis', winner: 'defender', reason: null, cityCaptured: false,
          units: [{ side: 'attacker', knightId: CLARIS, unitType: 'infantry', soldiers: 500, left: 0, fate: 'retreated', captured: true }],
        }],
      },
    }
    state = collapseFaction(state, 'carta', null, null)
    expect(state.characters[CLARIS].factionId).toBeNull()
    const view = prisonerView(state, CLARIS)
    expect(view.formerFaction?.name).toBe('カルタ書院')
    expect(view.fallen).toBe(true)
  })

  it('offers the knights of the city to persuade them, with what they are to the prisoner and why one cannot', () => {
    relate('087', 'rival', CLARIS)
    const state = addMoveOrder(holdingClaris(), { factionId: 'leonis', from: AMBARIA, to: 'P005', knights: ['046'], troops: 0, supplies: 0, solo: false })
    const views = persuaderViews(state, CLARIS)
    expect(views.map((v) => v.knight.id)).toEqual(['013', '046', '087'])
    expect(views.find((v) => v.knight.id === '087')?.relation).toBe('ライバル')
    expect(views.find((v) => v.knight.id === '013')?.relation).toBeUndefined()
    expect(views.find((v) => v.knight.id === '046')?.unavailableReason).toBe('移動予約中です')
    // Nothing tells how likely it is
    expect(JSON.stringify(views.map(({ relation, unavailableReason }) => ({ relation, unavailableReason })))).not.toMatch(/%|成功|見込み/)
  })
})

describe('choosing the successor', () => {
  it('offers the knights of the faction, with what they were to the head executed', () => {
    const executed = executing(holdingHead('carta', 'leonis'), '039')
    expect(executed.pendingSuccession).toEqual(['leonis'])
    expect(executedRuler(executed, 'leonis')).toBe('039')
    const views = successorViews(executed, 'leonis', '039')
    expect(views.find((v) => v.knight.id === '041')?.relation).toBe('息子')
    expect(views.find((v) => v.knight.id === '017')?.relation).toBeUndefined()
    expect(views.map((v) => v.knight.id)).not.toContain('039')
  })
})
