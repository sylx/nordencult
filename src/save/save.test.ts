import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHARACTER_MAP, CHARACTER_START } from '../data/character'
import {
  abilitiesOf, addOrder, addPrisonerOrder, availableTechs, createGameStore, createInitialState, debugImprison, endFactionTurn, mustChooseResearch, resolveBattle, setAffairsBudget, setResearch, startNextBattle, wanderer,
  type GameState,
} from '../game'
import { executing, playing } from '../game/testing'
import { startAutosave } from './autosave'
import { pack, unpack } from './codec'
import { parseSave, SAVE_VERSION, toSave } from './format'
import { migrate, MIGRATIONS, type Migration } from './migrate'
import { autosaveOffSearch, isDebugStart, startSession } from './session'
import {
  AUTO_STORAGE_KEY, clearAuto, deleteSave, exportSave, hasAuto, listSaves, loadSave, MANUAL_SLOTS, mendChronicle, readAuto, readSave, SAVE_CAPACITY,
  savesSize, writeAuto, writeSave,
} from './slots'
import { memoryStorage } from './storage'
import { reconcile, saveProblems } from './validate'

const NOW = new Date('2026-11-15T05:00:00.000Z')
const FLUEN = 'P012'

/** The game with nobody playing, gone on to the start of `turn` */
function advance(turn: number): GameState {
  let state = createInitialState([])
  while (state.turn < turn) state = state.phase === 'strategy' ? endFactionTurn(state) : startNextBattle(state)
  return state
}

/** カルタ書院 took アンバリア on turn 1: a battle in the chronicle, prisoners, a city taken */
function fought(): GameState {
  let state = addOrder(playing('carta'), { factionId: 'carta', from: FLUEN, to: 'P004', commander: '015', knights: ['015', '016'] })
  while (state.phase === 'strategy') state = endFactionTurn(state)
  state = startNextBattle(state)
  return resolveBattle(state, state.march!.current!.id, 'attacker')
}

describe('the save format', () => {
  it('goes through JSON and comes back the same state, packed too', () => {
    const state = fought()
    const text = JSON.stringify(toSave(state, 'slot-01', NOW))
    const parsed = parseSave(text)
    expect(parsed).toMatchObject({ ok: true, value: { meta: { slot: 'slot-01', version: SAVE_VERSION, savedAt: NOW.toISOString(), turn: 1, phase: 'march', playerFactions: ['carta'] } } })
    expect(parsed.ok && parsed.value.state).toEqual(state)
    expect(unpack(pack(text))).toBe(text)
    expect(unpack(text)).toBe(text)
    expect(pack(text).length).toBeLessThan(text.length / 3)
  })

  it('counts the cities of the player\'s factions', () => {
    const state = fought()
    const owned = Object.values(state.cityOwners).filter((owner) => owner === 'carta').length
    expect(toSave(state, 'slot-01', NOW).meta.cities).toEqual({ carta: owned })
  })

  it('tells what is no save, and a save of another version', () => {
    expect(parseSave('nonsense')).toEqual({ ok: false, problem: expect.stringContaining('JSON') })
    expect(parseSave('{"format":"other"}')).toEqual({ ok: false, problem: 'このゲームのセーブではありません' })
    const file = toSave(createInitialState(), 'slot-01', NOW)
    expect(parseSave(JSON.stringify({ ...file, meta: { ...file.meta, version: SAVE_VERSION + 1 } }))).toEqual({ ok: false, problem: expect.stringContaining('新しい版') })
    expect(parseSave(JSON.stringify({ ...file, state: undefined }))).toEqual({ ok: false, problem: 'セーブの中身が欠けています' })
  })

  it('stays small as the game goes on: 120 turns fit a slot many times over', () => {
    const state = advance(120)
    expect(saveProblems(state)).toEqual([])
    const text = JSON.stringify(toSave(state, 'slot-01', NOW))
    expect(JSON.parse(text).state).toEqual(state)
    // Without battles: the room 50 slots have is 100,000 characters each
    expect(text.length).toBeLessThan(200_000)
    expect(pack(text).length).toBeLessThan(40_000)
  })
})

describe('saveProblems', () => {
  it('finds nothing wrong with a new game or one gone on with', () => {
    expect(saveProblems(createInitialState())).toEqual([])
    expect(saveProblems(fought())).toEqual([])
  })

  it('tells fields missing, numbers that are none and ids the data does not have', () => {
    const state = createInitialState()
    expect(saveProblems({ ...state, gold: undefined } as unknown as GameState)).toEqual(['gold がありません'])
    expect(saveProblems({ ...state, orders: {} as never })).toEqual(['orders の形が違います'])
    expect(saveProblems({ ...state, gold: { ...state.gold, carta: NaN } })).toEqual(['gold.carta が数ではありません'])
    expect(saveProblems({ ...state, cityOwners: { ...state.cityOwners, P999: 'carta' } })[0]).toContain('都市 P999 はデータにありません')
    expect(saveProblems({ ...state, characters: { ...state.characters, '016': { cityId: FLUEN, factionId: 'nobody' } } })[0]).toContain('勢力 nobody はデータにありません')
    expect(saveProblems({ ...state, characters: { ...state.characters, zzz: { cityId: null, factionId: null } } })).toEqual(['騎士 zzz はデータにありません'])
    const cities = Object.fromEntries(Object.entries(state.cities).filter(([id]) => id !== FLUEN))
    expect(saveProblems({ ...state, cities })).toContain(`都市 ${FLUEN} の状態がありません`)
    expect(saveProblems({ ...state, phase: 'march' })).toEqual(['進行フェーズの状態が食い違っています'])
  })
})

describe('the save slots', () => {
  it('writes a slot, lists it, reads the same state back and deletes it', () => {
    const storage = memoryStorage()
    const state = fought()
    expect(listSaves(storage)).toEqual([])
    const written = writeSave(storage, 'slot-02', state, NOW)
    expect(written).toMatchObject({ ok: true, value: { slot: 'slot-02', meta: { turn: 1, playerFactions: ['carta'] } } })
    expect(listSaves(storage)).toEqual([written.ok && written.value])
    const read = readSave(storage, 'slot-02')
    expect(read.ok && read.value.state).toEqual(state)
    expect(savesSize(storage)).toBeGreaterThan(written.ok ? written.value.size : Infinity)
    deleteSave(storage, 'slot-02')
    expect(listSaves(storage)).toEqual([])
    expect(readSave(storage, 'slot-02')).toEqual({ ok: false, problem: 'slot-02 にセーブはありません' })
  })

  it('has 50 slots, and writes to no other', () => {
    expect(MANUAL_SLOTS).toHaveLength(50)
    expect(MANUAL_SLOTS[0]).toBe('slot-01')
    expect(MANUAL_SLOTS[49]).toBe('slot-50')
    expect(writeSave(memoryStorage(), 'auto', createInitialState(), NOW).ok).toBe(false)
  })

  it('makes the list again from the slots when the index does not go with them', () => {
    const storage = memoryStorage()
    writeSave(storage, 'slot-01', createInitialState(), NOW)
    writeSave(storage, 'slot-05', fought(), NOW)
    storage.remove('nordencult:save:index')
    expect(listSaves(storage).map((e) => [e.slot, e.meta?.phase])).toEqual([['slot-01', 'strategy'], ['slot-05', 'march']])
    // A slot another tab wrote, and one that cannot be read
    storage.set('nordencult:save:slot-09', 'z1:broken')
    const listed = listSaves(storage)
    expect(listed.map((e) => e.slot)).toEqual(['slot-01', 'slot-05', 'slot-09'])
    expect(listed[2]).toMatchObject({ meta: null, problem: expect.stringContaining('壊れています') })
    expect(readSave(storage, 'slot-09')).toEqual({ ok: false, problem: expect.stringContaining('壊れています') })
  })

  it('does not load a save that no longer goes with the game\'s data, and keeps it', () => {
    const storage = memoryStorage()
    const state = createInitialState()
    const outdated = { ...state, cityOwners: { ...state.cityOwners, P999: 'carta' } }
    storage.set('nordencult:save:slot-01', pack(JSON.stringify(toSave(outdated, 'slot-01', NOW))))
    expect(readSave(storage, 'slot-01')).toEqual({ ok: false, problem: expect.stringContaining('都市 P999 はデータにありません') })
    expect(listSaves(storage)).toHaveLength(1)
  })

  it('tells when the storage is full, and keeps what was there', () => {
    const storage = memoryStorage(2000)
    const result = writeSave(storage, 'slot-01', createInitialState(), NOW)
    expect(result).toEqual({ ok: false, problem: expect.stringContaining('容量が足りません') })
    expect(listSaves(storage)).toEqual([])
  })

  it('exports a save as plain JSON that loads', () => {
    const state = fought()
    const text = exportSave(state, NOW)
    expect(text.startsWith('{')).toBe(true)
    const loaded = loadSave(text)
    expect(loaded.ok && loaded.value.state).toEqual(state)
  })

  it('fifty slots of a long game fit the storage', () => {
    const storage = memoryStorage()
    const written = writeSave(storage, 'slot-01', advance(60), NOW)
    expect(written.ok && written.value.size * 50).toBeLessThan(SAVE_CAPACITY)
  })
})

describe('the autosave\'s files', () => {
  it('writes the state and its chronicle apart, and reads the same state back', () => {
    const storage = memoryStorage()
    const state = fought()
    expect(readAuto(storage)).toEqual({ kind: 'none' })
    expect(hasAuto(storage)).toBe(false)
    expect(writeAuto(storage, state, 'tab-a', true, NOW)).toBeNull()
    expect(storage.keys().sort()).toEqual(['nordencult:save:auto', 'nordencult:save:auto:chronicle'])
    expect(storage.get('nordencult:save:auto')).not.toContain('chronicle')
    const read = readAuto(storage)
    expect(read).toMatchObject({ kind: 'ok', meta: { slot: 'auto', turn: 1 } })
    expect(read.kind === 'ok' && read.state).toEqual(state)
    clearAuto(storage)
    expect(storage.keys()).toEqual([])
  })

  it('mends a chronicle that fell behind the state: the game goes on', () => {
    const storage = memoryStorage()
    const before = advance(2)
    writeAuto(storage, before, 'tab-a', true, NOW)
    const state = advance(4)
    // The chronicle was not written with the state (as when the storage is full)
    writeAuto(storage, state, 'tab-a', false, NOW)
    const read = readAuto(storage)
    if (read.kind !== 'ok') throw new Error('not read')
    const city = read.state.chronicle.cities[FLUEN]
    expect(city.population).toHaveLength(4)
    expect(city.population.slice(0, 2)).toEqual(before.chronicle.cities[FLUEN].population)
    expect(city.population[3]).toBe(city.population[1])
    expect({ ...read.state, chronicle: state.chronicle }).toEqual(state)
    // The economy run goes on adding to it in step
    let next = read.state
    while (next.turn < 5) next = next.phase === 'strategy' ? endFactionTurn(next) : startNextBattle(next)
    expect(next.chronicle.cities[FLUEN].population).toHaveLength(5)
  })

  it('makes a chronicle of the state when none can be read, and cuts one ahead of the state', () => {
    const state = advance(3)
    const { chronicle, ...core } = state
    const made = mendChronicle(null, core)
    expect(made.battles).toEqual([])
    expect(made.cities[FLUEN].population).toEqual(Array(3).fill(state.cities[FLUEN].population))
    expect(mendChronicle(advance(5).chronicle, core).cities[FLUEN].market).toEqual(chronicle.cities[FLUEN].market)
    expect(mendChronicle(chronicle, core)).toEqual(chronicle)
  })

  it('keeps what was done with the prisoners, gives a chronicle from before them none, and cuts those ahead of the state', () => {
    const state = executing(debugImprison(playing('leonis'), '015', 'P004'), '015')
    expect(state.chronicle.prisoners).toHaveLength(1)
    const { chronicle, ...core } = state
    expect(mendChronicle(chronicle, core).prisoners).toEqual(chronicle.prisoners)
    const old = { cities: chronicle.cities, battles: chronicle.battles } as unknown as typeof chronicle
    expect(mendChronicle(old, core).prisoners).toEqual([])
    expect(mendChronicle(chronicle, { ...core, turn: 0 }).prisoners).toEqual([])
    const loaded = loadSave(JSON.stringify(toSave(state, 'slot-01', NOW)))
    expect(loaded.ok && loaded.value.state.chronicle.prisoners).toEqual(chronicle.prisoners)
  })

  it('tells the prisoner orders and the heads that name no one in the game', () => {
    const state = addPrisonerOrder(debugImprison(playing('leonis'), '015', 'P004'), { kind: 'persuade', factionId: 'leonis', prisoner: '015', persuader: '013' })
    expect(saveProblems(state)).toEqual([])
    const characters = Object.fromEntries(Object.entries(state.characters).filter(([id]) => id !== '013'))
    expect(saveProblems({ ...state, characters })).toContainEqual(expect.stringContaining('騎士 013 がいません'))
    expect(saveProblems({ ...state, rulers: { ...state.rulers, nowhere: '015' } })).toContainEqual(expect.stringContaining('勢力 nowhere'))
    expect(saveProblems({ ...state, pendingSuccession: ['nowhere'] })).toContainEqual(expect.stringContaining('勢力 nowhere'))
  })

  it('tells an autosave that cannot be read', () => {
    const storage = memoryStorage()
    storage.set(AUTO_STORAGE_KEY, '{oops')
    expect(readAuto(storage)).toMatchObject({ kind: 'broken' })
    storage.set(AUTO_STORAGE_KEY, JSON.stringify({ format: 'nordencult-save', meta: { version: SAVE_VERSION }, state: { turn: 1 } }))
    expect(readAuto(storage)).toMatchObject({ kind: 'broken' })
    const state = createInitialState()
    writeAuto(storage, { ...state, cityOwners: { ...state.cityOwners, P999: 'carta' } }, 'tab-a', true, NOW)
    expect(readAuto(storage)).toMatchObject({ kind: 'broken', problem: expect.stringContaining('P999') })
  })
})

describe('autosaving', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  const storageEvent = (key: string, newValue: string | null) => Object.assign(new Event('storage'), { key, newValue })

  function setup(capacity?: number) {
    const storage = memoryStorage(capacity)
    const sets: string[] = []
    const watched = { ...storage, set: (key: string, value: string) => { sets.push(key); return storage.set(key, value) } }
    const store = createGameStore(playing('carta'))
    const events = new EventTarget()
    const onProblem = vi.fn()
    const onTaken = vi.fn()
    const stop = startAutosave(store, watched, { tab: 'tab-a', events, onProblem, onTaken })
    return { storage, sets, store, events, onProblem, onTaken, stop }
  }

  it('writes nothing until the game changes, then once a little after a run of changes', () => {
    const { storage, sets, store } = setup()
    vi.advanceTimersByTime(1000)
    expect(sets).toEqual([])
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 10))
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 20))
    expect(sets).toEqual([])
    vi.advanceTimersByTime(250)
    expect(sets).toEqual(['nordencult:save:auto:chronicle', 'nordencult:save:auto'])
    const read = readAuto(storage)
    expect(read.kind === 'ok' && read.state).toEqual(store.getState())
  })

  it('writes the chronicle again only when it changed', () => {
    const { sets, store } = setup()
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 10))
    vi.advanceTimersByTime(250)
    sets.length = 0
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 30))
    vi.advanceTimersByTime(250)
    expect(sets).toEqual(['nordencult:save:auto'])
    sets.length = 0
    store.load(fought())
    vi.advanceTimersByTime(250)
    expect(sets).toEqual(['nordencult:save:auto:chronicle', 'nordencult:save:auto'])
  })

  it('writes at once when the page is hidden or closed, and when it is stopped', () => {
    const { storage, sets, store, events, stop } = setup()
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 10))
    events.dispatchEvent(new Event('pagehide'))
    expect(readAuto(storage)).toMatchObject({ kind: 'ok' })
    sets.length = 0
    events.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(1000)
    expect(sets).toEqual([])
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 40))
    stop()
    const read = readAuto(storage)
    expect(read.kind === 'ok' && read.state.cities[FLUEN].affairsBudget.commerce).toBe(40)
    sets.length = 0
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 50))
    vi.advanceTimersByTime(1000)
    expect(sets).toEqual([])
  })

  it('stops for good when another tab writes the autosave, not at its own writes', () => {
    const { sets, store, events, onTaken } = setup()
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 10))
    vi.advanceTimersByTime(250)
    events.dispatchEvent(storageEvent(AUTO_STORAGE_KEY, JSON.stringify({ tab: 'tab-a' })))
    events.dispatchEvent(storageEvent('nordencult:volume', '{}'))
    expect(onTaken).not.toHaveBeenCalled()
    events.dispatchEvent(storageEvent(AUTO_STORAGE_KEY, JSON.stringify({ tab: 'tab-b' })))
    expect(onTaken).toHaveBeenCalledOnce()
    sets.length = 0
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 20))
    vi.advanceTimersByTime(1000)
    expect(sets).toEqual([])
  })

  it('tells once when it cannot write, goes on trying, and never writes a state that could not be loaded', () => {
    const { storage, store, onProblem } = setup(100)
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 10))
    vi.advanceTimersByTime(250)
    store.update((s) => setAffairsBudget(s, FLUEN, 'commerce', 20))
    vi.advanceTimersByTime(250)
    expect(onProblem).toHaveBeenCalledOnce()
    expect(onProblem).toHaveBeenCalledWith(expect.stringContaining('容量が足りません'))
    expect(hasAuto(storage)).toBe(false)

    const broken = setup()
    broken.store.update((s) => ({ ...s, gold: { ...s.gold, carta: NaN } }))
    vi.advanceTimersByTime(250)
    expect(broken.onProblem).toHaveBeenCalledWith(expect.stringContaining('gold.carta が数ではありません'))
    expect(hasAuto(broken.storage)).toBe(false)
  })
})

describe('starting a session', () => {
  it('goes on with the autosave, or starts a new game with none', () => {
    const storage = memoryStorage()
    expect(startSession('', storage)).toMatchObject({ autosave: true, state: { turn: 1, playerFactions: ['carta'] } })
    const state = fought()
    writeAuto(storage, state, 'tab-a', true, NOW)
    const session = startSession('?scene=title', storage)
    expect(session.autosave).toBe(true)
    expect(session.notice).toBeUndefined()
    expect(session.state).toEqual(state)
  })

  it('with ?faction= always starts on turn 1 and is not autosaved', () => {
    const storage = memoryStorage()
    writeAuto(storage, fought(), 'tab-a', true, NOW)
    expect(isDebugStart('?faction=leonis')).toBe(true)
    expect(isDebugStart('?scene=title')).toBe(false)
    const session = startSession('?faction=leonis&faction=carta', storage)
    expect(session).toMatchObject({ autosave: false, state: { turn: 1, phase: 'strategy', playerFactions: ['leonis', 'carta'] } })
    expect(readAuto(storage)).toMatchObject({ kind: 'ok', state: { phase: 'march' } })
  })

  it('with ?autosave=off starts a new game of the default faction, leaving the autosave as it is', () => {
    const storage = memoryStorage()
    storage.set(AUTO_STORAGE_KEY, '{oops')
    expect(isDebugStart('?autosave=off')).toBe(true)
    expect(isDebugStart('?autosave=on')).toBe(false)
    expect(startSession('?autosave=off', storage)).toEqual({ autosave: false, state: createInitialState(['carta']) })
    expect(startSession('?autosave=off&faction=leonis', storage)).toMatchObject({ autosave: false, state: { playerFactions: ['leonis'] } })
    // Not set aside: it is not read at all
    expect(storage.get(AUTO_STORAGE_KEY)).toBe('{oops')
    expect(autosaveOffSearch('')).toBe('?autosave=off')
    expect(autosaveOffSearch('?faction=leonis&scene=title')).toBe('?faction=leonis&scene=title&autosave=off')
  })

  it('sets an autosave that cannot be read aside and starts a new game, telling why', () => {
    const storage = memoryStorage()
    storage.set(AUTO_STORAGE_KEY, '{oops')
    const session = startSession('', storage)
    expect(session).toMatchObject({ autosave: true, state: { turn: 1 }, notice: expect.stringContaining('読み込めなかった') })
    expect(hasAuto(storage)).toBe(false)
    expect(storage.get('nordencult:save:broken')).toBe('{oops')
  })
})

describe('loading a game into the store', () => {
  it('replaces the state, tells the listeners and raises the epoch', () => {
    const store = createGameStore(createInitialState())
    const listener = vi.fn()
    store.subscribe(listener)
    expect(store.getEpoch()).toBe(0)
    const loaded = fought()
    store.load(loaded)
    expect(store.getState()).toBe(loaded)
    expect(store.getEpoch()).toBe(1)
    expect(listener).toHaveBeenCalledOnce()
    store.update((s) => s)
    expect(store.getEpoch()).toBe(1)
  })
})

describe('migrating a save', () => {
  /** Version 1 had no `weather`; version 2 a `weather` that version 3 calls `sky` */
  const fake: Migration[] = [(state) => ({ ...state, weather: 'fair' }), ({ weather, ...state }) => ({ ...state, sky: weather })]

  it('takes a state through every migration from its version on', () => {
    const old = { turn: 4 }
    expect(migrate(old, 1, fake)).toEqual({ ok: true, value: { turn: 4, sky: 'fair' } })
    expect(migrate({ turn: 4, weather: 'rain' }, 2, fake)).toEqual({ ok: true, value: { turn: 4, sky: 'rain' } })
    expect(old).toEqual({ turn: 4 })
  })

  it('leaves a state of the latest version as it is', () => {
    const state = { turn: 4, sky: 'fair' }
    const migrated = migrate(state, 3, fake)
    expect(migrated.ok && migrated.value).toBe(state)
  })

  it('does not read a save of a version to come, of no version, or one a migration cannot make sense of', () => {
    expect(migrate({}, 4, fake)).toEqual({ ok: false, problem: expect.stringContaining('新しい版（4）') })
    expect(migrate({}, 0, fake)).toEqual({ ok: false, problem: 'セーブの版が分かりません' })
    expect(migrate({}, 1.5, fake)).toEqual({ ok: false, problem: 'セーブの版が分かりません' })
    const broken: Migration[] = [() => { throw new Error('no cities') }]
    expect(migrate({}, 1, broken)).toEqual({ ok: false, problem: expect.stringContaining('版 2 へ移せませんでした') })
    expect(migrate({}, 1, [fake[0], undefined as unknown as Migration])).toEqual({ ok: false, problem: expect.stringContaining('古い版（2）') })
  })

  it('has a migration from every version before this one', () => {
    expect(MIGRATIONS).toHaveLength(SAVE_VERSION - 1)
  })
})

describe('migrating a save of version 1 (before M011)', () => {
  /** A state as version 1 had it: no heads, no capture turns, no prisoner orders nor successions */
  function version1(state: GameState): Record<string, unknown> {
    const characters = Object.fromEntries(Object.entries(state.characters).map(([id, c]) => [id, { ...c, capturedTurn: undefined }]))
    // JSON leaves out the fields made undefined
    return JSON.parse(JSON.stringify({ ...state, characters, rulers: undefined, prisonerOrders: undefined, pendingSuccession: undefined })) as Record<string, unknown>
  }

  it('makes the heads from the character data, holds its prisoners from this turn on, and orders nothing', () => {
    const state = { ...debugImprison(fought(), '013', FLUEN), turn: 6 }
    const migrated = migrate(version1(state), 1)
    expect(migrated.ok).toBe(true)
    if (!migrated.ok) return
    const v2 = migrated.value as unknown as GameState
    expect(v2.rulers).toEqual(createInitialState().rulers)
    const prisoners = Object.entries(v2.characters).filter(([, c]) => c.prisoner)
    expect(prisoners.length).toBeGreaterThan(0)
    for (const [id, c] of prisoners) expect(c.capturedTurn, id).toBe(6)
    expect(Object.values(v2.characters).filter((c) => !c.prisoner).every((c) => c.capturedTurn === undefined)).toBe(true)
    expect(v2.prisonerOrders).toEqual([])
    expect(v2.pendingSuccession).toEqual([])
    expect(saveProblems(v2)).toEqual([])
  })

  it('gives a faction destroyed no head, nor one whose head now serves another', () => {
    const state = createInitialState()
    const characters = {
      ...state.characters,
      '001': wanderer('P000', 'leonis'), // 法王府's head wandering, it destroyed
      '029': { cityId: 'P004', factionId: 'leonis' }, // カルタ書院's head serving レオニス帝国
    }
    const migrated = migrate(version1({ ...state, characters }), 1)
    const rulers = migrated.ok ? (migrated.value as unknown as GameState).rulers : {}
    expect(rulers.sede).toBeUndefined()
    expect(rulers.carta).toBeUndefined()
    expect(rulers.leonis).toBe('039')
  })
})

describe('migrating a save of version 2 (before M012)', () => {
  it('starts every knight with no experience and well, their abilities the data\'s', () => {
    const state = fought()
    const migrated = migrate(JSON.parse(JSON.stringify(state)) as Record<string, unknown>, 2)
    expect(migrated.ok).toBe(true)
    if (!migrated.ok) return
    const v3 = migrated.value as unknown as GameState
    expect(v3).toEqual(state)
    expect(Object.values(v3.characters).every((c) => c.growth === undefined && c.conditions === undefined)).toBe(true)
    expect(abilitiesOf(v3, '015')?.leadership).toBe(CHARACTER_MAP['015'].leadership)
    expect(saveProblems(v3)).toEqual([])
  })
})

describe('the knights\' growth and conditions in a save', () => {
  const growing = (change: Partial<GameState['characters'][string]>): GameState => {
    const state = fought()
    return { ...state, characters: { ...state.characters, '015': { ...state.characters['015'], ...change } } }
  }

  it('go through a save and come back the same', () => {
    const state = growing({
      growth: { combat: { cavalry: 700, mage: 20 }, domestic: 50, gains: { leadership: 1, strength: 1 } }, conditions: { injured: { until: 4 } },
    })
    const loaded = loadSave(pack(JSON.stringify(toSave(state, 'slot-01', NOW))))
    expect(loaded.ok && loaded.value.state.characters['015']).toEqual(state.characters['015'])
    expect(saveProblems(state)).toEqual([])
  })

  it('are refused when broken', () => {
    const broken = [
      growing({ growth: { combat: { landsknecht: 10 } as never, domestic: 0, gains: {} } }),
      growing({ growth: { combat: { cavalry: -1 }, domestic: 0, gains: {} } }),
      growing({ growth: { combat: {}, domestic: 0, gains: { luck: 1 } as never } }),
      growing({ growth: { combat: {}, domestic: 0, gains: { leadership: 0.5 } } }),
    ]
    for (const state of broken) expect(saveProblems(state)).toContain('騎士 015: 成長の形が違います')
    expect(saveProblems(growing({ conditions: { injured: {} } as never }))).toContain('騎士 015: 状態（負傷・病気）の形が違います')
    expect(saveProblems(growing({ conditions: { cursed: { until: 3 } } as never }))).toContain('騎士 015: 状態（負傷・病気）の形が違います')
  })
})

describe('reconciling a save with the game\'s data', () => {
  /** A state as saved before the data had `ids` */
  const without = <K extends 'characters' | 'mercenaries' | 'cities' | 'gold' | 'research' | 'relics' | 'mercenaryStanding'>(state: GameState, key: K, ...ids: string[]): GameState =>
    ({ ...state, [key]: Object.fromEntries(Object.entries(state[key]).filter(([id]) => !ids.includes(id))) })

  it('leaves a save that has everything as it is', () => {
    const state = fought()
    expect(reconcile(state)).toBe(state)
  })

  it('adds the characters and mercenaries the data has since added, as a new game starts them', () => {
    const state = createInitialState()
    const old = without(without(state, 'characters', '016', '042'), 'mercenaries', '042')
    expect(reconcile(old)).toEqual(state)
  })

  it('starts a new knight serving nobody when their city is no longer their faction\'s', () => {
    const state = fought()
    const lost = CHARACTER_START.find((start) => start.cityId === 'P004' && start.factionId === 'leonis' && !start.isPrisoner)!
    const reconciled = reconcile(without(state, 'characters', lost.id))
    expect(state.cityOwners.P004).toBe('carta')
    expect(reconciled.characters[lost.id]).toEqual(wanderer('P004'))
    expect(saveProblems(reconciled)).toEqual([])
  })

  it('adds a city the data has since added, its lord governing it only when new too, and a faction\'s gold, research, relics and standing', () => {
    const state = createInitialState()
    const lord = state.cities[FLUEN].assignments.governor!
    const cityOwners = Object.fromEntries(Object.entries(state.cityOwners).filter(([id]) => id !== FLUEN))
    const old = { ...without(without(without(state, 'cities', FLUEN), 'gold', 'carta'), 'relics', 'carta'), cityOwners }
    const reconciled = reconcile(old)
    expect(reconciled.cityOwners[FLUEN]).toBe('carta')
    expect(reconciled.cities[FLUEN]).toEqual({ ...state.cities[FLUEN], assignments: { officers: {} } })
    expect(reconciled.gold).toEqual(state.gold)
    expect(reconciled.relics).toEqual(state.relics)
    expect(reconcile(without(old, 'characters', lord)).cities[FLUEN].assignments.governor).toBe(lord)
  })

  it('gives a faction new to the data its head, but none to a faction destroyed', () => {
    const state = createInitialState()
    const rulers = Object.fromEntries(Object.entries(state.rulers).filter(([id]) => id !== 'carta'))
    expect(reconcile({ ...without(state, 'gold', 'carta'), rulers }).rulers).toEqual(state.rulers)
    const destroyed = { ...without(state, 'characters', '016'), rulers }
    expect(reconcile(destroyed).rulers).toEqual(rulers)
  })

  it('loads a save made before the data grew, the new city\'s chronicle filled in', () => {
    const state = advance(3)
    const cities = Object.fromEntries(Object.entries(state.chronicle.cities).filter(([id]) => id !== FLUEN))
    const old = { ...without(without(state, 'characters', '016'), 'cities', FLUEN), chronicle: { ...state.chronicle, cities } }
    const loaded = loadSave(JSON.stringify(toSave(old, 'slot-01', NOW)))
    expect(loaded).toMatchObject({ ok: true })
    if (!loaded.ok) return
    expect(loaded.value.state.characters['016']).toBeDefined()
    expect(loaded.value.state.chronicle.cities[FLUEN].population).toHaveLength(3)
    expect(saveProblems(loaded.value.state)).toEqual([])
  })
})

describe('the saves of every version kept in fixtures/', () => {
  const fixtures = import.meta.glob<string>('./fixtures/v*.json', { eager: true, query: '?raw', import: 'default' })
  const versions = Object.keys(fixtures).map((path) => Number(/v(\d+)\.json$/.exec(path)![1])).sort((a, b) => a - b)

  /** The game gone on by a step, the player's factions researching the first technology there is */
  function step(state: GameState): GameState {
    if (state.phase !== 'strategy') return startNextBattle(state)
    const factionId = state.activeFaction!
    return endFactionTurn(mustChooseResearch(state, factionId) ? setResearch(state, factionId, availableTechs(state, factionId)[0]) : state)
  }

  it('has one of every version up to this one', () => {
    expect(versions).toEqual(Array.from({ length: SAVE_VERSION }, (_, index) => index + 1))
  })

  it.each(Object.entries(fixtures))('%s loads, and the game goes on from it', (path, text) => {
    const parsed = parseSave(text)
    expect(parsed.ok && parsed.value.meta.version).toBe(Number(/v(\d+)\.json$/.exec(path)![1]))
    const loaded = loadSave(text)
    expect(loaded).toMatchObject({ ok: true })
    if (!loaded.ok) return
    let { state } = loaded.value
    expect(saveProblems(state)).toEqual([])
    // What a save in the middle of a game holds: these are what a change of GameState's shape is likely to miss
    expect(state.phase).toBe('march')
    expect(Object.values(state.characters).some((c) => c.prisoner)).toBe(true)
    expect(Object.values(state.characters).filter((c) => c.prisoner).every((c) => Number.isInteger(c.capturedTurn))).toBe(true)
    expect(Object.keys(state.rulers).length).toBeGreaterThan(0)
    expect(Object.values(state.mercenaries).some((m) => m.contract)).toBe(true)
    expect(Object.keys(state.summons).length).toBeGreaterThan(0)
    expect(Object.values(state.relics).flat().some((item) => item.equippedBy)).toBe(true)
    expect(Object.values(state.cities).some((city) => city.construction)).toBe(true)
    expect(state.chronicle.battles.length).toBeGreaterThan(0)
    // From version 3 (M012): knights who have grown, one injured and one sick
    if (parsed.ok && parsed.value.meta.version >= 3) {
      expect(Object.values(state.characters).some((c) => c.growth)).toBe(true)
      expect(Object.values(state.characters).some((c) => c.conditions?.injured)).toBe(true)
      expect(Object.values(state.characters).some((c) => c.conditions?.sick)).toBe(true)
    }

    const until = state.turn + 5
    for (let steps = 0; state.turn < until; steps++) {
      expect(steps).toBeLessThan(1000)
      state = step(state)
    }
    expect(saveProblems(state)).toEqual([])
    expect(JSON.parse(JSON.stringify(state))).toEqual(state)
    for (const city of Object.values(state.chronicle.cities)) expect(city.population).toHaveLength(until)
  })
})
