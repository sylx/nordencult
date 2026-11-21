import { describe, expect, it } from 'vitest'
import { ScriptedPlayer } from 'norden-dialogue'
import { addPrisonerOrder, debugImprison, debugSetPrisonerMonths, endFactionTurn, movementOf, prisonerRecords, type GameState } from '../game'
import { GameRuleError } from '../game/errors'
import { playing } from '../game/testing'
import { DIALOGUE_PROVIDERS, runDialogue, type DialogueId, type DialogueInput } from './index'

const AMBARIA = 'P004' // レオニス帝国
const FLUEN = 'P012' // カルタ書院
const RAVEN = 'P026' // カルタ書院: ユッタ (061)
/** クラリス (015, カルタ書院, 真面目・礼儀正しい): the daughter of マルクス (029), the head of カルタ書院 */
const CLARIS = '015'

const run = <K extends DialogueId>(id: K, input: DialogueInput<K>, state: GameState, random = () => 0) => {
  const player = new ScriptedPlayer(DIALOGUE_PROVIDERS, [])
  return { player, done: runDialogue(id, input, { state, player, random }) }
}

/** The progress phase after レオニス帝国 (the player's) ordered it with クラリス held in アンバリア */
function marching(order: (state: GameState) => GameState, start = debugImprison(playing('leonis'), CLARIS, AMBARIA)): GameState {
  let state = order(start)
  while (state.phase === 'strategy') state = endFactionTurn(state, () => 0.999)
  return state
}

describe('releasePrisoner', () => {
  it('lets the prisoner go home with a word in their 口調, and takes the order off the queue', async () => {
    const state = marching((s) => addPrisonerOrder(s, { kind: 'release', factionId: 'leonis', prisoner: CLARIS }))
    expect(state.march?.prisonerOrders).toHaveLength(1)
    const { player, done } = run('releasePrisoner', { prisoner: CLARIS }, state)
    const released = await done
    expect(player.texts).toContain('アンバリアの牢の扉が開かれた。レオニス帝国は、クラリス・マーレを解き放った。')
    expect(player.texts).toContain('……ご厚意に感謝いたします。')
    expect(player.texts).toContain('クラリス・マーレは、ただ一騎でフルーエンへと去っていった。')
    expect(movementOf(released, CLARIS)).toMatchObject({ kind: 'escape', released: true, to: FLUEN })
    expect(released.march?.prisonerOrders).toEqual([])
    expect(prisonerRecords(released).map((r) => r.kind)).toEqual(['released'])
  })

  it('sees one whose faction has fallen off to wander', async () => {
    const held = debugImprison(playing('leonis'), CLARIS, AMBARIA)
    const fallen = { ...held, characters: { ...held.characters, [CLARIS]: { ...held.characters[CLARIS], factionId: null } } }
    const state = marching((s) => addPrisonerOrder(s, { kind: 'release', factionId: 'leonis', prisoner: CLARIS }), fallen)
    const { player, done } = run('releasePrisoner', { prisoner: CLARIS }, state)
    const released = await done
    expect(player.texts).toContain('……もう、お仕えする国はないのですね。')
    expect(released.characters[CLARIS]).toMatchObject({ factionId: null, roaming: AMBARIA })
  })

  it('cannot be played without a release ordered, and changes nothing', async () => {
    const state = marching((s) => s)
    await expect(run('releasePrisoner', { prisoner: CLARIS }, state).done).rejects.toThrow(GameRuleError)
  })
})

describe('persuadePrisoner', () => {
  /** ラルフ (090, レオニス帝国, 荒くれ) held in フルーエン, persuaded by エルヴィン (016, 騎士道) */
  const persuading = () => marching(
    (s) => addPrisonerOrder(s, { kind: 'persuade', factionId: 'carta', prisoner: '090', persuader: '016' }),
    debugSetPrisonerMonths(debugImprison(playing('carta'), '090', FLUEN), '090', 6),
  )

  it('wins the prisoner over on the draw: the persuader pleads in their 口調, the prisoner answers in theirs', async () => {
    const { player, done } = run('persuadePrisoner', { prisoner: '090' }, persuading(), () => 0)
    const won = await done
    expect(player.texts).toContain('フルーエンの牢。捕らわれて6ヶ月目のラルフ・シュヴァルツァーのもとを、エルヴィン・セレスが訪れた。')
    expect(player.texts).toContain('ラルフ・シュヴァルツァー殿。貴公の武勇は聞き及んでいる。')
    expect(player.texts).toContain('……ちっ、牢の中は退屈で仕方ねぇ。')
    expect(player.texts).toContain('ラルフ・シュヴァルツァーがカルタ書院に加わった。')
    expect(won.characters['090']).toEqual({ cityId: FLUEN, factionId: 'carta' })
    expect(won.march?.prisonerOrders).toEqual([])
  })

  it('leaves them a prisoner when the draw fails, and shows no chance', async () => {
    const start = persuading()
    const { player, done } = run('persuadePrisoner', { prisoner: '090' }, start, () => 0.999)
    const failed = await done
    expect(player.texts).toContain('ハッ、寝言は寝て言え！')
    expect(player.texts).toContain('ラルフ・シュヴァルツァーは首を縦に振らなかった。')
    expect(player.texts.join('')).not.toMatch(/%|確率/)
    expect(failed.characters['090']).toMatchObject({ prisoner: true, factionId: 'leonis' })
    expect(prisonerRecords(failed)).toEqual([])
  })

  it('has lines of their own for family', async () => {
    // クラリス persuaded by her father マルクス (029), serving レオニス帝国 in アンバリア for it
    const state = marching((s) => addPrisonerOrder({ ...s, characters: { ...s.characters, '029': { cityId: AMBARIA, factionId: 'leonis' } } },
      { kind: 'persuade', factionId: 'leonis', prisoner: CLARIS, persuader: '029' }))
    const won = run('persuadePrisoner', { prisoner: CLARIS }, state, () => 0)
    await won.done
    expect(won.player.texts).toContain('マルクス・カルタは、クラリス・マーレの父だった。')
    expect(won.player.texts).toContain('……はい。私も、ずっとそう願っていました。')
    const failed = run('persuadePrisoner', { prisoner: CLARIS }, state, () => 0.999)
    await failed.done
    expect(failed.player.texts).toContain('……ごめんなさい。家族の頼みでも、主君を裏切ることはできません。')
    expect(failed.player.texts).toContain('クラリス・マーレは、父の言葉にも首を振った。')
  })
})

describe('executePrisoner', () => {
  it('executes them with their last words, and the head of their faction, their father, laments it', async () => {
    const state = marching((s) => addPrisonerOrder(s, { kind: 'execute', factionId: 'leonis', prisoner: CLARIS }))
    expect(state.march?.prisonerOrders).toHaveLength(1)
    expect(state.characters[CLARIS]).toMatchObject({ prisoner: true })
    const { player, done } = run('executePrisoner', { prisoner: CLARIS }, state)
    const executed = await done
    expect(player.texts).toContain('……覚悟は、できています。')
    expect(player.texts).toContain('クラリス・マーレは、レオニス帝国の手で処断された。')
    expect(player.texts).toContain('その報せは、マルクス・カルタのもとにも届いた。')
    expect(player.steps).toContainEqual(expect.objectContaining({ kind: 'show', id: '029' }))
    expect(executed.characters[CLARIS]).toBeUndefined()
    expect(executed.characters['029'].grudge).toBe('leonis')
    expect(executed.prisonerOrders).toEqual([])
    expect(executed.march?.prisonerOrders).toEqual([])
  })

  it('sees those close to them serving the faction leave it', async () => {
    // マグダ (062) held in ラーヴェン, where her sister ユッタ (061) serves カルタ書院
    const state = marching((s) => addPrisonerOrder(s, { kind: 'execute', factionId: 'carta', prisoner: '062' }), debugImprison(playing('carta'), '062', RAVEN))
    const { player, done } = run('executePrisoner', { prisoner: '062' }, state)
    const executed = await done
    expect(player.texts).toContain('その場に居合わせたユッタ・ファーンは、顔色を変えた。')
    expect(player.texts).toContain('ユッタ・ファーンは、カルタ書院を出奔した。')
    expect(executed.characters['061']).toMatchObject({ factionId: null, grudge: 'carta' })
  })

  it('drops an execution that cannot be carried out any more without a word', async () => {
    const state = marching((s) => addPrisonerOrder(s, { kind: 'execute', factionId: 'leonis', prisoner: CLARIS }))
    const freed = { ...state, characters: { ...state.characters, [CLARIS]: { cityId: FLUEN, factionId: 'carta' } } }
    const { player, done } = run('executePrisoner', { prisoner: CLARIS }, freed)
    const after = await done
    expect(player.texts).toEqual([])
    expect(after.characters[CLARIS]).toEqual({ cityId: FLUEN, factionId: 'carta' })
    expect(after.march?.prisonerOrders).toEqual([])
  })

  it('cannot execute one whose execution is not ordered, and changes nothing', async () => {
    await expect(run('executePrisoner', { prisoner: CLARIS }, debugImprison(playing('leonis'), CLARIS, AMBARIA)).done).rejects.toThrow(GameRuleError)
  })
})
