import type { Chronicle, GameState, GameStore } from '../game'
import { AUTO_STORAGE_KEY, autoTab, writeAuto } from './slots'
import { STORAGE_PROBLEMS, type SaveStorage } from './storage'
import { saveProblems } from './validate'

/** How long the autosave waits for more changes before writing (ms): a slider dragged changes the state many times */
export const AUTOSAVE_DELAY_MS = 200

export interface AutosaveOptions {
  /** This tab, told from the others writing the same autosave */
  tab: string
  /** The page's events (window): pagehide, visibilitychange and storage */
  events?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
  /** The autosave could not be written (told once until a write works again) */
  onProblem?: (message: string) => void
  /** Another tab wrote the autosave: this one stopped saving */
  onTaken?: () => void
  delay?: number
}

/**
 * Saves the game at every change of the store: a little after the last of a run of changes, and at once when the
 * page is hidden or closed, so that reloading never loses what was just done. The chronicle is written only when it
 * changed (it is immutable: the same object means the same contents). A state that could not be loaded back
 * (saveProblems) is not written: the autosave keeps the last good one.
 * When another tab writes the autosave this one stops for good (it would overwrite the other's progress).
 * The state the game starts with is not written until it changes (a new game nobody played leaves no autosave).
 * Returns what stops it (after writing what is pending)
 */
export function startAutosave(store: GameStore, storage: SaveStorage, { tab, events, onProblem, onTaken, delay = AUTOSAVE_DELAY_MS }: AutosaveOptions): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  let written: Chronicle | null = null
  let saved: GameState | null = null
  let failing = false
  let stopped = false
  const initial = store.getState()

  const flush = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
    const state = store.getState()
    if (stopped || state === saved || state === initial) return
    const problems = saveProblems(state)
    const failed = problems.length > 0 ? null : writeAuto(storage, state, tab, state.chronicle !== written)
    if (problems.length === 0 && !failed) {
      written = state.chronicle
      saved = state
      failing = false
      return
    }
    if (!failing) onProblem?.(failed ? STORAGE_PROBLEMS[failed] : `この状態は保存できません: ${problems.join('、')}`)
    failing = true
  }
  const schedule = () => {
    if (stopped || timer !== null) return
    timer = setTimeout(flush, delay)
  }
  const stop = () => {
    stopped = true
    if (timer !== null) clearTimeout(timer)
    timer = null
    unsubscribe()
    events?.removeEventListener('pagehide', flush)
    events?.removeEventListener('visibilitychange', flush)
    events?.removeEventListener('storage', onStorage)
  }
  const onStorage = (event: Event) => {
    const { key, newValue } = event as StorageEvent
    if (key !== AUTO_STORAGE_KEY || newValue === null) return
    const other = autoTab(newValue)
    if (other === null || other === tab) return
    stop()
    onTaken?.()
  }

  const unsubscribe = store.subscribe(schedule)
  events?.addEventListener('pagehide', flush)
  events?.addEventListener('visibilitychange', flush)
  events?.addEventListener('storage', onStorage)
  return () => {
    flush()
    stop()
  }
}
