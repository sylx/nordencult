import { CITY_IDS } from '../game/world'
import type { Chronicle, CityChronicle, GameState } from '../game'
import { pack, unpack } from './codec'
import { metaOf, parseSave, SAVE_FORMAT, SAVE_VERSION, toSave, versionProblem, type Parsed, type SaveMeta, type SlotId } from './format'
import { STORAGE_PROBLEMS, type SaveStorage, type StorageProblem } from './storage'
import { migrate } from './migrate'
import { reconcile, saveProblems } from './validate'

/**
 * The saves in the storage. The player's own slots hold a whole save each, packed, with an index of what the list
 * shows. The autosave holds the state as it is (written at every change) and its chronicle apart, packed (written
 * only when it changed: it is the part that grows)
 */
const PREFIX = 'nordencult:save:'
const INDEX_KEY = `${PREFIX}index`
const AUTO_KEY = `${PREFIX}auto`
const AUTO_CHRONICLE_KEY = `${PREFIX}auto:chronicle`
/** An autosave that could not be read, set aside for looking into */
const BROKEN_KEY = `${PREFIX}broken`
const BROKEN_CHRONICLE_KEY = `${PREFIX}broken:chronicle`

export const AUTO_STORAGE_KEY = AUTO_KEY

export const MANUAL_SLOT_COUNT = 50
export const MANUAL_SLOTS: readonly SlotId[] = Array.from({ length: MANUAL_SLOT_COUNT }, (_, index) => `slot-${String(index + 1).padStart(2, '0')}`)
const isManualSlot = (slot: string) => MANUAL_SLOTS.includes(slot)
const slotKey = (slot: SlotId) => PREFIX + slot

/** About what a browser's localStorage holds for a site, in characters; the real limit differs by browser */
export const SAVE_CAPACITY = 5_000_000

/** A slot in use: `meta` null when it cannot be read (`problem` says why) */
export interface SaveEntry {
  slot: SlotId
  /** Characters it takes in the storage */
  size: number
  meta: SaveMeta | null
  problem?: string
}

interface SaveIndex {
  version: number
  entries: Record<SlotId, SaveEntry>
}

export type SaveResult<T> = { ok: true; value: T } | { ok: false; problem: string }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The state of a save as this version of the game goes on with it: migrated from the save's version, with what the data
 * has since added (reconcile), its chronicle mended to go with it (mendChronicle), and looked into (saveProblems).
 * `raw` is the state as the JSON held it; `what` names the save in the problem
 */
function currentState(raw: Record<string, unknown>, version: number, what: string): Parsed<GameState> {
  const migrated = migrate(raw, version)
  if (!migrated.ok) return migrated
  let state = migrated.value as unknown as GameState
  if (typeof state.turn !== 'number' || !isRecord(state.cities)) return { ok: false, problem: `${what}の中身が欠けています` }
  try {
    state = reconcile(state)
    state = { ...state, chronicle: mendChronicle(state.chronicle ?? null, state) }
  } catch {
    // What is wrong with it is told below
  }
  const problems = saveProblems(state)
  if (problems.length > 0) return { ok: false, problem: `${what}がいまのゲームと合いません: ${problems.join('、')}` }
  return { ok: true, value: state }
}

/** The state a stored text holds, as the game goes on with it: unpacked, parsed, and brought up to date (currentState) */
export function loadSave(text: string): Parsed<{ state: GameState; meta: SaveMeta }> {
  let json: string
  try {
    json = unpack(text)
  } catch {
    return { ok: false, problem: 'セーブが壊れています（展開できません）' }
  }
  const parsed = parseSave(json)
  if (!parsed.ok) return parsed
  const state = currentState(parsed.value.state as unknown as Record<string, unknown>, parsed.value.meta.version, 'セーブ')
  return state.ok ? { ok: true, value: { state: state.value, meta: parsed.value.meta } } : state
}

/** What the list shows of a stored text, without looking into its state */
function entryOf(slot: SlotId, text: string): SaveEntry {
  const size = slotKey(slot).length + text.length
  try {
    const parsed = parseSave(unpack(text))
    return parsed.ok ? { slot, size, meta: parsed.value.meta } : { slot, size, meta: null, problem: parsed.problem }
  } catch {
    return { slot, size, meta: null, problem: 'セーブが壊れています（展開できません）' }
  }
}

function readIndex(storage: SaveStorage): SaveIndex | null {
  try {
    const index = JSON.parse(storage.get(INDEX_KEY) ?? 'null') as SaveIndex | null
    return index && index.version === SAVE_VERSION && typeof index.entries === 'object' && index.entries !== null ? index : null
  } catch {
    return null
  }
}

const writeIndex = (storage: SaveStorage, entries: Record<SlotId, SaveEntry>) =>
  storage.set(INDEX_KEY, JSON.stringify({ version: SAVE_VERSION, entries } satisfies SaveIndex))

/**
 * The player's slots in use, by slot. The index is trusted while it lists just the slots the storage holds (and was
 * written by this version); otherwise it is made again from the slots (another tab wrote one, a write failed halfway)
 */
export function listSaves(storage: SaveStorage): SaveEntry[] {
  const stored = storage.keys().filter((key) => key.startsWith(PREFIX)).map((key) => key.slice(PREFIX.length)).filter(isManualSlot).sort()
  const index = readIndex(storage)
  const listed = index ? Object.keys(index.entries).sort() : null
  if (index && listed && listed.length === stored.length && listed.every((slot, i) => slot === stored[i])) return stored.map((slot) => index.entries[slot])
  const entries: Record<SlotId, SaveEntry> = {}
  for (const slot of stored) entries[slot] = entryOf(slot, storage.get(slotKey(slot)) ?? '')
  writeIndex(storage, entries)
  return stored.map((slot) => entries[slot])
}

/** Saves the state in one of the player's slots, over what it held */
export function writeSave(storage: SaveStorage, slot: SlotId, state: GameState, now = new Date()): SaveResult<SaveEntry> {
  if (!isManualSlot(slot)) return { ok: false, problem: `${slot} はセーブのスロットではありません` }
  const problems = saveProblems(state)
  if (problems.length > 0) return { ok: false, problem: `この状態は保存できません: ${problems.join('、')}` }
  const text = pack(JSON.stringify(toSave(state, slot, now)))
  const failed = storage.set(slotKey(slot), text)
  if (failed) return { ok: false, problem: STORAGE_PROBLEMS[failed] }
  const entry: SaveEntry = { slot, size: slotKey(slot).length + text.length, meta: metaOf(state, slot, now) }
  const entries = Object.fromEntries(listSaves(storage).map((e) => [e.slot, e]))
  writeIndex(storage, { ...entries, [slot]: entry })
  return { ok: true, value: entry }
}

export function readSave(storage: SaveStorage, slot: SlotId): SaveResult<{ state: GameState; meta: SaveMeta }> {
  const text = isManualSlot(slot) ? storage.get(slotKey(slot)) : null
  return text === null ? { ok: false, problem: `${slot} にセーブはありません` } : loadSave(text)
}

export function deleteSave(storage: SaveStorage, slot: SlotId): void {
  if (!isManualSlot(slot)) return
  storage.remove(slotKey(slot))
  writeIndex(storage, Object.fromEntries(listSaves(storage).map((e) => [e.slot, e])))
}

/** The characters every save takes in the storage (the autosave too) */
export const savesSize = (storage: SaveStorage): number =>
  storage.keys().filter((key) => key.startsWith(PREFIX)).reduce((sum, key) => sum + key.length + (storage.get(key)?.length ?? 0), 0)

/** A save as a file: the whole save as JSON, not packed (it can be read, and kept as a test's fixture) */
export const exportSave = (state: GameState, now = new Date()): string => JSON.stringify(toSave(state, 'file', now))

// The autosave

interface AutoFile {
  format: typeof SAVE_FORMAT
  meta: SaveMeta
  /** The tab that wrote it, for telling another tab's writes */
  tab: string
  state: Omit<GameState, 'chronicle'>
}

/**
 * Writes the autosave: the chronicle first when `withChronicle` (it changed since the last write), then the rest.
 * A chronicle that could not be written leaves an older one behind, which readAuto mends: the game goes on right
 */
export function writeAuto(storage: SaveStorage, state: GameState, tab: string, withChronicle: boolean, now = new Date()): StorageProblem | null {
  const { chronicle, ...core } = state
  const failed = withChronicle ? storage.set(AUTO_CHRONICLE_KEY, pack(JSON.stringify(chronicle))) : null
  const file: AutoFile = { format: SAVE_FORMAT, meta: metaOf(state, 'auto', now), tab, state: core }
  return storage.set(AUTO_KEY, JSON.stringify(file)) ?? failed
}

/** The tab that wrote an autosave's text (the storage event's newValue); null when it cannot be told */
export function autoTab(text: string | null): string | null {
  try {
    const tab = (JSON.parse(text ?? 'null') as Partial<AutoFile> | null)?.tab
    return typeof tab === 'string' ? tab : null
  } catch {
    return null
  }
}

const NO_CITY: CityChronicle = { population: [], market: [], production: [], baseMarket: [], baseProduction: [], events: [] }

/** `list` made `length` long: cut, or its last value (`fallback` with none) repeated */
const fit = (list: readonly number[] | undefined, length: number, fallback: number): number[] => {
  const numbers = Array.isArray(list) ? list.slice(0, length) : []
  while (numbers.length < length) numbers.push(numbers.at(-1) ?? fallback)
  return numbers
}

/**
 * A chronicle that goes with the state: every city's numbers up to the state's turn (a turn missing, as when the
 * chronicle was not written, repeats the turn before it; turns ahead of the state are cut). null: none could be read
 */
export function mendChronicle(chronicle: Chronicle | null, state: Omit<GameState, 'chronicle'>): Chronicle {
  const cities: Record<string, CityChronicle> = {}
  for (const id of CITY_IDS) {
    const kept = chronicle?.cities?.[id] ?? NO_CITY
    const city = state.cities[id]
    cities[id] = {
      population: fit(kept.population, state.turn, city?.population ?? 0),
      market: fit(kept.market, state.turn, city?.market ?? 0),
      production: fit(kept.production, state.turn, city?.production ?? 0),
      baseMarket: fit(kept.baseMarket, state.turn, city?.market ?? 0),
      baseProduction: fit(kept.baseProduction, state.turn, city?.production ?? 0),
      events: Array.isArray(kept.events) ? kept.events.filter((e) => e.turn <= state.turn) : [],
    }
  }
  return {
    cities,
    battles: Array.isArray(chronicle?.battles) ? chronicle.battles.filter((b) => b.turn <= state.turn) : [],
    prisoners: Array.isArray(chronicle?.prisoners) ? chronicle.prisoners.filter((p) => p.turn <= state.turn) : [],
  }
}

export type AutoRead =
  | { kind: 'none' }
  | { kind: 'ok'; state: GameState; meta: SaveMeta }
  | { kind: 'broken'; problem: string }

/** The autosave: the state with its chronicle, brought up to date (currentState: the chronicle mended to go with the state) */
export function readAuto(storage: SaveStorage): AutoRead {
  const text = storage.get(AUTO_KEY)
  if (text === null) return { kind: 'none' }
  let file: Partial<AutoFile> | null
  try {
    file = JSON.parse(text) as Partial<AutoFile> | null
  } catch {
    return { kind: 'broken', problem: 'オートセーブを読めません（JSON ではありません）' }
  }
  if (!file || file.format !== SAVE_FORMAT || typeof file.meta !== 'object' || typeof file.state !== 'object' || !file.meta || !file.state) {
    return { kind: 'broken', problem: 'オートセーブの中身が欠けています' }
  }
  const version = versionProblem(file.meta.version)
  if (version) return { kind: 'broken', problem: version }
  let chronicle: Chronicle | null
  try {
    const packed = storage.get(AUTO_CHRONICLE_KEY)
    chronicle = packed === null ? null : JSON.parse(unpack(packed)) as Chronicle
  } catch {
    chronicle = null
  }
  const state = currentState({ ...file.state, chronicle }, file.meta.version as number, 'オートセーブ')
  return state.ok ? { kind: 'ok', state: state.value, meta: file.meta } : { kind: 'broken', problem: state.problem }
}

export const hasAuto = (storage: SaveStorage): boolean => storage.get(AUTO_KEY) !== null

export function clearAuto(storage: SaveStorage): void {
  storage.remove(AUTO_KEY)
  storage.remove(AUTO_CHRONICLE_KEY)
}

/** An autosave that cannot be read is moved aside (over the one set aside before), so that the next one does not overwrite it */
export function setAsideAuto(storage: SaveStorage): void {
  const text = storage.get(AUTO_KEY)
  const chronicle = storage.get(AUTO_CHRONICLE_KEY)
  clearAuto(storage)
  if (text !== null) storage.set(BROKEN_KEY, text)
  if (chronicle !== null) storage.set(BROKEN_CHRONICLE_KEY, chronicle)
  else storage.remove(BROKEN_CHRONICLE_KEY)
}
