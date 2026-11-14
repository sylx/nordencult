import { useSyncExternalStore } from 'react'
import type { Review } from 'norden-dialogue'

/** 親の src/dialogue/review/<id>.json（確認の記録）。エディタの保存や手で直すと HMR で読み直す */
const FILES = import.meta.glob<Review>('../../src/dialogue/review/*.json', { eager: true, import: 'default' })

const reviews: Record<string, Review> = Object.fromEntries(
  Object.entries(FILES).map(([path, review]) => [path.replace(/^.*\/|\.json$/g, ''), review]),
)

interface Store {
  value: Record<string, Review>
  listeners: Set<() => void>
}

const notify = (store: Store) => {
  for (const listener of store.listeners) listener()
}

// 読み直したモジュールでも同じ入れ物を使い、表示中の画面に知らせる
const hot = import.meta.hot
const store: Store = hot?.data.store ?? { value: reviews, listeners: new Set() }
if (hot) {
  hot.data.store = store
  if (store.value !== reviews) {
    store.value = reviews
    notify(store)
  }
  hot.accept()
}

const subscribe = (listener: () => void) => {
  store.listeners.add(listener)
  return () => { store.listeners.delete(listener) }
}

/** シーンの id → 確認の記録（無ければ項目が無い） */
export const useReviews = () => useSyncExternalStore(subscribe, () => store.value)

/** 記録を替えて、すぐに書く（画面は先に替え、書いたファイルが HMR で戻ってくる） */
export async function saveReview(id: string, review: Review): Promise<void> {
  store.value = { ...store.value, [id]: review }
  notify(store)
  const res = await fetch(`/api/dialogue-review/${encodeURIComponent(id)}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(review),
  })
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `${res.status} ${res.statusText}`)
}
