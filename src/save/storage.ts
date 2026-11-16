/** Why a write failed: the storage is full, or cannot be used at all (disabled, private browsing) */
export type StorageProblem = 'full' | 'unavailable'

/**
 * Where saves are kept: strings under keys, read and written at once (as localStorage is), so that a save can be
 * written while the page is closing. Replacing it with a store that answers later (IndexedDB) means making its callers wait
 */
export interface SaveStorage {
  get: (key: string) => string | null
  /** null: written */
  set: (key: string, value: string) => StorageProblem | null
  remove: (key: string) => void
  keys: () => string[]
}

const isQuotaError = (error: unknown): boolean =>
  error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error.code === 22)

/** localStorage; every failure is told by the result (reading as nothing kept) */
export function browserStorage(): SaveStorage {
  return {
    get: (key) => {
      try { return localStorage.getItem(key) } catch { return null }
    },
    set: (key, value) => {
      try {
        localStorage.setItem(key, value)
        return null
      } catch (error) {
        return isQuotaError(error) ? 'full' : 'unavailable'
      }
    },
    remove: (key) => {
      try { localStorage.removeItem(key) } catch { /* Nothing kept to remove */ }
    },
    keys: () => {
      try {
        return Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index) ?? '')
      } catch {
        return []
      }
    },
  }
}

/** Kept in memory, for tests; with `capacity` it is full once the characters kept would pass it */
export function memoryStorage(capacity = Infinity): SaveStorage {
  const items = new Map<string, string>()
  const used = () => [...items].reduce((sum, [key, value]) => sum + key.length + value.length, 0)
  return {
    get: (key) => items.get(key) ?? null,
    set: (key, value) => {
      if (used() - (items.get(key)?.length ?? -key.length) + value.length > capacity) return 'full'
      items.set(key, value)
      return null
    },
    remove: (key) => { items.delete(key) },
    keys: () => [...items.keys()],
  }
}

export const STORAGE_PROBLEMS: Readonly<Record<StorageProblem, string>> = {
  full: '保存の容量が足りません。使わないセーブを消してください',
  unavailable: 'このブラウザでは保存できません（保存領域を使えません）',
}
