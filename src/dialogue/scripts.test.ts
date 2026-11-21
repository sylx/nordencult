import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ScriptedPlayer, applyLayers, explorePaths, layerCombinations, formatReview, formatScript, reviewCells, validateScript, type AnyScene, type Review } from 'norden-dialogue'
import { CHARACTER_LIST, CHARACTER_MAP, type Relation } from '../data/character'
import { contractPrice, dealingsOf, debugSetGold, debugSetStanding, flagOf, hireProblem, withDealing, type GameState } from '../game'
import { createInitialState } from '../game/setup'
import { playing } from '../game/testing'
import { DIALOGUE_CATALOG } from './catalog'
import hireScript from './hireMercenary.json'
import { DIALOGUE_PROVIDERS, SCENES, runDialogue, type DialogueId, type DialogueInput } from './index'

/** Every script as written (src/dialogue/<id>.json) */
const TEXTS = Object.fromEntries(Object.entries(import.meta.glob<string>('./*.json', { eager: true, query: '?raw', import: 'default' }))
  .map(([path, text]) => [path.replace(/^\.\/|\.json$/g, ''), text]))

/** Every script (src/dialogue/<id>.json) */
const SCRIPTS = Object.fromEntries(Object.entries(import.meta.glob<object>('./*.json', { eager: true, import: 'default' }))
  .map(([path, script]) => [path.replace(/^\.\/|\.json$/g, ''), script]))

/** The reviews of the scripts' lines the editor keeps (src/dialogue/review/<id>.json), as written */
const REVIEW_TEXTS = Object.fromEntries(Object.entries(import.meta.glob<string>('./review/*.json', { eager: true, query: '?raw', import: 'default' }))
  .map(([path, text]) => [path.replace(/^.*\/|\.json$/g, ''), text]))

const run = <K extends DialogueId>(id: K, input: DialogueInput<K>, state: GameState, picks: string[] = [], random = () => 0) => {
  const player = new ScriptedPlayer(DIALOGUE_PROVIDERS, picks)
  return { player, done: runDialogue(id, input, { state, player, random }) }
}

describe('the dialogue scripts', () => {
  it('each have a flow, and each flow its script', () => {
    expect(Object.keys(SCRIPTS).sort()).toEqual(Object.keys(SCENES).sort())
    for (const [id, scene] of Object.entries(SCENES)) expect(scene.script).toBe(SCRIPTS[id])
  })

  for (const [id, script] of Object.entries(SCRIPTS)) {
    it(`${id}: names characters, songs, sound effects and 口調 there are, and variables declared`, () => {
      const problems = validateScript(script, DIALOGUE_CATALOG)
      expect(problems.filter((p) => p.level === 'error').map((p) => `${p.path}: ${p.message}`)).toEqual([])
      // Backgrounds without a picture yet are drawn as gradients
      for (const p of problems.filter((p) => p.level === 'warning')) console.warn(`${id} ${p.path}: ${p.message}`)
    })

    it(`${id}: is written as the editor writes it (a command a line, a line a 口調)`, () => {
      expect(TEXTS[id]).toBe(formatScript(script))
    })
  }

  // The persuasion's situations take related knights from the character data: a married pair and rivals for it to find
  // (the data has none yet), taken back after
  const kept = new Map<string, Relation[] | undefined>()
  beforeAll(() => {
    for (const [a, relation, b] of [['013', 'married', '046'], ['027', 'rival', '087']] as const) {
      for (const [id, other] of [[a, b], [b, a]]) {
        if (!kept.has(id)) kept.set(id, CHARACTER_MAP[id].relations)
        ;(CHARACTER_MAP[id] as { relations?: Relation[] }).relations = [...CHARACTER_MAP[id].relations ?? [], { relation, characterId: other }]
      }
    }
  })
  afterAll(() => {
    for (const [id, relations] of kept) (CHARACTER_MAP[id] as { relations?: Relation[] }).relations = relations
  })

  for (const [id, scene] of Object.entries(SCENES) as [string, AnyScene<GameState>][]) {
    it(`${id}: its situations, with the layers over them, reach every block, from the state the editor starts with`, async () => {
      const reached = new Set<string>()
      for (const [name, situation] of Object.entries(scene.situations ?? {})) {
        const start = situation.setup(createInitialState())
        expect(start, `${id} ${name}`).not.toBeNull()
        // With every option of the layers put over it
        for (const picks of layerCombinations(scene)) {
          const state = applyLayers(scene, start!.state, start!.input, picks)
          const found = await explorePaths(scene, start!.input, { state, providers: DIALOGUE_PROVIDERS })
          expect(found.truncated).toBe(false)
          for (const block of found.blocks) reached.add(block)
        }
      }
      expect([...reached].sort()).toEqual(Object.keys(scene.script.blocks).sort())
    })
  }

  for (const [id, text] of Object.entries(REVIEW_TEXTS)) {
    it(`${id}: its review is of this script, written as the editor writes it`, () => {
      expect(Object.keys(SCRIPTS)).toContain(id)
      expect(text).toBe(formatReview(JSON.parse(text) as Review, reviewCells(SCRIPTS[id])))
    })
  }

  it('hireMercenary writes the lines of every 口調 the mercenaries have', () => {
    const tones = new Set(CHARACTER_LIST.flatMap((c) => (c.mercenaryInfo && c.voiceTone ? [c.voiceTone] : [])))
    expect(tones.size).toBeGreaterThan(0)
    const written = Object.values(hireScript.blocks).flat().flatMap((c) => ('tones' in c && c.tones ? [c.tones] : []))
    expect(written.length).toBeGreaterThan(0)
    for (const lines of written) expect(Object.keys(lines).sort()).toEqual([...tones].sort())
  })
})

describe('hireMercenary', () => {
  const FLUEN = 'P012'
  const BARREL = '042' // ドゥンダリン盾隊 (2000 gold), 老練
  const LANDSKNECHT = '110' // ランツクネヒト, プライド 5
  /** カルタ書院 playing, フルーエン with a 酒場 to hire mercenaries at */
  const withTavern = (state: GameState): GameState =>
    ({ ...state, cities: { ...state.cities, [FLUEN]: { ...state.cities[FLUEN], buildings: [...state.cities[FLUEN].buildings, 'tavern'] } } })
  const rich = () => debugSetGold(withTavern(playing('carta')), 'carta', 5000)

  it('hires the mercenary on 契約する, in the mercenary’s 口調', async () => {
    const { player, done } = run('hireMercenary', { city: FLUEN, merc: BARREL }, rich(), ['yes'])
    const state = await done
    expect(state.characters[BARREL]).toEqual({ cityId: FLUEN, factionId: 'carta' })
    expect(state.gold.carta).toBe(5000 - contractPrice(rich(), 'carta', BARREL).fee)
    expect(player.texts).toContain('ワシがドゥンダリン盾隊のブロック・ドゥンダリンじゃ。')
    expect(player.offered[0][0]).toEqual({ key: 'yes', text: '契約する（2,000金貨）' })
    expect(player.steps).toContainEqual({ kind: 'se', name: 'coins' })
    // The tavern dims as the mercenary comes up, so that they stand out from it
    const dim = player.steps.findIndex((s) => s.kind === 'dim')
    expect(player.steps[dim + 1]).toMatchObject({ kind: 'show', id: BARREL })
    // The profile shows on the left with the price, and goes before the contract is made
    const panels = player.steps.filter((s) => s.kind === 'panel')
    expect(panels).toEqual([
      { kind: 'panel', name: 'mercenary', at: 'left', vars: expect.objectContaining({ merc: BARREL }), state: rich() },
      { kind: 'panel', name: null, at: 'left', vars: expect.any(Object), state: expect.any(Object) },
    ])
  })

  it('changes nothing on やめておく but that the mercenary remembers it', async () => {
    const start = rich()
    const { done } = run('hireMercenary', { city: FLUEN, merc: BARREL }, start, ['no'])
    const declined = await done
    expect({ ...declined, mercenaries: start.mercenaries }).toEqual(start)
    expect(dealingsOf(declined, 'carta', BARREL)).toEqual(['declined'])
  })

  it('greets those met before by what happened, the gravest first, and goes on as the first time', async () => {
    const greeting = async (...dealings: Parameters<typeof withDealing>[3][]) => {
      const start = dealings.reduce((s, d) => withDealing(s, 'carta', BARREL, d), rich())
      const { player, done } = run('hireMercenary', { city: FLUEN, merc: BARREL }, start, ['no'])
      await done
      expect(player.offered).toHaveLength(1)
      return player.texts[1]
    }
    expect(await greeting()).toBe('ワシがドゥンダリン盾隊のブロック・ドゥンダリンじゃ。')
    expect(await greeting('declined')).toBe('おお、いつぞやの。あの時は財布の紐が固かったのう。')
    expect(await greeting('declined', 'refused')).toBe('またお主らか。一度は断ったはずじゃがのう。')
    expect(await greeting('refused', 'hired')).toBe('おお、前の雇い主殿か。久しいのう。')
    expect(await greeting('wipedOut', 'hired', 'declined')).toBe('……お主らか。')
  })

  it('names the price, signs and sees it go grudgingly with those wiped out serving the faction', async () => {
    const start = withDealing(withDealing(rich(), 'carta', BARREL, 'hired'), 'carta', BARREL, 'wipedOut')
    const signed = run('hireMercenary', { city: FLUEN, merc: BARREL }, start, ['yes'])
    const state = await signed.done
    expect(state.characters[BARREL]).toEqual({ cityId: FLUEN, factionId: 'carta' })
    expect(signed.player.texts).toContain('……ふん。傭兵が恨みで食えるなら苦労はせんわい。')
    expect(signed.player.texts).toContain('……うむ、契約成立じゃ。働きはする。じゃが、背中までは預けんぞ。')
    expect(signed.player.texts.join('')).not.toContain('安いもんじゃろう')
    const gone = run('hireMercenary', { city: FLUEN, merc: BARREL }, start, ['no'])
    await gone.done
    expect(gone.player.texts).toContain('……ふん、そうじゃろうな。二度と顔を見せんでも構わんぞ。')
  })

  it('is turned away by those who will not sign, before any price', async () => {
    const start = rich()
    const reach = { ...start, characters: { ...start.characters, [LANDSKNECHT]: { ...start.characters[LANDSKNECHT], roaming: FLUEN } } }
    const { player, done } = run('hireMercenary', { city: FLUEN, merc: LANDSKNECHT }, reach)
    // Nothing changes but that they remember turning the faction away
    const turned = await done
    expect({ ...turned, mercenaries: reach.mercenaries }).toEqual(reach)
    expect(dealingsOf(turned, 'carta', LANDSKNECHT)).toEqual(['refused'])
    expect(player.offered).toEqual([])
    expect(player.steps.some((s) => s.kind === 'panel')).toBe(false)
    // His own lines, over those of his 口調 (荒くれ)
    expect(player.texts).toContain('ハッハァ！ 俺がランツクネヒトの隊長、カスパル・フロイントだ！')
    expect(player.texts).toContain('……ああ、てめぇらの噂は聞いてるぜ。')
    expect(player.texts).not.toContain('……ああ、てめぇらか。売る腕はねぇよ。とっとと失せな！')
    expect(player.texts.join('')).not.toContain('金貨')
    // At the standing they ask, they name their price
    const liked = run('hireMercenary', { city: FLUEN, merc: LANDSKNECHT }, debugSetStanding(reach, 'carta', 60), ['no'])
    await liked.done
    expect(liked.player.offered).toHaveLength(1)
  })

  it('cannot sign short of gold, and says why', async () => {
    const poor = debugSetGold(withTavern(playing('carta')), 'carta', 0)
    expect(hireProblem(poor, FLUEN, BARREL)).toBe('金が足りません')
    const { player, done } = run('hireMercenary', { city: FLUEN, merc: BARREL }, poor, ['no'])
    await done
    expect(player.offered[0][0]).toMatchObject({ key: 'yes', disabled: '金が足りません' })
  })
})

describe('travelingMerchant', () => {
  const city = (state: GameState) => SCENES.travelingMerchant.sample!(state)!.city

  it('sells supplies, remembers the visit and greets differently the next time', async () => {
    const start = playing('carta')
    const first = run('travelingMerchant', { city: city(start) }, start, ['buy'])
    const bought = await first.done
    expect(bought.gold.carta).toBe(start.gold.carta - 200)
    expect(bought.cities[city(start)].storedSupplies).toBe(start.cities[city(start)].storedSupplies + 200)
    expect(flagOf(bought, 'travelingMerchant:met')).toBe(1)

    const second = run('travelingMerchant', { city: city(start) }, bought, ['decline'])
    const declined = await second.done
    expect(second.player.texts).toContain('おや、またお会いしましたな。これで2度目ですか。')
    expect(declined.gold.carta).toBe(bought.gold.carta)
    expect(flagOf(declined, 'travelingMerchant:met')).toBe(2)
  })

  it('takes a haggle or leaves offended, by chance', async () => {
    const start = playing('carta')
    // The first roll sets the supplies (200), the second the haggle
    const rolls = (...values: number[]) => () => values.shift() ?? 0
    const haggled = await run('travelingMerchant', { city: city(start) }, start, ['haggle'], rolls(0, 0.1)).done
    expect(haggled.gold.carta).toBe(start.gold.carta - 140)
    const offended = run('travelingMerchant', { city: city(start) }, start, ['haggle'], rolls(0, 0.9))
    const left = await offended.done
    expect(left.gold.carta).toBe(start.gold.carta)
    expect(flagOf(left, 'travelingMerchant:offended')).toBe(true)
    const again = run('travelingMerchant', { city: city(start) }, left, ['decline'])
    await again.done
    expect(again.player.texts).toContain('……前のように値切るのは、ご勘弁願いますよ。')
  })
})
