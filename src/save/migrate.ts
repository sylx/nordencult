import { initialRulers } from '../game'
import { SAVE_VERSION, type Parsed } from './format'

/**
 * 移行: reading a save of an older version. Each migration takes the state of one version to the next; a save goes
 * through every one from its own version up to SAVE_VERSION.
 *
 * Changing the shape of GameState in a way older saves do not have (a required field added, a field renamed or
 * meaning something else):
 * 1. raise SAVE_VERSION (format.ts);
 * 2. add a function at the end of MIGRATIONS that makes the state of the version before into the new one
 *    (a required field added: one line giving it what a game without it would have);
 * 3. add a save of the new version to fixtures/ (v<version>.json, a game some turns in: the debug console's
 *    `save export`). The fixtures of the older versions stay: the test loads every one and plays on.
 *
 * A migration gets the state as the JSON held it, of the shape of its version (not GameState: untyped), and returns
 * the next (not changing what it got). The chronicle may be missing or behind the state (null, or cut short: the
 * autosave writes it apart), so a migration that touches it must cope with that; it is mended afterwards
 * (mendChronicle). Characters, mercenaries, cities and factions added to the game's data need no migration
 * (reconcile adds them).
 */
export type Migration = (state: Record<string, unknown>) => Record<string, unknown>

type RawCharacter = { factionId: string | null; prisoner?: boolean; capturedTurn?: number }

/**
 * 1 → 2 (M011 捕虜の扱い): the heads of the factions (君主) are state (rulers), made from the character data as a new
 * game makes them (a faction destroyed has none); a prisoner was captured this turn (「捕縛から 1ヶ月目」); no releases nor
 * persuasions ordered, no successor to choose
 */
const toV2: Migration = (state) => {
  const characters = state.characters as Record<string, RawCharacter>
  const turn = state.turn as number
  return {
    ...state,
    rulers: initialRulers(characters),
    characters: Object.fromEntries(Object.entries(characters).map(([id, c]) => [id, c.prisoner ? { ...c, capturedTurn: turn } : c])),
    prisonerOrders: [],
    pendingSuccession: [],
  }
}

/**
 * 2 → 3 (M012 騎士の成長・状態): the knights' experience and what it raised (CharacterState.growth) and their 負傷・病気
 * (conditions) are new, both optional: a knight of a save before has gained nothing and is well, which is a
 * CharacterState without them. Nothing changes; the version tells a game before M012 that it cannot read the save
 * (it would drop the growth unseen)
 */
const toV3: Migration = (state) => ({ ...state })

/** MIGRATIONS[n - 1] takes a state of version n to version n + 1: as many as SAVE_VERSION - 1 */
export const MIGRATIONS: readonly Migration[] = [toV2, toV3]

/** The state of a save of `version` brought up to the version after the last of `migrations` (SAVE_VERSION) */
export function migrate(state: Record<string, unknown>, version: number, migrations: readonly Migration[] = MIGRATIONS): Parsed<Record<string, unknown>> {
  const latest = migrations === MIGRATIONS ? SAVE_VERSION : migrations.length + 1
  if (!Number.isInteger(version) || version < 1) return { ok: false, problem: 'セーブの版が分かりません' }
  if (version > latest) return { ok: false, problem: `新しい版（${version}）のセーブです。このゲームは版 ${latest} までを読めます` }
  let value = state
  for (let from = version; from < latest; from++) {
    const step = migrations[from - 1]
    if (!step) return { ok: false, problem: `古い版（${from}）のセーブです。版 ${from + 1} へ移せません` }
    try {
      value = step(value)
    } catch {
      return { ok: false, problem: `古い版（${from}）のセーブを版 ${from + 1} へ移せませんでした（中身が壊れています）` }
    }
  }
  return { ok: true, value }
}
