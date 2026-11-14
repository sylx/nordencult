import { createContext, useContext, useEffect, useState } from 'react'
import { cellState, withReview, type Review, type ReviewCell, type ReviewState } from 'norden-dialogue'

/** 表示しているシーンの確認の記録と、その書き換え */
export interface Reviewing {
  review: Review
  set: (review: Review) => void
}

export const ReviewContext = createContext<Reviewing>({ review: {}, set: () => {} })

/** 状態ごとの数 */
export function reviewCounts(review: Review, cells: readonly ReviewCell[]): Record<ReviewState, number> {
  const counts = { ok: 0, ng: 0, fixed: 0 }
  for (const cell of cells) counts[cellState(review, cell.key, cell.text)]++
  return counts
}

/** 差し戻し・書き直し済みの数（どちらも無ければ何も出さない） */
export function ReviewCounts({ counts }: { counts: Record<ReviewState, number> }) {
  return (
    <>
      {counts.ng > 0 && <span className="badge is-ng" title="差し戻した文言（書き直し待ち）">✗ {counts.ng}</span>}
      {counts.fixed > 0 && <span className="badge is-fixed" title="差し戻しの後で書き直された文言（まだ見ていない）">↻ {counts.fixed}</span>}
    </>
  )
}

/**
 * 1 つの文言の確認。何も付けなければ良いものとして扱い、駄目なものだけ ✗ で差し戻して理由を書く（もう一度押すと取り消す）。
 * 差し戻しの後で書き直された文言には前の理由を出し、「OK」で記録を消すか、✗ でもう一度差し戻す。`.cell` の中に置く
 * （理由は次の行に折り返す）
 */
export function ReviewMark({ cellKey, text }: { cellKey: string; text: unknown }) {
  const { review, set } = useContext(ReviewContext)
  const entry = review[cellKey]
  const state = cellState(review, cellKey, text)
  const [comment, setComment] = useState(entry?.comment ?? '')
  useEffect(() => setComment(entry?.comment ?? ''), [entry?.comment])

  const saveComment = () => {
    if (state === 'ng' && comment !== (entry?.comment ?? '')) set(withReview(review, cellKey, { text, ...(comment ? { comment } : {}) }))
  }

  return (
    <>
      <span className={`review is-${state}`}>
        {state === 'fixed' && <button className="is-small" title="書き直しを見て、良いことにする（記録を消す）" onClick={() => set(withReview(review, cellKey, undefined))}>OK</button>}
        <button className={`is-small review__ng ${state === 'ng' ? 'is-on' : ''}`}
          title={state === 'ng' ? '差し戻しを取り消す' : state === 'fixed' ? 'もう一度差し戻す（前の理由を引き継ぐ）' : '差し戻す（理由を書ける）'}
          onClick={() => set(withReview(review, cellKey, state === 'ng' ? undefined : { text, ...(entry?.comment ? { comment: entry.comment } : {}) }))}>✗</button>
      </span>
      {state === 'ng' && (
        <input className="review__comment" value={comment} placeholder="差し戻しの理由（書き直すときに読まれます）" autoFocus={!entry?.comment}
          onChange={(event) => setComment(event.target.value)} onBlur={saveComment}
          onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      )}
      {state === 'fixed' && <span className="review__before">↻ 書き直し済み{entry?.comment ? `（前の差し戻し: ${entry.comment}）` : ''}</span>}
    </>
  )
}
