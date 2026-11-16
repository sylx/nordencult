import { ownerOf, type FactionId, type GameState, type Phase } from '../game'

/**
 * セーブ: the game state with what a list of saves shows of it (SaveMeta), under a version.
 *
 * Changing the shape of GameState:
 * - adding an optional field: nothing to do;
 * - adding a required field, renaming one or changing what one means: raise SAVE_VERSION and add a migration from
 *   the version before, with a fixture of the new version (migrate.ts tells how);
 * - characters, mercenaries, cities or factions added to the data: nothing to do (reconcile adds them to a save);
 * - anything that keeps growing (a history) goes under GameState.chronicle, which the rules never read.
 */
export const SAVE_VERSION = 1

export const SAVE_FORMAT = 'nordencult-save'

/** 'auto': the autosave. 'slot-01'..'slot-50': the player's own */
export type SlotId = string

/** What the list of saves shows, kept apart from the state so that the list reads no state */
export interface SaveMeta {
  slot: SlotId
  version: number
  /** When it was saved (ISO 8601) */
  savedAt: string
  turn: number
  phase: Phase
  playerFactions: readonly FactionId[]
  /** The cities each faction the player plays had */
  cities: Readonly<Record<FactionId, number>>
}

export interface SaveFile {
  format: typeof SAVE_FORMAT
  meta: SaveMeta
  state: GameState
}

export function metaOf(state: GameState, slot: SlotId, now: Date): SaveMeta {
  const cities = Object.fromEntries(state.playerFactions.map((factionId) =>
    [factionId, Object.keys(state.cities).filter((id) => ownerOf(state, id) === factionId).length]))
  return { slot, version: SAVE_VERSION, savedAt: now.toISOString(), turn: state.turn, phase: state.phase, playerFactions: [...state.playerFactions], cities }
}

export const toSave = (state: GameState, slot: SlotId, now: Date): SaveFile => ({ format: SAVE_FORMAT, meta: metaOf(state, slot, now), state })

export type Parsed<T> = { ok: true; value: T } | { ok: false; problem: string }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Why a save of `version` cannot be read; null when it can (an older one is migrated: migrate.ts) */
export function versionProblem(version: unknown): string | null {
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return 'セーブの版が分かりません'
  if (version > SAVE_VERSION) return `新しい版（${version}）のセーブです。このゲームは版 ${SAVE_VERSION} までを読めます`
  return null
}

/**
 * The save a JSON text holds: its shape and version only. The state is as it was saved, of the version in the meta
 * (loadSave migrates it and looks into it)
 */
export function parseSave(text: string): Parsed<SaveFile> {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { ok: false, problem: 'セーブを読めません（JSON ではありません）' }
  }
  if (!isRecord(value) || value.format !== SAVE_FORMAT) return { ok: false, problem: 'このゲームのセーブではありません' }
  if (!isRecord(value.meta) || !isRecord(value.state)) return { ok: false, problem: 'セーブの中身が欠けています' }
  const problem = versionProblem(value.meta.version)
  if (problem) return { ok: false, problem }
  return { ok: true, value: value as unknown as SaveFile }
}
