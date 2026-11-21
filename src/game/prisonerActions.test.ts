import { afterEach, describe, expect, it } from 'vitest'
import { CHARACTER_MAP, type Relation } from '../data/character'
import {
  addMoveOrder, addOrder, addPrisonerOrder, appointSuccessor, assign, availablePrisoners, awayReason, cancelPrisonerOrder, carryOutPrisonerOrder, chooseSuccessor, citiesOf,
  debugExecute, debugImprison, debugSetPrisonerMonths, endFactionTurn, endFactionTurnProblem, engagementOf, escapeChance, executionDeserters, executionGrudges, GameRuleError, governorOf, invasionTargets, isRuler, moveOrderProblem, orderProblem, persuadeChance, persuadeFactors,
  persuaderProblem, persuaders, prisonerActionProblem, prisonerMonths, prisonerOrderStands, prisonerRecords, prisonersIn, relicsOf, rulerOf, runPrisonerOrders,
  createInitialState, settleSuccessions, startNextBattle, successorCandidates, successorProblem, wanderer, type GameState,
} from '.'
import { executing, playing } from './testing'

const AMBARIA = 'P004' // レオニス帝国: 013, 046 (its lord), 087
const FLUEN = 'P012' // カルタ書院: 015, 016, 027, 029 (its head and lord)
const RAVEN = 'P026' // カルタ書院: 061, 067 (its lord), 111, 136
const CAPITAL = 'P023' // レオニス帝国: 039 (its head and lord), 041, 009, 017, 024, 123
/** クラリス (015, カルタ書院): loyal; the daughter of マルクス (029), the best friend of ノーラ (111) */
const CLARIS = '015'

const never = () => 0.999
const always = () => 0

function endStrategyPhase(state: GameState, random = never): GameState {
  while (state.phase === 'strategy') state = endFactionTurn(state, random)
  return state
}

function nextTurn(state: GameState, random = never): GameState {
  state = endStrategyPhase(state, random)
  while (state.phase === 'march') state = startNextBattle(state, never)
  return state
}

/** レオニス帝国's turn with クラリス held in アンバリア */
const holdingClaris = () => debugImprison(playing('leonis'), CLARIS, AMBARIA)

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

describe('ordering what to do with a prisoner', () => {
  it('is for the faction holding them, on its turn', () => {
    const state = holdingClaris()
    expect(prisonerActionProblem(state, CLARIS, 'release')).toBeNull()
    expect(prisonerActionProblem(state, CLARIS, 'persuade')).toBeNull()
    expect(prisonerActionProblem(state, CLARIS, 'execute')).toBeNull()
    expect(prisonerActionProblem(state, '013', 'release')).toBe('自勢力の捕虜ではありません')
    const other = endFactionTurn(state)
    expect(prisonerActionProblem(other, CLARIS, 'release')).toBe('自勢力の捕虜ではありません')
    expect(() => addPrisonerOrder(state, { kind: 'release', factionId: 'carta', prisoner: CLARIS })).toThrow(GameRuleError)
  })

  it('releases: the prisoner is kept from escaping and from being taken away, until it is taken back', () => {
    const state = holdingClaris()
    const ordered = addPrisonerOrder(state, { kind: 'release', factionId: 'leonis', prisoner: CLARIS })
    expect(ordered.prisonerOrders).toEqual([{ id: expect.any(String), kind: 'release', factionId: 'leonis', prisoner: CLARIS }])
    expect(prisonerActionProblem(ordered, CLARIS, 'persuade')).toBe('解放を予約しています')
    expect(prisonerActionProblem(ordered, CLARIS, 'execute')).toBe('解放を予約しています')
    expect(escapeChance(ordered, CLARIS)).toBe(0)
    expect(escapeChance(state, CLARIS)).toBeGreaterThan(0)
    expect(availablePrisoners(ordered, AMBARIA)).toEqual([])
    expect(moveOrderProblem(ordered, { factionId: 'leonis', from: AMBARIA, to: 'P005', knights: ['013'], troops: 0, supplies: 0, solo: false, prisoners: [CLARIS] }))
      .toBe(`${CLARIS} は解放を予約しています`)
    const cancelled = cancelPrisonerOrder(ordered, ordered.prisonerOrders[0].id)
    expect(cancelled.prisonerOrders).toEqual([])
    expect(() => cancelPrisonerOrder(endFactionTurn(ordered), ordered.prisonerOrders[0].id)).toThrow(GameRuleError)
  })

  it('cannot order one being taken away this turn', () => {
    const state = addMoveOrder(holdingClaris(), {
      factionId: 'leonis', from: AMBARIA, to: 'P005', knights: ['013'], troops: 0, supplies: 0, solo: false, prisoners: [CLARIS],
    })
    expect(prisonerActionProblem(state, CLARIS, 'release')).toBe('移送を予約しています')
  })

  it('persuades with a knight of the city, who stays there that turn but keeps their assignment', () => {
    const state = holdingClaris()
    expect(persuaders(state, CLARIS)).toEqual(['013', '046', '087'])
    expect(persuaderProblem(state, CLARIS, '039')).toBe('マクシミリアン・レオニス十三世はこの都市の騎士ではありません')
    const ordered = addPrisonerOrder(state, { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '046' })
    expect(engagementOf(ordered, '046')).toBe('説得予約中')
    expect(persuaderProblem(ordered, CLARIS, '046')).toBe('説得予約中です')
    expect(moveOrderProblem(ordered, { factionId: 'leonis', from: AMBARIA, to: 'P005', knights: ['046'], troops: 0, supplies: 0, solo: false }))
      .toBe('046 は説得予約中です')
    expect(orderProblem(ordered, { factionId: 'leonis', from: AMBARIA, to: FLUEN, commander: '046', knights: ['046'] })).toBe('046 は説得予約中です')
    // 046 is the lord, and stays it; another can be given an officer role
    expect(governorOf(ordered, AMBARIA)).toBe('046')
    expect(() => assign(ordered, AMBARIA, '013', 'commerce')).not.toThrow()
    // A knight sent elsewhere cannot persuade
    const moving = addMoveOrder(state, { factionId: 'leonis', from: AMBARIA, to: 'P005', knights: ['013'], troops: 0, supplies: 0, solo: false })
    expect(persuaderProblem(moving, CLARIS, '013')).toBe('移動予約中です')
    expect(() => addPrisonerOrder(moving, { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '013' })).toThrow(GameRuleError)
  })

  it('cannot persuade the head of a faction, one holding a grudge against it, nor with nobody in the city to do it', () => {
    let state = debugImprison(holdingClaris(), '029', AMBARIA)
    expect(prisonerActionProblem(state, '029', 'persuade')).toBe('君主は登用できません')
    expect(prisonerActionProblem(state, '029', 'release')).toBeNull()
    expect(persuadeChance(state, '029', '013')).toBe(0)
    state = { ...state, characters: { ...state.characters, [CLARIS]: { ...state.characters[CLARIS], grudge: 'leonis' } } }
    expect(prisonerActionProblem(state, CLARIS, 'persuade')).toBe('レオニス帝国を恨んでいます')
    expect(persuadeChance(state, CLARIS, '013')).toBe(0)
    // Nobody left in アンバリア
    const empty = { ...holdingClaris(), characters: { ...holdingClaris().characters, '013': wanderer(AMBARIA), '046': wanderer(AMBARIA), '087': wanderer(AMBARIA) } }
    expect(prisonerActionProblem(empty, CLARIS, 'persuade')).toBe('説得できる騎士がいません')
  })
})

describe('the chance of winning a prisoner over', () => {
  it('starts from their 信条 and goes with the persuader\'s 魅力', () => {
    const state = holdingClaris()
    // クラリス is loyal (5%); ミレイ (013) has 魅力 61, ロスヴィータ (087) 60, コンラート (046) 54
    expect(persuadeChance(state, CLARIS, '013')).toBeCloseTo(0.05 + 11 * 0.003)
    expect(persuadeChance(state, CLARIS, '046')).toBeCloseTo(0.05 + 4 * 0.003)
    expect(persuadeFactors(state, CLARIS, '013').map((f) => f.label)).toEqual(['信条（loyal）', '説得役の魅力（61）', '捕縛から1ヶ月目'])
  })

  it('goes up with their 行動・気質, the months held and their faction fallen, and with family, a best friend or a rival persuading', () => {
    // ノーラ (111): pragmatic +10%, sociable +5%, no 信条 (20%)
    const nora = debugImprison(playing('leonis'), '111', AMBARIA)
    expect(persuadeChance(nora, '111', '013')).toBeCloseTo(0.2 + 0.1 + 0.05 + 11 * 0.003)
    let state = holdingClaris()
    const base = persuadeChance(state, CLARIS, '013')
    expect(persuadeChance(debugSetPrisonerMonths(state, CLARIS, 2), CLARIS, '013')).toBeCloseTo(base + 0.02)
    expect(persuadeChance(debugSetPrisonerMonths(state, CLARIS, 11), CLARIS, '013')).toBeCloseTo(base + 0.2)
    expect(persuadeChance(debugSetPrisonerMonths(state, CLARIS, 30), CLARIS, '013')).toBeCloseTo(base + 0.2)
    const fallen = { ...state, cityOwners: Object.fromEntries(Object.entries(state.cityOwners).filter(([, f]) => f !== 'carta')) }
    expect(persuadeChance(fallen, CLARIS, '013')).toBeCloseTo(base + 0.2)
    // マルクス (029), her father, persuading for レオニス帝国 (as if serving it in アンバリア)
    state = { ...state, characters: { ...state.characters, '029': { cityId: AMBARIA, factionId: 'leonis' } } }
    expect(persuadeChance(state, CLARIS, '029')).toBeCloseTo(0.05 + 39 * 0.003 + 0.3)
    relate(CLARIS, 'rival', '013')
    expect(persuadeChance(state, CLARIS, '013')).toBeCloseTo(base + 0.15)
    relate(CLARIS, 'best_friend', '087')
    expect(persuadeChance(state, CLARIS, '087')).toBeCloseTo(0.05 + 10 * 0.003 + 0.25)
  })

  it('is 95% at most', () => {
    let state = debugSetPrisonerMonths(debugImprison(playing('leonis'), '111', AMBARIA), '111', 20)
    state = { ...state, cityOwners: Object.fromEntries(Object.entries(state.cityOwners).filter(([, f]) => f !== 'carta')) }
    relate('111', 'married', '013')
    expect(persuadeChance(state, '111', '013')).toBe(0.95)
  })

  it('counts the months held from the turn they were captured', () => {
    const state = debugSetPrisonerMonths(holdingClaris(), CLARIS, 4)
    expect(prisonerMonths(state, CLARIS)).toBe(4)
    expect(prisonerMonths(nextTurn(state), CLARIS)).toBe(5)
  })
})

describe('the releases and persuasions as the progress phase starts', () => {
  /** The progress phase with the order of `state` carried out (its dialogue) */
  const carriedOut = (state: GameState, random = never) => {
    const marching = endStrategyPhase(state, random)
    return carryOutPrisonerOrder(marching, state.prisonerOrders[0].id, random)
  }

  it('of a faction the player plays are queued for their dialogues, releases, persuasions, then executions, and carried out before the moves when left', () => {
    let state = addPrisonerOrder(debugImprison(holdingClaris(), '073', AMBARIA), { kind: 'execute', factionId: 'leonis', prisoner: '073' })
    state = addPrisonerOrder(state, { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '013' })
    state = addPrisonerOrder(debugImprison(state, '016', AMBARIA), { kind: 'release', factionId: 'leonis', prisoner: '016' })
    const [execution, persuasion, release] = state.prisonerOrders.map((o) => o.id)
    const marching = endStrategyPhase(state, always)
    expect(marching.march?.prisonerOrders).toEqual([release, persuasion, execution])
    expect(marching.characters[CLARIS]).toMatchObject({ prisoner: true })
    expect(marching.characters['016']).toMatchObject({ prisoner: true })
    // Left, they are carried out as the moves are made
    const moved = startNextBattle(marching, always)
    expect(moved.characters[CLARIS]).toEqual({ cityId: AMBARIA, factionId: 'leonis' })
    expect(moved.characters['016']).toMatchObject({ factionId: 'carta' })
    expect(moved.characters['016'].prisoner).toBeUndefined()
    expect(moved.characters['073']).toBeUndefined()
  })

  it('of a faction not the player\'s are carried out at once', () => {
    // レオニス帝国 plays its turn as the CPU (it plays first)
    let state = createInitialState(['carta'])
    while (state.activeFaction !== 'leonis') state = endFactionTurn(state)
    state = debugImprison(state, CLARIS, AMBARIA)
    state = addPrisonerOrder(state, { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '013' })
    const marching = endStrategyPhase(state, always)
    expect(marching.march?.prisonerOrders).toEqual([])
    expect(marching.characters[CLARIS]).toEqual({ cityId: AMBARIA, factionId: 'leonis' })
  })

  it('a prisoner released rides home alone, as one escaping does, and it is kept in the chronicle', () => {
    const state = addPrisonerOrder(holdingClaris(), { kind: 'release', factionId: 'leonis', prisoner: CLARIS })
    const { state: marching, outcome } = carriedOut(state)
    expect(outcome).toBe('released')
    expect(marching.march?.prisonerOrders).toEqual([])
    expect(marching.characters[CLARIS]).toEqual({ cityId: null, factionId: 'carta' })
    expect(marching.movements).toContainEqual(expect.objectContaining({
      kind: 'escape', released: true, factionId: 'carta', from: AMBARIA, to: FLUEN, knights: [CLARIS], solo: true,
    }))
    expect(awayReason(marching, CLARIS)).toBe('帰参中')
    expect(prisonerRecords(marching)).toEqual([{ turn: 1, kind: 'released', prisoner: CLARIS, by: 'leonis', cityId: AMBARIA, from: 'carta', months: 1 }])
    const back = nextTurn(state)
    expect(back.characters[CLARIS]).toEqual({ cityId: FLUEN, factionId: 'carta' })
    expect(back.prisonerOrders).toEqual([])
  })

  it('a prisoner whose faction has fallen, released, wanders from where they were held', () => {
    let state = holdingClaris()
    state = { ...state, characters: { ...state.characters, [CLARIS]: { ...state.characters[CLARIS], factionId: null } } }
    const { state: marching, outcome } = carriedOut(addPrisonerOrder(state, { kind: 'release', factionId: 'leonis', prisoner: CLARIS }))
    expect(outcome).toBe('wandering')
    expect(marching.characters[CLARIS]).toEqual(wanderer(AMBARIA))
  })

  it('a persuasion winning them over makes them serve the faction in that city; failing, they stay, and do not escape that turn', () => {
    const state = addPrisonerOrder(holdingClaris(), { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '013' })
    const won = carriedOut(state, always)
    expect(won.outcome).toBe('recruited')
    expect(won.state.characters[CLARIS]).toEqual({ cityId: AMBARIA, factionId: 'leonis' })
    expect(prisonerRecords(won.state)).toEqual([
      { turn: 1, kind: 'recruited', prisoner: CLARIS, by: 'leonis', cityId: AMBARIA, from: 'carta', months: 1, persuader: '013' },
    ])
    // The escapes draw 0 (she would escape), then the persuasion fails
    const marching = endStrategyPhase(state, always)
    const failed = carryOutPrisonerOrder(marching, state.prisonerOrders[0].id, never)
    expect(failed.outcome).toBe('refused')
    expect(failed.state.characters[CLARIS]).toMatchObject({ cityId: AMBARIA, factionId: 'carta', prisoner: true })
    expect(prisonerRecords(failed.state)).toEqual([])
    // The next turn she can be persuaded again
    const later = nextTurn(state, never)
    expect(later.prisonerOrders).toEqual([])
    expect(prisonerActionProblem(later, CLARIS, 'persuade')).toBeNull()
  })

  it('is void once it cannot be carried out: the persuader gone from the city', () => {
    const state = addPrisonerOrder(holdingClaris(), { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '013' })
    const marching = endStrategyPhase(state)
    const gone = { ...marching, characters: { ...marching.characters, '013': { ...marching.characters['013'], cityId: 'P005' } } }
    expect(prisonerOrderStands(gone, state.prisonerOrders[0])).toBe(false)
    const { state: after, outcome } = carryOutPrisonerOrder(gone, state.prisonerOrders[0].id, always)
    expect(outcome).toBe('void')
    expect(after.characters[CLARIS]).toMatchObject({ prisoner: true })
    expect(after.march?.prisonerOrders).toEqual([])
  })

  it('draws at the persuasion\'s chance', () => {
    const state = addPrisonerOrder(holdingClaris(), { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '013' })
    const chance = persuadeChance(state, CLARIS, '013')
    expect(runPrisonerOrders(state, () => chance - 0.001).characters[CLARIS].prisoner).toBeUndefined()
    expect(runPrisonerOrders(state, () => chance).characters[CLARIS].prisoner).toBe(true)
  })
})

describe('executing a prisoner', () => {
  it('is ordered for the progress phase and can be taken back until then; she does not escape meanwhile', () => {
    const state = holdingClaris()
    const ordered = addPrisonerOrder(state, { kind: 'execute', factionId: 'leonis', prisoner: CLARIS })
    const [order] = ordered.prisonerOrders
    expect(order).toEqual({ id: expect.any(String), kind: 'execute', factionId: 'leonis', prisoner: CLARIS })
    expect(ordered.characters[CLARIS]).toMatchObject({ prisoner: true })
    expect(prisonerActionProblem(ordered, CLARIS, 'release')).toBe('処断を予約しています')
    expect(prisonerActionProblem(ordered, CLARIS, 'persuade')).toBe('処断を予約しています')
    expect(escapeChance(ordered, CLARIS)).toBe(0)
    expect(cancelPrisonerOrder(ordered, order.id).prisonerOrders).toEqual([])
    expect(() => addPrisonerOrder(endFactionTurn(state), { kind: 'execute', factionId: 'leonis', prisoner: CLARIS })).toThrow(GameRuleError)
    // Queued for its dialogue: she is still held as the progress phase starts
    const marching = endStrategyPhase(ordered, always)
    expect(marching.march?.prisonerOrders).toEqual([order.id])
    expect(marching.characters[CLARIS]).toMatchObject({ prisoner: true })
  })

  it('carried out, the knight is gone for good, and so is the order; kept in the chronicle', () => {
    const state = addPrisonerOrder(debugSetPrisonerMonths(holdingClaris(), CLARIS, 3), { kind: 'execute', factionId: 'leonis', prisoner: CLARIS })
    const marching = endStrategyPhase(state)
    const { state: executed, outcome } = carryOutPrisonerOrder(marching, state.prisonerOrders[0].id, never)
    expect(outcome).toBe('executed')
    expect(executed.characters[CLARIS]).toBeUndefined()
    expect(executed.prisonerOrders).toEqual([])
    expect(executed.march?.prisonerOrders).toEqual([])
    expect(prisonersIn(executed, AMBARIA)).toEqual([])
    expect(prisonerRecords(executed)).toEqual([{ turn: 1, kind: 'executed', prisoner: CLARIS, by: 'leonis', cityId: AMBARIA, from: 'carta', months: 3 }])
    // Left to the moves, it is carried out there; the game goes on without her
    const moved = startNextBattle(marching, never)
    expect(moved.characters[CLARIS]).toBeUndefined()
    expect(nextTurn(state).characters[CLARIS]).toBeUndefined()
  })

  it('makes those close to them elsewhere hate the faction', () => {
    const state = holdingClaris()
    // マルクス (029), her father, and ノーラ (111), her best friend, both of カルタ書院
    expect(executionGrudges(state, CLARIS)).toEqual(['029', '111'])
    expect(executionDeserters(state, CLARIS)).toEqual([])
    const executed = executing(state, CLARIS)
    expect(executed.characters['029']).toEqual({ cityId: FLUEN, factionId: 'carta', grudge: 'leonis' })
    expect(executed.characters['111']).toMatchObject({ factionId: 'carta', grudge: 'leonis' })
    // A rival does not
    relate(CLARIS, 'rival', '016')
    expect(executionGrudges(state, CLARIS)).not.toContain('016')
  })

  it('makes those close to them serving the faction leave it, off their orders and their lordship', () => {
    // マグダ (062, レオニス帝国) held in カルタ書院's ラーヴェン, where her sister ユッタ (061) serves
    let state = debugImprison(playing('carta'), '062', RAVEN)
    expect(executionDeserters(state, '062')).toEqual(['061'])
    state = assign(state, RAVEN, '061', 'governor')
    const target = invasionTargets(state, RAVEN)[0]
    state = addOrder(state, { factionId: 'carta', from: RAVEN, to: target, commander: '061', knights: ['061', '136'] })
    const executed = executing(state, '062', always)
    expect(executed.characters['061']).toEqual(wanderer(RAVEN, 'carta'))
    expect(governorOf(executed, RAVEN)).toBeDefined()
    expect(governorOf(executed, RAVEN)).not.toBe('061')
    expect(executed.orders).toEqual([expect.objectContaining({ commander: '136', knights: ['136'] })])
  })

  it('leaves out the head of the faction executing them, who ordered it', () => {
    let state = debugImprison(playing('carta'), '062', RAVEN)
    state = { ...state, rulers: { ...state.rulers, carta: '061' } }
    expect(executionDeserters(state, '062')).toEqual([])
    expect(executing(state, '062').characters['061']).toEqual({ cityId: RAVEN, factionId: 'carta' })
  })

  it('cannot be ordered for one ordered to be released or persuaded', () => {
    const state = addPrisonerOrder(holdingClaris(), { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '013' })
    expect(prisonerActionProblem(state, CLARIS, 'execute')).toBe('登用を予約しています')
  })

  it('is void once she is not held by the faction any more', () => {
    const state = addPrisonerOrder(holdingClaris(), { kind: 'execute', factionId: 'leonis', prisoner: CLARIS })
    const marching = endStrategyPhase(state)
    const freed = { ...marching, characters: { ...marching.characters, [CLARIS]: { cityId: FLUEN, factionId: 'carta' } } }
    const { state: after, outcome } = carryOutPrisonerOrder(freed, state.prisonerOrders[0].id, always)
    expect(outcome).toBe('void')
    expect(after.characters[CLARIS]).toEqual({ cityId: FLUEN, factionId: 'carta' })
  })
})

describe('the successor of a head executed', () => {
  /** カルタ書院's turn with マクシミリアン (039, the head of レオニス帝国) held in フルーエン */
  const holdingHead = (...factions: string[]) => debugImprison(playing(...(factions.length > 0 ? factions : ['carta'])), '039', FLUEN)

  it('is one of their family when another faction chooses (by 政治), told as an event; they govern their city', () => {
    const state = holdingHead()
    expect(isRuler(state, '039')).toBe(true)
    // ヨハン (041, 政治 70) and ヴィクトリア (053, 政治 42), the children
    expect(chooseSuccessor(state, 'leonis', '039', () => 0)).toBe('041')
    expect(chooseSuccessor(state, 'leonis', '039', () => 0.99)).toBe('053')
    const executed = executing(state, '039', always)
    expect(rulerOf(executed, 'leonis')).toBe('041')
    expect(governorOf(executed, CAPITAL)).toBe('041')
    expect(executed.events).toEqual([{ id: expect.any(String), kind: 'rulerSucceeded', turn: 1, factionId: 'leonis', characterId: '041', previous: '039' }])
    expect(executed.pendingSuccession).toEqual([])
  })

  it('is any knight of the faction when the head has no family in it, the higher 政治 the likelier', () => {
    // As it is once ジャコモ (073), the head of タウルス, is gone
    const characters = Object.fromEntries(Object.entries(holdingHead().characters).filter(([id]) => id !== '073'))
    const state = { ...holdingHead(), characters }
    const candidates = successorCandidates(state, 'taurus')
    expect(candidates.length).toBeGreaterThan(1)
    // ジャコモ (073) has no relations: each candidate is drawn in proportion to 政治
    const politics = candidates.map((id) => CHARACTER_MAP[id].politics)
    const total = politics.reduce((a, b) => a + b, 0)
    expect(chooseSuccessor(state, 'taurus', '073', () => 0)).toBe(candidates[0])
    expect(chooseSuccessor(state, 'taurus', '073', () => (politics[0] + 0.5) / total)).toBe(candidates[1])
    expect(chooseSuccessor(state, 'taurus', '073', () => 0.9999)).toBe(candidates[candidates.length - 1])
  })

  it('leaves out mercenaries, summoned units, those held prisoner and those serving nobody', () => {
    const state = holdingHead()
    expect(successorCandidates(state, 'leonis')).not.toContain('039')
    const hired = { ...state, characters: { ...state.characters, '109': { cityId: CAPITAL, factionId: 'leonis' } } }
    expect(successorCandidates(hired, 'leonis')).not.toContain('109')
  })

  it('is chosen by a faction the player plays on its turn, which cannot end it until it has', () => {
    const state = holdingHead('carta', 'leonis')
    const executed = executing(state, '039')
    expect(executed.pendingSuccession).toEqual(['leonis'])
    expect(rulerOf(executed, 'leonis')).toBeUndefined()
    expect(executed.events).toEqual([])
    expect(successorProblem(executed, 'leonis', '017')).toBe('手番ではありません')
    let turn = executed
    while (turn.activeFaction !== 'leonis') turn = turn.phase === 'strategy' ? endFactionTurn(turn) : startNextBattle(turn, never)
    expect(endFactionTurnProblem(turn)).toBe('後継者を選んでください')
    expect(() => appointSuccessor(turn, 'leonis', CLARIS)).toThrow(GameRuleError)
    const chosen = appointSuccessor(turn, 'leonis', '017')
    expect(rulerOf(chosen, 'leonis')).toBe('017')
    expect(governorOf(chosen, CAPITAL)).toBe('017')
    expect(chosen.pendingSuccession).toEqual([])
    expect(endFactionTurnProblem(chosen)).toBeNull()
  })

  it('with nobody to follow them, the faction falls: its cities neutral, its prisoners free, its relics to the faction executing', () => {
    let state = debugImprison(playing('leonis'), '001', AMBARIA)
    // 法王府 with nobody but its head
    state = { ...state, characters: { ...state.characters, '007': wanderer('P000'), '023': wanderer('P000') } }
    state = debugImprison(state, CLARIS, 'P000')
    const sedeCities = citiesOf(state, 'sede')
    const relics = [...relicsOf(state, 'leonis'), ...relicsOf(state, 'sede')]
    const fallen = executing(state, '001')
    expect(citiesOf(fallen, 'sede')).toEqual([])
    for (const id of sedeCities) expect(fallen.cityOwners[id]).toBeUndefined()
    expect(fallen.cities[sedeCities[0]].troops).toBe(state.cities[sedeCities[0]].troops)
    expect(rulerOf(fallen, 'sede')).toBeUndefined()
    expect(fallen.events).toEqual([{ id: expect.any(String), kind: 'factionCollapsed', turn: 1, factionId: 'sede', ruler: '001', by: 'leonis', cities: sedeCities }])
    expect(relicsOf(fallen, 'leonis')).toEqual(relics)
    expect(fallen.characters[CLARIS].prisoner).toBeUndefined()
    expect(fallen.characters[CLARIS].factionId).toBe('carta')
  })

  it('a faction the player plays losing every candidate before it chooses falls as the turn starts', () => {
    let state = executing(holdingHead('carta', 'leonis'), '039')
    const knights = successorCandidates(state, 'leonis')
    state = { ...state, characters: { ...state.characters, ...Object.fromEntries(knights.map((id) => [id, wanderer(CAPITAL)])) } }
    const settled = settleSuccessions(state)
    expect(settled.pendingSuccession).toEqual([])
    expect(citiesOf(settled, 'leonis')).toEqual([])
    expect(settled.events).toContainEqual(expect.objectContaining({ kind: 'factionCollapsed', factionId: 'leonis', ruler: null, by: null }))
  })
})

describe('debugging prisoners', () => {
  it('executes a prisoner of any faction whoever\'s turn it is', () => {
    const state = endFactionTurn(holdingClaris())
    expect(debugExecute(state, CLARIS).characters[CLARIS]).toBeUndefined()
    expect(() => debugExecute(state, '013')).toThrow(GameRuleError)
  })
})
