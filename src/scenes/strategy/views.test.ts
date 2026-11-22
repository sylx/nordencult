import { describe, expect, it, vi } from 'vitest'
import { addOrder, afflict, assign, BALANCE, debugAddRelic, runEconomy, setAffairsBudget, defaultUnitType, endFactionTurn, equipRelic, hireMercenary, orderProblem, relicsOf, requestPapalRepair, startConstruction, summonRelic, startRelicProduction, startRelicRepair, withRelics, type GameState } from '../../game'
import { NO_SUMMONS, playing } from '../../game/testing'
import { CHARACTER_MAP } from '../../data/character'
import { RELIC_MAP, relicRarity } from '../../data/relics'
import { UNIT_TYPE_MAP } from '../../data/unitTypes'
import { buildOptions, cityView, domesticChanges, domesticStats, equipCandidatesView, factionSummary, equipOptionsView, eventView, knightView, mercenaryContracts, mercenaryOffers, relicOptions, relicProductionsView, relicsView, relicWorkLabel } from './views'

// Neither is drawn here: the battle's runtime needs a window, and the picture of a knight its sheets
vi.mock('@norden/battle-runtime', () => ({}))
vi.mock('../../components/CharacterImage', () => ({ CharacterImage: () => null }))

const FLUEN = 'P012' // カルタ書院
const SILVA = 'P026' // カルタ書院
const AMBARIA = 'P004' // レオニス帝国
const RIFLE = 'carta-0'
const BALLISTA = 'carta-1'

const researched = (state: GameState, ...techs: string[]): GameState =>
  ({ ...state, research: { ...state.research, carta: { ...state.research.carta, researched: techs } } })

describe('the relic screen', () => {
  it('shows the box with what can be done with each relic and why not', () => {
    const [rifle, ballista] = relicsView(playing('carta'), 'carta', FLUEN)
    expect(rifle).toMatchObject({
      id: RIFLE, status: 'broken', name: '壊れたライフル', rarity: relicRarity(RELIC_MAP.rifle, false), useLabel: '装備', dismantle: { points: RELIC_MAP.rifle.dismantlePoints },
      repair: { supplies: RELIC_MAP.rifle.repair!.supplies, gold: RELIC_MAP.rifle.repair!.gold, unavailableReason: '技術「ライフル」の研究が必要です' },
      papalRepair: { unavailableReason: undefined },
    })
    expect(rifle.image).toMatchObject({ ...RELIC_MAP.rifle.brokenSprite, width: 256, height: 384 })
    expect(ballista.repair?.unavailableReason).toBeUndefined()
    expect(ballista.repair?.turns).toBeGreaterThan(0)
    expect(relicsView(playing('carta'), 'carta', AMBARIA)[1].repair?.unavailableReason).toBe('自勢力の都市ではありません')
  })

  it('asks 法王府\'s price, cheaper the nearer the faction is to the technology, with no note on it', () => {
    // ライフル (550): 物理文明, 火薬 and ライフル, 700 research points short at most
    const papal = (state: GameState) => relicsView(state, 'carta', FLUEN)[0].papalRepair
    expect(papal(researched(playing('carta')))).toEqual({ gold: Math.ceil(550 * 3.5), unavailableReason: undefined })
    expect(papal(researched(playing('carta'), 'physical_civ', 'gunpowder', 'rifle'))).toEqual({ gold: Math.ceil(550 * 2.5), unavailableReason: undefined })
  })

  it('shows those being repaired or produced in the cities, and 法王府\'s', () => {
    let state = researched(playing('carta'), 'physical_civ', 'gunpowder', 'rifle', 'rifle_production')
    state = startRelicRepair(state, FLUEN, BALLISTA)
    state = startRelicProduction(state, SILVA, 'rifle')
    state = requestPapalRepair(state, 'carta', RIFLE)
    const brokenRifle = relicRarity(RELIC_MAP.rifle, false)
    const brokenBallista = relicRarity(RELIC_MAP.ballista, false)
    expect(relicsView(state, 'carta', FLUEN).map(({ status, name, cityName, rarity }) => [status, name, cityName, rarity])).toEqual([
      ['papalRepair', '壊れたライフル', undefined, brokenRifle], ['repaired', 'ライフル', undefined, RELIC_MAP.rifle.rarity],
      ['repairing', '壊れたバリスタ', 'フルーエン', brokenBallista], ['producing', 'ライフル', cityView(state, SILVA).name, RELIC_MAP.rifle.rarity],
    ])
  })

  it('lists what the faction can produce, with why not in the city', () => {
    expect(relicProductionsView(playing('carta'), 'carta', FLUEN)).toEqual([])
    const state = startRelicRepair(researched(playing('carta'), 'fire_magic'), FLUEN, BALLISTA)
    expect(relicProductionsView(state, 'carta', FLUEN)).toEqual([expect.objectContaining({ id: 'grimoire_flame_lance', unavailableReason: 'ほかの遺物を修復中です' })])
    expect(relicProductionsView(state, 'carta', SILVA)[0].unavailableReason).toBeUndefined()
  })
})

describe('equipment', () => {
  // カルタ書院 starts with a repaired ライフル (carta-2); エルヴィン (016), ルカ (027) and クラリス (015) serve in フルーエン
  const REPAIRED_RIFLE = 'carta-2'
  const worn = () => equipRelic(playing('carta'), '027', 1, REPAIRED_RIFLE)

  it('shows a knight\'s slots, which change only in their faction\'s turn', () => {
    expect(knightView(playing('carta'), '016').equipment).toEqual({ slots: [null, null], unavailableReason: undefined })
    const state = worn()
    expect(knightView(state, '027').equipment?.slots[1]).toMatchObject({ id: REPAIRED_RIFLE, name: 'ライフル', effects: ['ライフル兵を編成可能'] })
    expect(knightView(endFactionTurn(state), '027').equipment?.unavailableReason).toBe('手番ではありません')
    expect(knightView(state, '013').equipment).toBeUndefined()
    expect(knightView(addOrder(state, { factionId: 'carta', from: FLUEN, to: AMBARIA, commander: '027', knights: ['027'] }), '027').equipment?.unavailableReason)
      .toBe('侵攻予約中は装備を変えられません')
  })

  it('shows the relic worn, by whom, what it gives, and putting it on or taking it off', () => {
    const rifle = relicsView(worn(), 'carta', FLUEN).find((relic) => relic.id === REPAIRED_RIFLE)
    expect(rifle).toMatchObject({
      status: 'equipped', wearerName: 'ルカ・シルヴァ', effects: ['ライフル兵を編成可能', '魔術師以外が装備できる'],
      equip: { unavailableReason: undefined }, unequip: { unavailableReason: undefined },
    })
    const broken = relicsView(worn(), 'carta', FLUEN).find((relic) => relic.id === RIFLE)
    expect(broken?.equip).toBeUndefined()
    expect(relicsView(endFactionTurn(worn()), 'carta', FLUEN).find((relic) => relic.id === REPAIRED_RIFLE)?.equip?.unavailableReason).toBe('手番ではありません')
  })

  it('lists the relics for a slot, who wears each and why one cannot go in it', () => {
    const state = debugAddRelic(worn(), 'carta', 'grimoire_flame_lance', true)
    const grimoire = relicsOf(state, 'carta').at(-1)!.id
    expect(equipOptionsView(state, '016', 0).map(({ id, label, disabledReason }) => [id, label, disabledReason])).toEqual([
      [REPAIRED_RIFLE, 'ルカ・シルヴァが装備中', undefined],
      [grimoire, '魔法: フレイムランス・知力 70 以上の魔術師が装備できる', '魔術師だけが装備できます'],
    ])
  })

  it('lists the knights a relic can be put on, the one wearing it and those who cannot with why', () => {
    const candidates = equipCandidatesView(worn(), 'carta', REPAIRED_RIFLE)
    const of = (id: string) => candidates.find((c) => c.knight.id === id)!
    expect(of('016')).toMatchObject({ unavailableReason: undefined, slots: [{ relic: null }, { relic: null }] })
    expect(of('027')).toMatchObject({ unavailableReason: '装備しています', slots: [{ relic: null }, { relic: { id: REPAIRED_RIFLE } }] })
    expect(candidates.map((c) => c.knight.id)).not.toContain('013')
  })
})

describe('summoned units', () => {
  /** カルタ書院 with a ドラゴン's relic repaired, and its id */
  const withEgg = () => {
    const state = debugAddRelic(playing('carta'), 'carta', 'dragon', true)
    return { state, itemId: relicsOf(state, 'carta').at(-1)!.id }
  }
  const summoned = () => {
    const { state, itemId } = withEgg()
    return summonRelic(state, FLUEN, itemId, () => 0.5)
  }

  it('offers to summon with a summon relic, saying what it summons and why it cannot', () => {
    const { state, itemId } = withEgg()
    const egg = relicsView(state, 'carta', FLUEN).find((relic) => relic.id === itemId)
    expect(egg).toMatchObject({ status: 'repaired', effects: ['ドラゴンの部隊を召喚する（HP 600）'], summon: { unavailableReason: undefined } })
    expect(relicsView(state, 'carta', AMBARIA).find((relic) => relic.id === itemId)?.summon?.unavailableReason).toBe('自勢力の都市ではありません')
    expect(relicsView(state, 'carta', FLUEN).find((relic) => relic.id === RIFLE)?.summon).toBeUndefined()
  })

  it('shows one with its HP, attack and defense in place of its abilities, of type 召喚, with no slots', () => {
    const { state, id } = summoned()
    const view = knightView(state, id)
    expect(view).toMatchObject({
      name: state.summons[id].name, subtitle: '召喚', defaultUnitType: 'dragon', unitTypes: ['dragon'],
      summon: { hp: 600, maxHp: 600, attack: 172, defense: 185, morale: 70, relicName: 'ドラゴン', relicDescription: RELIC_MAP.dragon.description },
      stats: [{ label: 'HP', value: 600, max: 600 }, { label: '攻撃力', value: 172, max: Infinity }, { label: '防御力', value: 185, max: Infinity }],
    })
    expect(view.abilities).toBeUndefined()
    expect(view.mercenary).toBeUndefined()
    expect(view.equipment).toBeUndefined()
    expect(cityView(state, FLUEN).knights?.map((knight) => knight.id)).toContain(id)
  })

  it('is no one to put a relic on', () => {
    const { state, id } = summoned()
    expect(equipCandidatesView(state, 'carta', 'carta-2').map((c) => c.knight.id)).not.toContain(id)
  })
})

describe('the domestic screen', () => {
  it('offers the relics the faction has the technology for', () => {
    const state = playing('carta')
    expect(relicOptions(state, FLUEN).map(({ id, kind, name }) => [id, kind, name])).toEqual([[BALLISTA, 'relicRepair', '壊れたバリスタ']])
    const skilled = researched(state, 'rifle', 'rifle_production')
    expect(relicOptions(skilled, FLUEN).map(({ id, kind }) => [id, kind])).toEqual([[RIFLE, 'relicRepair'], [BALLISTA, 'relicRepair'], ['rifle', 'relicProduction']])
  })

  it('shows a relic being repaired as the city\'s construction, keeping the buildings on offer', () => {
    const state = startRelicRepair(playing('carta'), FLUEN, BALLISTA)
    expect(cityView(state, FLUEN).buildings?.construction).toMatchObject({
      kind: 'relicRepair', building: { id: 'ballista', name: '壊れたバリスタ' }, invested: 0, required: RELIC_MAP.ballista.repair!.supplies,
    })
    const option = buildOptions(state, FLUEN).find((b) => !b.locked)
    expect(option?.unavailableReason).toBe('ほかの遺物を修復中です')
  })

  describe('a building using a relic (施設の遺物)', () => {
    /** カルタ書院's バリスタ repaired, and the gold to build */
    const ready = (): GameState => {
      const state = playing('carta')
      const repaired = withRelics(state, 'carta', relicsOf(state, 'carta').map((i) => (i.id === BALLISTA ? { ...i, repaired: true } : i)))
      return { ...repaired, gold: { ...repaired.gold, carta: 10000 } }
    }
    const ballistaIn = (state: GameState, cityId: string) => buildOptions(state, cityId).find((b) => b.id === 'ballista')

    it('is offered with the relic it uses once the faction has it repaired', () => {
      expect(ballistaIn(playing('carta'), FLUEN)).toMatchObject({ locked: true, unavailableReason: '遺物「バリスタ」が必要です' })
      expect(ballistaIn(ready(), FLUEN)).toMatchObject({ locked: false, relicNote: '遺物：バリスタを 1 つ使用' })
      expect(ballistaIn(ready(), FLUEN)?.unavailableReason).toBeUndefined()
    })

    it('shows the relic in use in the construction, the box and the other cities', () => {
      const state = startConstruction(ready(), FLUEN, 'ballista')
      expect(cityView(state, FLUEN).buildings?.construction).toMatchObject({ kind: 'building', building: { id: 'ballista' }, relicNote: '遺物：バリスタを使用中' })
      expect(ballistaIn(state, SILVA)?.unavailableReason).toBe('遺物「バリスタ」はほかの都市の建設に使っています')
      expect(relicsView(state, 'carta', FLUEN).find((r) => r.id === BALLISTA)).toMatchObject({ status: 'building', cityName: 'フルーエン', buildingName: 'バリスタ' })
      expect(relicsView(ready(), 'carta', FLUEN).find((r) => r.id === BALLISTA)).toMatchObject({ status: 'repaired', buildingName: 'バリスタ' })
    })
  })
})

describe('the changes since the last turn', () => {
  const grown = () => {
    let state = assign(playing('carta'), FLUEN, '016', 'recruitment')
    state = setAffairsBudget(state, FLUEN, 'recruitment', 500)
    return runEconomy({ ...state, turn: 2 }, 2, () => 0)
  }

  it('tells the player\'s cities\' changes on the screens, not the others\'', () => {
    const state = grown()
    const troops = state.lastEconomy!.cities[FLUEN].changes!.find((change) => change.stat === 'troops')!
    expect(domesticChanges(state, FLUEN).troops).toEqual({ delta: troops.after - troops.before, parts: troops.parts })
    expect(cityView(state, FLUEN).changes?.troops).toEqual(domesticChanges(state, FLUEN).troops)
    expect(cityView(state, FLUEN).stats?.map((stat) => stat.change?.delta))
      .toEqual(domesticStats(state, FLUEN).slice(0, 2).map((stat) => stat.change?.delta))
    expect(cityView(state, AMBARIA).changes).toBeUndefined()
    expect(cityView(state, AMBARIA).stats?.every((stat) => stat.change === undefined)).toBe(true)
    // Not this turn's run (e.g. a save of an older turn): nothing told
    expect(domesticChanges({ ...state, turn: 3 }, FLUEN).troops).toBeUndefined()
  })

  it('adds the cities\' changes up on the faction bar, with the treasury\'s income and payments', () => {
    const state = grown()
    const { changes } = factionSummary(state)
    const economy = state.lastEconomy!.factions.carta
    expect(changes?.gold).toEqual({
      delta: economy.after - economy.before,
      parts: expect.arrayContaining([{ label: '収入', value: `+${economy.income.toLocaleString('ja-JP')}` }]),
    })
    const fluen = domesticChanges(state, FLUEN).troops!.delta
    expect(fluen).toBeGreaterThan(0)
    expect(changes?.troops?.parts).toContainEqual({ label: 'フルーエン', value: `+${fluen.toLocaleString('ja-JP')}` })
    expect(changes?.troops?.delta).toBe(changes?.troops?.parts?.reduce((sum, part) => sum + Number(part.value.replace(/[+,]/g, '')), 0))
    expect(factionSummary({ ...state, turn: 3 }).changes).toBeUndefined()
  })
})

describe('the mercenaries', () => {
  const BARREL = '042' // ドゥンダリン盾隊 (2000 gold, 600 soldiers), in フルーエン
  /** カルタ書院 playing, フルーエン with a 酒場 to hire mercenaries at */
  const withTavern = (): GameState => {
    const state = playing('carta')
    return { ...state, cities: { ...state.cities, [FLUEN]: { ...state.cities[FLUEN], buildings: [...state.cities[FLUEN].buildings, 'tavern'] } } }
  }
  const rich = (): GameState => {
    const state = withTavern()
    return { ...state, gold: { ...state.gold, carta: 100000 } }
  }

  it('offers those within reach, with their rank and why one cannot be talked to', () => {
    const offers = mercenaryOffers(rich(), FLUEN)
    expect(offers.find((o) => o.knight.id === BARREL)).toMatchObject({
      company: 'ドゥンダリン盾隊', unitType: UNIT_TYPE_MAP[defaultUnitType(NO_SUMMONS, BARREL)].name, soldiers: 600, maxSoldiers: 600, rank: 'C', cityName: 'フルーエン',
    })
    expect(offers.find((o) => o.knight.id === BARREL)).not.toHaveProperty('fee')
    // Short of gold, the contract can still be talked over: the hiring scene tells it
    const poor = withTavern()
    const none = { ...poor, gold: { ...poor.gold, carta: 0 } }
    expect(mercenaryOffers(none, FLUEN).find((o) => o.knight.id === BARREL)?.unavailableReason).toBeUndefined()
    // Those who will not sign can still be talked to: they turn the faction away in the hiring scene
    const proud = { ...rich(), mercenaryStanding: { carta: -100 } }
    expect(mercenaryOffers(proud, FLUEN).find((o) => o.knight.id === BARREL)?.unavailableReason).toBeUndefined()
  })

  it('marks a mercenary in the city they serve in, and lists their contract', () => {
    const state = hireMercenary(rich(), FLUEN, BARREL)
    expect(cityView(state, FLUEN).knights?.find((k) => k.id === BARREL)?.mercenary).toMatchObject({ company: 'ドゥンダリン盾隊', soldiers: 600, maxSoldiers: 600, monthly: 334, months: 0 })
    expect(knightView(rich(), BARREL).mercenary?.monthly).toBeUndefined()
    expect(knightView(state, '015').mercenary).toBeUndefined()
    expect(mercenaryContracts(state, 'carta')).toMatchObject([{
      company: 'ドゥンダリン盾隊', unitType: UNIT_TYPE_MAP[defaultUnitType(NO_SUMMONS, BARREL)].name, unitImage: expect.any(String), cityName: 'フルーエン', rank: 'C', monthly: 334, months: 0,
    }])
    expect(orderProblem(state, { factionId: 'carta', from: FLUEN, to: AMBARIA, commander: BARREL, knights: [BARREL] })).toBe('傭兵は軍団長になれません')
  })
})

describe('the notices', () => {
  it('tells a renewal asked for and a contract ended for want of the fee', () => {
    const renewal = eventView({ id: 'e', kind: 'mercenaryRenewal', turn: 7, factionId: 'carta', characterId: '042', gold: 500 })
    expect(renewal).toMatchObject({ title: '傭兵の契約更新', details: [{ label: '更新料', value: '金 500' }], knights: ['042'] })
    expect(eventView({ id: 'e', kind: 'mercenaryUnpaid', turn: 7, factionId: 'carta', characterId: '042' }).message).toContain('ドゥンダリン盾隊')
  })

  it('tells a head succeeded, and a faction fallen with nobody to succeed its head', () => {
    const succeeded = eventView({ id: 'e', kind: 'rulerSucceeded', turn: 3, factionId: 'leonis', characterId: '041', previous: '039' })
    expect(succeeded).toMatchObject({
      title: '君主の継承', message: 'ヨハン・レオニスがレオニス帝国の皇帝を継ぎました。', details: [{ label: '先代', value: 'マクシミリアン・レオニス十三世' }], knights: ['041'],
    })
    expect(succeeded.cutIn).toBeUndefined()
    const collapsed = eventView({ id: 'e', kind: 'factionCollapsed', turn: 3, factionId: 'sede', ruler: '001', by: 'leonis', cities: ['P000'] })
    expect(collapsed).toMatchObject({ cutIn: { template: 'faction_destruction', text: '法王府滅亡' }, title: '勢力滅亡' })
    expect(collapsed.details).toEqual([
      { label: '処断された君主', value: 'セラフィナ・ルクス' }, { label: '処断した勢力', value: 'レオニス帝国' }, { label: '中立になった都市', value: expect.any(String) },
    ])
    expect(eventView({ id: 'e', kind: 'factionCollapsed', turn: 3, factionId: 'sede', ruler: null, by: null, cities: [] }).details)
      .toEqual([{ label: '中立になった都市', value: 'なし' }])
  })

  it('tells the knights grown by serving as lords and officers, or 鼓舞 learned by becoming 君主, and those healed', () => {
    const grew = eventView({ id: 'e', kind: 'knightGrew', turn: 4, factionId: 'carta', knights: [{ characterId: '029', gains: { politics: 1, charm: 1 }, newSkills: [] }] })
    expect(grew).toMatchObject({
      sound: 'develop', title: '騎士の成長', message: 'マルクス・カルタは内政に励み、成長しました。', details: [{ label: 'マルクス・カルタ', value: '政治 +1・魅力 +1' }], knights: ['029'],
    })
    const two = eventView({ id: 'e', kind: 'knightGrew', turn: 4, factionId: 'carta', knights: [
      { characterId: '029', gains: { politics: 1 }, newSkills: [] }, { characterId: '132', gains: { politics: 1 }, newSkills: ['inspire'] },
    ] })
    expect(two.message).toBe('内政に励んだ騎士 2人が成長しました。')
    expect(two.details[1]).toEqual({ label: 'ベルント・フレーサー', value: '政治 +1・鼓舞を習得' })
    expect(eventView({ id: 'e', kind: 'knightGrew', turn: 4, factionId: 'carta', knights: [{ characterId: '067', gains: {}, newSkills: ['inspire'] }] }).message)
      .toBe('ゲオルク・ラインフェルトが鼓舞を習得しました。')
    const healed = eventView({ id: 'e', kind: 'knightRecovered', turn: 4, factionId: 'carta', knights: [{ characterId: '016', conditions: ['injured'] }] })
    expect(healed).toMatchObject({ title: '騎士の回復', message: 'エルヴィン・セレスの負傷が治りました。', details: [{ label: 'エルヴィン・セレス', value: '負傷が治った' }] })
  })

  it('tells a relic completed with its picture repaired', () => {
    const inCity = eventView({ id: 'e', kind: 'relicCompleted', turn: 2, factionId: 'carta', relicId: 'rifle', cityId: FLUEN })
    expect(inCity).toMatchObject({ sound: 'complete', title: '遺物の完成', message: 'ライフルが完成しました。', details: [{ label: '場所', value: 'フルーエン' }, { label: '使い道', value: '装備' }] })
    expect(inCity.picture?.image).toMatchObject(RELIC_MAP.rifle.sprite!)
    const papal = eventView({ id: 'e', kind: 'relicCompleted', turn: 2, factionId: 'carta', relicId: 'rifle', cityId: null })
    expect(papal.details[0]).toEqual({ label: '場所', value: '法王府' })
  })

  it('names what was lost with a city', () => {
    expect(relicWorkLabel({ kind: 'relicRepair', relicId: 'rifle' })).toBe('壊れたライフルの修復')
    expect(relicWorkLabel({ kind: 'relicProduction', relicId: 'rifle' })).toBe('ライフルの生産')
    expect(relicWorkLabel({ kind: 'building', buildingId: 'gunship', relicItemId: 'relic-1' })).toBe('ガンシップの建設（遺物：ガンシップ）')
  })
})

describe('a knight\'s growth and conditions (M012)', () => {
  it('shows the abilities as they are now, those lowered marked, and 兵科 LV, 能力 and conditions; nothing of the experience', () => {
    const base = playing('carta')
    const grown: GameState = {
      ...base,
      characters: { ...base.characters, '015': { ...base.characters['015'], growth: { combat: { cavalry: BALANCE.UNIT_LEVEL_EXP[1] }, domestic: 0, gains: { leadership: 2 } } } },
    }
    const state = afflict(grown, '015', 'injured')
    const knight = knightView(state, '015')
    const data = CHARACTER_MAP['015']
    expect(knight.stats).toEqual([
      { label: '統率', value: Math.floor((data.leadership + 2) * 0.9), lowered: true },
      { label: '武力', value: Math.floor(data.strength * 0.8), lowered: true },
      { label: '知力', value: Math.floor(data.intelligence * 0.8), lowered: true },
    ])
    expect(knight.abilities?.politics).toBe(data.politics)
    expect(knight.growth).toEqual({
      unitLevels: [{ unitType: 'cavalry', name: '騎兵', level: 2 }],
      traits: ['専門: 物理文明'],
      conditions: [{ label: '負傷', months: BALANCE.INJURY_MONTHS }],
      lowered: ['intelligence', 'leadership', 'strength'],
    })
    expect(knight.badges?.map((b) => b.label)).toEqual(['負傷', '騎兵LV2', '専門: 物理文明'])
    // マルクス (029): 鼓舞, nothing lowered
    expect(knightView(base, '029')).toMatchObject({ growth: { traits: ['鼓舞'], conditions: [], lowered: [] } })
    expect(knightView(base, '029').stats?.every((s) => !s.lowered)).toBe(true)
  })
})
