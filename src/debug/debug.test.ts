import { describe, expect, it, vi } from 'vitest'
import { addOrder, BALANCE, createGameStore, createInitialState, endFactionTurn, isMercenary, prisonersIn, researchOf, startConstruction, startNextBattle, wanderer, type GameStore } from '../game'
import { playing } from '../game/testing'
import { memoryStorage, SAVE_VERSION } from '../save'
import { setDialogueStarter } from '../scenes/playDialogue'
import { DEBUG_COMMANDS, type DebugContext } from './commands'
import { LineEditor } from './lineEditor'
import { DebugError, complete, completedWord, execute, helpLines, type DebugCommand } from './shell'
import { columns, displayWidth, table, wrapPosition } from './text'

const COMMANDS: readonly DebugCommand<null>[] = [
  { name: 'ping', summary: '応答する', args: [{ name: 'count', int: true, optional: true }], run: ([count]) => `pong ${count ?? 1}` },
  {
    name: 'item', summary: 'アイテム',
    subcommands: [{
      name: 'give', summary: '渡す',
      args: [{ name: 'item', candidates: () => [{ value: 'sword', label: '剣' }, { value: 'spear', label: '槍' }, { value: 'axe', label: '斧' }] }],
      run: ([item]) => `gave ${item}`,
    }],
  },
]

describe('shell', () => {
  it('runs a command and its subcommands, with the arguments checked', () => {
    expect(execute(COMMANDS, '  ping 3 ', null)).toEqual(['pong 3'])
    expect(execute(COMMANDS, 'ping', null)).toEqual(['pong 1'])
    expect(execute(COMMANDS, 'item give sword', null)).toEqual(['gave sword'])
    expect(execute(COMMANDS, '', null)).toEqual([])
  })

  it('takes a label for its value', () => {
    expect(execute(COMMANDS, 'item give 槍', null)).toEqual(['gave spear'])
  })

  it('gives the words left to an argument taking the rest', () => {
    const COMMANDS: readonly DebugCommand<null>[] = [{
      name: 'say', summary: '言う',
      args: [{ name: 'who', candidates: () => [{ value: 'me' }] }, { name: 'word', optional: true, rest: true, candidates: () => [{ value: 'hello' }, { value: 'bye' }] }],
      run: ([who, ...said]) => `${who}: ${said.join(' ')}`,
    }]
    expect(execute(COMMANDS, 'say me hello bye', null)).toEqual(['me: hello bye'])
    expect(execute(COMMANDS, 'say me', null)).toEqual(['me: '])
    expect(() => execute(COMMANDS, 'say me hello yo', null)).toThrow('word: yo はありません')
    expect(complete(COMMANDS, 'say me hello b', null).candidates.map((c) => c.value)).toEqual(['bye'])
    expect(helpLines(COMMANDS, 'say')[0]).toContain('say <who> [word…]')
  })

  it('tells what is wrong', () => {
    expect(() => execute(COMMANDS, 'nope', null)).toThrow(DebugError)
    expect(() => execute(COMMANDS, 'ping x', null)).toThrow('整数')
    expect(() => execute(COMMANDS, 'ping 1 2', null)).toThrow('使い方: ping [count]')
    expect(() => execute(COMMANDS, 'item', null)).toThrow('使い方: item <give>')
    expect(() => execute(COMMANDS, 'item give', null)).toThrow('使い方: item give <item>')
    expect(() => execute(COMMANDS, 'item give bow', null)).toThrow('bow')
  })

  it('completes commands, subcommands and arguments', () => {
    expect(complete(COMMANDS, '', null).candidates.map((c) => c.value)).toEqual(['ping', 'item'])
    expect(complete(COMMANDS, 'it', null).candidates.map((c) => c.value)).toEqual(['item'])
    expect(complete(COMMANDS, 'item ', null).candidates.map((c) => c.value)).toEqual(['give'])
    expect(complete(COMMANDS, 'item give s', null).candidates.map((c) => c.value)).toEqual(['sword', 'spear'])
    expect(complete(COMMANDS, 'item give 槍', null).candidates.map((c) => c.value)).toEqual(['spear'])
    expect(complete(COMMANDS, 'item give sword x', null).candidates).toEqual([])
    expect(complete(COMMANDS, 'nope x', null).candidates).toEqual([])
  })

  it('fills in one candidate with a space, and what many share', () => {
    expect(completedWord(complete(COMMANDS, 'it', null))).toBe('item ')
    expect(completedWord(complete(COMMANDS, 'item give s', null))).toBeNull()
    expect(completedWord({ word: 'c', candidates: [{ value: 'cities' }, { value: 'city' }] })).toBe('cit')
    expect(completedWord({ word: 'c', candidates: [{ value: 'cities.', partial: true }] })).toBe('cities.')
  })
})

describe('text', () => {
  it('counts CJK as two cells', () => {
    expect(displayWidth('aあ')).toBe(3)
    expect(table([['id', '勢力'], ['carta', 'カルタ']])).toEqual(['id     勢力', 'carta  カルタ'])
  })

  it('lays out as many columns as fit', () => {
    expect(columns(['aa', 'bb', 'cc'], 8)).toEqual(['aa  bb', 'cc'])
    expect(columns(['aaaaaaaaaa'], 4)).toEqual(['aaaaaaaaaa'])
  })

  it('wraps as the terminal does', () => {
    expect(wrapPosition('abc', 10)).toEqual({ row: 0, col: 3 })
    expect(wrapPosition('abcd', 4)).toEqual({ row: 0, col: 4 })
    expect(wrapPosition('abcde', 4)).toEqual({ row: 1, col: 1 })
    // A wide character that does not fit in the last cell
    expect(wrapPosition('abcあ', 4)).toEqual({ row: 1, col: 2 })
  })
})

describe('LineEditor', () => {
  it('edits around the cursor', () => {
    const editor = new LineEditor()
    editor.insert('acあ')
    editor.moveLeft()
    editor.moveLeft()
    editor.insert('b')
    expect(editor.line).toBe('abcあ')
    expect(editor.beforeCursor).toBe('ab')
    editor.backspace()
    editor.deleteForward()
    expect(editor.line).toBe('aあ')
    editor.killAfter()
    expect(editor.line).toBe('a')
  })

  it('replaces the word before the cursor', () => {
    const editor = new LineEditor()
    editor.insert('relic ad x')
    for (let i = 0; i < 2; i++) editor.moveLeft()
    editor.replaceBefore(2, 'add')
    expect(editor.line).toBe('relic add x')
    expect(editor.beforeCursor).toBe('relic add')
  })

  it('goes through the history and back to the line being typed', () => {
    const editor = new LineEditor(['one'])
    editor.insert('two')
    expect(editor.commit()).toBe('two')
    editor.insert('three')
    editor.previous()
    expect(editor.line).toBe('two')
    editor.previous()
    editor.previous()
    expect(editor.line).toBe('one')
    editor.next()
    editor.next()
    expect(editor.line).toBe('three')
  })

  it('keeps neither blank lines nor the same line twice', () => {
    const editor = new LineEditor(['one'])
    editor.insert('  ')
    editor.commit()
    editor.insert('one')
    editor.commit()
    expect(editor.history).toEqual(['one'])
  })
})

describe('commands', () => {
  function setup() {
    const store: GameStore = createGameStore(createInitialState(['carta']))
    const navigator = { current: { id: 'strategy', params: undefined }, goTo: vi.fn() } as const
    const storage = memoryStorage()
    const files = { write: vi.fn<(name: string, text: string) => void>(), pick: vi.fn<() => Promise<string | null>>() }
    const print = vi.fn<(lines: readonly string[], error?: boolean) => void>()
    const context: DebugContext = { store, storage, files, print, navigator: () => navigator, clear: vi.fn(), close: vi.fn() }
    return { store, navigator, context, storage, files, print, run: (line: string) => execute(DEBUG_COMMANDS, line, context) }
  }

  it('adds and sets gold, of the viewed faction unless told', () => {
    const { store, run } = setup()
    const before = store.getState().gold
    run('gold add 100')
    run('gold add 50 leonis')
    expect(store.getState().gold.carta).toBe(before.carta + 100)
    expect(store.getState().gold.leonis).toBe(before.leonis + 50)
    run('gold set 7 レオニス帝国')
    expect(store.getState().gold.leonis).toBe(7)
    run('gold add -100 leonis')
    expect(store.getState().gold.leonis).toBe(0)
  })

  it('adds a relic, broken unless told', () => {
    const { store, run } = setup()
    const count = store.getState().relics.carta.length
    expect(run('relic add rifle')).toEqual(['カルタ書院: 壊れたライフル を足した'])
    run('relic add rifle carta repaired')
    expect(store.getState().relics.carta.slice(count).map((item) => item.repaired)).toEqual([false, true])
  })

  it('puts a relic of the box on a knight and takes it off, whatever the turn, and shows what they wear', () => {
    const { store, run } = setup()
    // カルタ書院 starts with a repaired ライフル (carta-2) and a broken one (carta-0)
    expect(run('relic equip 016 carta-2').join('\n')).toContain('ライフル (carta-2) / 空き')
    expect(store.getState().relics.carta.find((item) => item.id === 'carta-2')?.equippedBy).toEqual({ characterId: '016', slot: 0 })
    expect(run('knight show 016').join('\n')).toContain('ライフル兵')
    expect(run('knight list carta').join('\n')).toContain('ライフル (carta-2)')
    expect(run('relic list carta').join('\n')).toContain('装備: エルヴィン・セレス')
    expect(() => run('relic equip 016 carta-0')).toThrow('修復されていない遺物です')
    expect(run('relic unequip 016').join('\n')).toContain('空き / 空き')
  })

  it('adds research points, fills and completes a technology with what it requires', () => {
    const { store, run } = setup()
    const tech = 'encirclement'
    expect(() => run('research fill')).toThrow(DebugError)
    run('research add 30')
    expect(researchOf(store.getState(), 'carta').carry).toBe(30)
    run(`research complete ${tech}`)
    const research = researchOf(store.getState(), 'carta')
    expect(research.researched.at(-1)).toBe(tech)
    expect(research.researched.length).toBeGreaterThan(1)
  })

  it('sets a number of a city, morale up to its most', () => {
    const { store, run } = setup()
    run('city set P012 troops 1234')
    run('city set P012 morale 1000')
    expect(store.getState().cities.P012.troops).toBe(1234)
    expect(store.getState().cities.P012.troopMorale).toBe(100)
    expect(() => run('city set P012 nothing 1')).toThrow(DebugError)
  })

  it('summons a unit without a relic, lists it and changes its HP and name', () => {
    const { store, run } = setup()
    expect(run('summon list')).toEqual(['召喚ユニットはいません'])
    expect(run('relic summon P012 golem').join('\n')).toMatch(/HP\s+800\/800/)
    const [id] = Object.keys(store.getState().summons)
    expect(store.getState().characters[id]).toEqual({ cityId: 'P012', factionId: 'carta' })
    expect(run('summon list carta').join('\n')).toContain('ゴーレム')
    expect(run('knight list carta').join('\n')).toContain('HP 800/800')
    expect(run(`summon hp ${id} 123`)).toEqual([`${store.getState().summons[id].name} の HP: 123/800`])
    run(`summon hp ${id} 9999`)
    expect(store.getState().summons[id].hp).toBe(800)
    run(`summon name ${id} ガルム`)
    expect(store.getState().summons[id].name).toBe('ガルム')
    expect(() => run('relic summon P012 rifle')).toThrow()
    expect(() => run('summon hp 015 1')).toThrow(DebugError)
  })

  it('fills what a city builds, and shows the relic a building uses', () => {
    const { store, run } = setup()
    store.update(() => playing('carta'))
    expect(() => run('city fill P012')).toThrow('何も建設していません')
    run('relic add ballista carta repaired')
    run('gold set 5000')
    store.update((s) => startConstruction(s, 'P012', 'ballista'))
    expect(run('relic list carta').join('\n')).toContain('建設中: フルーエン')
    expect(run('city fill P012').join('\n')).toMatch(/バリスタ（遺物 relic-\d+） 900\/900/)
    const { construction } = store.getState().cities.P012
    expect(construction!.investedSupplies).toBe(construction!.requiredSupplies)
  })

  it('shows the mercenaries and changes their soldiers and the standing', () => {
    const { store, run } = setup()
    const list = run('mercenary list').join('\n')
    expect(list).toContain('ドゥンダリン盾隊')
    expect(list).toContain('市場')
    expect(list).toContain('フルーエン')
    expect(run('mercenary soldiers 042 120')).toEqual(['ドゥンダリン盾隊 の兵数: 120'])
    expect(run('mercenary list').join('\n')).toContain('回復中')
    run('mercenary soldiers 042 99999')
    expect(store.getState().mercenaries['042'].soldiers).toBe(600)
    expect(run('mercenary standing')).toEqual(['カルタ書院 の友好度: 0'])
    expect(run('mercenary standing 40 leonis')).toEqual(['レオニス帝国 の友好度: 40'])
    run('mercenary standing 1000 leonis')
    expect(store.getState().mercenaryStanding.leonis).toBe(100)
    expect(() => run('mercenary soldiers 015 1')).toThrow(DebugError)
  })

  it('shows those wandering, and where a knight is', () => {
    const { store, run } = setup()
    store.update((s) => ({ ...s, characters: Object.fromEntries(Object.entries(s.characters).filter(([id, c]) => !c.roaming || isMercenary(id))) }))
    expect(run('wanderer list')).toEqual(['放浪の騎士はいません'])
    store.update((s) => ({ ...s, characters: { ...s.characters, '015': wanderer('P012', 'leonis') } }))
    const list = run('wanderer list').join('\n')
    expect(list).toContain('フルーエン')
    expect(list).toContain('レオニス帝国')
    const shown = run('knight show 015').join('\n')
    expect(shown).toContain('放浪')
    expect(shown).toContain('怨恨勢力')
  })

  it('takes a knight prisoner in a city of another faction, but not a mercenary nor into their own', () => {
    const { store, run } = setup()
    const served = store.getState().characters['015'].cityId!
    expect(() => run(`knight imprison 015 ${served}`)).toThrow(DebugError)
    expect(() => run('knight imprison 042 P004')).toThrow(DebugError)
    expect(run('knight imprison 015 P004')[0]).toContain('捕虜にした')
    expect(store.getState().characters['015']).toEqual({ cityId: 'P004', factionId: 'carta', prisoner: true, capturedTurn: 1 })
    expect(prisonersIn(store.getState(), 'P004')).toEqual(['015'])
    const { governor, officers } = store.getState().cities[served].assignments
    expect([governor, ...Object.values(officers).flat()]).not.toContain('015')
    expect(run('knight show 015').join('\n')).toContain('捕虜')
  })

  it('orders, cancels and weighs what to do with prisoners, executes them, and shows the heads of the factions and the records', () => {
    const { store, run } = setup()
    store.update(() => playing('carta'))
    run('knight imprison 062 P026')
    run('knight imprison 039 P012')
    expect(run('prisoner list').join('\n')).toMatch(/062.*マグダ.*カルタ書院.*レオニス帝国.*1ヶ月目/)
    expect(run('prisoner chance 039').join('\n')).toContain('君主は登用できません')
    expect(run('prisoner chance 062').join('\n')).toContain('ユッタ・ファーン')
    expect(run('prisoner chance 062 061').join('\n')).toMatch(/関係（sister）\s+\+30%/)
    expect(run('prisoner persuade 062 136')[0]).toContain('説得を予約した')
    expect(run('prisoner list carta').join('\n')).toContain('登用（説得役 ヨナス・ラウファー）')
    expect(() => run('prisoner release 062')).toThrow('登用を予約しています')
    run('prisoner cancel 062')
    run('prisoner release 062')
    expect(store.getState().prisonerOrders).toEqual([expect.objectContaining({ kind: 'release', prisoner: '062' })])
    expect(run('prisoner months 039 4')).toEqual(['マクシミリアン・レオニス十三世: 捕縛から4ヶ月目'])
    expect(run('prisoner execute 039').join('\n')).toMatch(/レオニス帝国 の君主: (ヨハン|ヴィクトリア)/)
    expect(run('faction ruler leonis').join('\n')).toMatch(/ヨハン|ヴィクトリア/)
    expect(run('prisoner history').join('\n')).toMatch(/処断\s+マクシミリアン.*4ヶ月目/)
    run('faction succeed 017 leonis')
    expect(store.getState().rulers.leonis).toBe('017')
  })

  it('shows what there is', () => {
    const { run } = setup()
    for (const line of ['help', 'help relic', 'status', 'faction list', 'faction show', 'research list', 'relic list', 'city list carta', 'city show P012', 'knight show 001']) {
      expect(run(line).length).toBeGreaterThan(0)
    }
    expect(JSON.parse(run('state cities.P012').join('\n')).population).toBeGreaterThan(0)
    expect(() => run('state nothing')).toThrow(DebugError)
  })

  it('ends the turn, and refuses a battle that is not there', () => {
    const { store, run } = setup()
    const first = store.getState().activeFaction
    run('turn end')
    expect(store.getState().activeFaction).not.toBe(first)
    expect(() => run('battle win attacker')).toThrow('進行中の戦闘はありません')
  })

  it('shows the chronicle: a city\'s numbers and formulas, the battles and a knight\'s', () => {
    const { store, run } = setup()
    expect(run('city log P012').join('\n')).toContain('数式はまだありません')
    expect(run('city history P012')).toHaveLength(2)
    expect(run('battle list')).toEqual(['戦闘の記録はありません'])
    expect(run('knight battles 016').join('\n')).toContain('参戦の記録はありません')
    // カルタ書院 invades アンバリア from フルーエン and wins
    store.update(() => {
      let state = addOrder(playing('carta'), { factionId: 'carta', from: 'P012', to: 'P004', commander: '015', knights: ['015', '016'] })
      while (state.phase === 'strategy') state = endFactionTurn(state)
      return startNextBattle(state)
    })
    const id = store.getState().march!.current!.id
    run('battle win attacker')
    expect(run('battle list').join('\n')).toContain('攻撃側（占領）')
    expect(run(`battle list ${id}`).join('\n')).toContain('攻撃側（軍団長）')
    expect(run('knight battles 016').join('\n')).toMatch(/アンバリア.*攻撃側.*勝ち.*残った/)
    expect(run('city history P004').join('\n')).toContain('カルタ書院が占領（レオニス帝国から）')
    // The economy run starting turn 2 leaves its formulas
    store.update((s) => { while (s.turn === 1) s = s.phase === 'strategy' ? endFactionTurn(s) : startNextBattle(s); return s })
    expect(run('city log P012').join('\n')).toContain('第2ターン')
    expect(run('city history P012')).toHaveLength(3)
  })

  it('writes, lists, loads and deletes a save, and starts a new game', () => {
    const { store, run } = setup()
    expect(run('save list')[0]).toBe('セーブはありません')
    run('gold set 4321')
    expect(run('save write slot-03')[0]).toContain('slot-03 に保存した')
    expect(run('save list').join('\n')).toMatch(new RegExp(`slot-03\\s+${SAVE_VERSION}\\s+1\\s`))
    run('gold set 5')
    expect(run('save load slot-03')).toEqual(['slot-03 を読み込んだ（第1ターン）'])
    expect(store.getState().gold.carta).toBe(4321)
    expect(store.getEpoch()).toBe(1)
    expect(() => run('save load slot-04')).toThrow('slot-04 にセーブはありません')
    run('save delete slot-03')
    expect(run('save list')[0]).toBe('セーブはありません')
    expect(run('save size').length).toBeGreaterThan(4)
    run('game new leonis')
    expect(store.getState().playerFactions).toEqual(['leonis'])
    expect(store.getState().gold.carta).not.toBe(4321)
    expect(store.getEpoch()).toBe(2)
  })

  it('writes the game out as a file, and loads one picked: the same state, or told why not', async () => {
    const { store, run, files, print } = setup()
    run('gold set 4321')
    expect(run('save export')[0]).toMatch(/^nordencult-t001-\d{8}-\d{4}\.json に書き出した$/)
    const [name, text] = files.write.mock.calls[0]
    expect(name).toMatch(/\.json$/)
    expect(JSON.parse(text)).toMatchObject({ format: 'nordencult-save', meta: { turn: 1 }, state: { gold: { carta: 4321 } } })
    const saved = store.getState()

    run('gold set 5')
    files.pick.mockResolvedValueOnce(text)
    expect(run('save import')).toEqual(['ファイルを選ぶと読み込む'])
    await vi.waitFor(() => expect(print).toHaveBeenCalledWith(['ファイルを読み込んだ（第1ターン）']))
    expect(store.getState()).toEqual(saved)
    expect(store.getEpoch()).toBe(1)

    files.pick.mockResolvedValueOnce('nonsense')
    run('save import')
    await vi.waitFor(() => expect(print).toHaveBeenCalledWith([expect.stringContaining('ファイルを読み込めません')], true))
    files.pick.mockResolvedValueOnce(null)
    run('save import')
    await vi.waitFor(() => expect(print).toHaveBeenCalledWith(['ファイルは選ばれなかった']))
    expect(store.getEpoch()).toBe(1)
  })

  it('goes to a scene', () => {
    const { navigator, run } = setup()
    run('scene title')
    expect(navigator.goTo).toHaveBeenCalledWith('title')
  })

  it('completes the game data and the paths of the state', () => {
    const { context } = setup()
    expect(complete(DEBUG_COMMANDS, 'relic add ', context).candidates.length).toBeGreaterThan(0)
    expect(complete(DEBUG_COMMANDS, 'gold add 100 car', context).candidates.map((c) => c.value)).toEqual(['carta'])
    expect(complete(DEBUG_COMMANDS, 'city show アシュ', context).candidates.map((c) => c.value)).toEqual(['P000'])
    expect(completedWord(complete(DEBUG_COMMANDS, 'state citie', context))).toBe('cities.')
    expect(completedWord(complete(DEBUG_COMMANDS, 'state cities.P012.popu', context))).toBe('cities.P012.population ')
    expect(complete(DEBUG_COMMANDS, 'state cities.P01', context).candidates.every((c) => c.partial)).toBe(true)
  })

  it('lists and plays the dialogue scenes, the input left out from their samples', () => {
    const { run, context } = setup()
    const start = vi.fn(async () => true)
    setDialogueStarter(start)
    try {
      expect(run('dialogue list').join('\n')).toMatch(/hireMercenary.*傭兵を雇う/)
      run('dialogue play travelingMerchant')
      expect(start).toHaveBeenLastCalledWith('travelingMerchant', { city: expect.any(String) })
      run('dialogue play hireMercenary merc=101 city=P012')
      expect(start).toHaveBeenLastCalledWith('hireMercenary', { city: 'P012', merc: '101' })
      expect(context.close).toHaveBeenCalled()
      expect(() => run('dialogue play hireMercenary price=3')).toThrow(DebugError)
      expect(complete(DEBUG_COMMANDS, 'dialogue play hireMercenary me', context).candidates.map((c) => c.value)).toEqual(['merc='])
      expect(complete(DEBUG_COMMANDS, 'dialogue play hireMercenary merc=10', context).candidates[0].value).toMatch(/^merc=10\d$/)
    } finally {
      setDialogueStarter(null)
    }
  })

  it('sets, lists and clears the flags', () => {
    const { store, run } = setup()
    expect(run('flag list')).toEqual(['フラグはありません'])
    run('flag set travelingMerchant:met 2')
    run('flag set travelingMerchant:offended true')
    expect(store.getState().flags).toEqual({ 'travelingMerchant:met': 2, 'travelingMerchant:offended': true })
    expect(run('flag list').join('\n')).toMatch(/travelingMerchant:met\s+2/)
    run('flag clear travelingMerchant:met')
    expect(store.getState().flags).toEqual({ 'travelingMerchant:offended': true })
    expect(() => run('flag set met yes')).toThrow(DebugError)
    expect(() => run('flag set met 1')).toThrow('<シーン id>:<名前>')
  })

  it('shows a knight\'s growth, adds experience, injures, sickens and heals them (M012)', () => {
    const { store, run } = setup()
    expect(run('knight growth 016').join('\n')).toMatch(/成長度\s+3（倍率 10・既定）/)
    expect(run(`knight exp 016 cavalry ${BALANCE.UNIT_LEVEL_EXP[0]}`)[0]).toContain('騎兵 LV1')
    expect(store.getState().characters['016'].growth?.combat.cavalry).toBe(BALANCE.UNIT_LEVEL_EXP[0])
    expect(run('knight exp 016 domestic 10')[0]).toContain('内政の経験値 10')
    expect(() => run('knight exp 016 landsknecht 10')).toThrow(DebugError)
    run('knight injure 016')
    expect(store.getState().characters['016'].conditions?.injured?.until).toBe(1 + BALANCE.INJURY_MONTHS)
    run('knight sicken 016 1')
    expect(run('knight growth 016').join('\n')).toContain('負傷（あと3ヶ月）・病気（あと1ヶ月）')
    run('knight heal 016')
    expect(store.getState().characters['016'].conditions).toBeUndefined()
    expect(run('merit last')).toEqual(['直前の戦闘はありません'])
  })

  it('lists every command in help', () => {
    expect(helpLines(DEBUG_COMMANDS).length).toBe(DEBUG_COMMANDS.length)
  })
})
