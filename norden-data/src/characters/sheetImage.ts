/** 元画像は同時に 1 枚だけデコードし、直近の 2 枚だけ保持する。 */
const decoded = new Map<string, Promise<HTMLImageElement>>()
const pending = new Map<string, Promise<HTMLImageElement>>()
let decodeQueue = Promise.resolve()

export function loadSheetImage(url: string): Promise<HTMLImageElement> {
  const cached = decoded.get(url)
  if (cached) {
    decoded.delete(url)
    decoded.set(url, cached)
    return cached
  }
  const loading = pending.get(url)
  if (loading) return loading

  const result = decodeQueue.then(async () => {
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    return image
  })
  pending.set(url, result)
  // 失敗しても後続の画像の読み込みは続け、再試行できるようにする。
  decodeQueue = result.then(() => {
    pending.delete(url)
    decoded.set(url, result)
    if (decoded.size > 2) decoded.delete(decoded.keys().next().value!)
  }, () => { pending.delete(url) })
  return result
}

/** 非表示のタブや画面外の画像は読み込まない。スクロールのイベント処理は不要。 */
const waiting = new Map<Element, () => void>()
let observer: IntersectionObserver | undefined

export function whenNearViewport(element: Element, draw: () => void): () => void {
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const callback = waiting.get(entry.target)
      waiting.delete(entry.target)
      observer!.unobserve(entry.target)
      callback?.()
    }
  }, { rootMargin: '200px' })
  waiting.set(element, draw)
  observer.observe(element)
  return () => {
    waiting.delete(element)
    observer!.unobserve(element)
  }
}
