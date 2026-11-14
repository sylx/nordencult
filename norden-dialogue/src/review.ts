/**
 * 確認の記録。台本の文言（セリフ・地の文・選択肢）は何も付けなければ良いものとして扱い、駄目なものにだけ差し戻し（理由付き）を
 * 付ける。記録は付けたときの文言を持ち、台本の文言がそれから変わると「書き直し済み」になる（見て良ければ記録を消す）。
 * 台本とは別のファイル（親の src/dialogue/review/<id>.json）に置く
 */
import { inline } from './format'

/** 差し戻しの記録 */
export interface ReviewEntry {
  /** 差し戻したときの文言（台本の値のまま） */
  text: unknown
  /** 差し戻しの理由 */
  comment?: string
}

/** 文言のキー（lineKey・optionKey）→ 記録 */
export type Review = Readonly<Record<string, ReviewEntry>>

/** 文言の今の状態: 良い（記録が無い）・差し戻し・書き直し済み（差し戻しの後で文言が変わった。まだ見ていない） */
export type ReviewState = 'ok' | 'ng' | 'fixed'

/** 共通の文言（`text`・`narrate`） */
export const TEXT_VARIANT = 'text'
export const toneVariant = (tone: string) => `tone:${tone}`
export const charVariant = (id: string) => `char:${id}`

/** ブロックの中で `ordinal` 番目（0 から。say・name・narrate だけを数える）のセリフの、ある文言 */
export const lineKey = (block: string, ordinal: number, variant: string) => `${block}/${ordinal}/${variant}`
export const optionKey = (choice: string, key: string) => `choice:${choice}/${key}`

export interface ReviewCell {
  key: string
  text: unknown
  /** セリフ: ブロックと、命令の位置・セリフの順番・どの文言か */
  block?: string
  index?: number
  ordinal?: number
  variant?: string
  /** 選択肢: 名前とキー */
  choice?: string
  option?: string
}

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value)

/** セリフの命令の、ある文言（無ければ undefined） */
export function variantLines(command: object, variant: string): unknown {
  const c = command as Json
  if (variant === TEXT_VARIANT) return 'narrate' in c ? c.narrate : c.text
  const [field, key] = variant.startsWith('tone:') ? ['tones', variant.slice(5)] : ['characters', variant.slice(5)]
  return isObject(c[field]) ? (c[field] as Json)[key] : undefined
}

/** 台本の確認する文言を、台本の順に（形の崩れたところは飛ばす） */
export function reviewCells(script: unknown): ReviewCell[] {
  const cells: ReviewCell[] = []
  if (!isObject(script)) return cells
  for (const [block, commands] of Object.entries(isObject(script.blocks) ? script.blocks : {})) {
    if (!Array.isArray(commands)) continue
    let ordinal = 0
    commands.forEach((command, index) => {
      if (!isObject(command) || !('say' in command || 'name' in command || 'narrate' in command)) return
      const at = { block, index, ordinal }
      const cell = (variant: string, text: unknown) => cells.push({ key: lineKey(block, ordinal, variant), text, ...at, variant })
      cell(TEXT_VARIANT, variantLines(command, TEXT_VARIANT))
      if ('say' in command) {
        for (const [tone, text] of Object.entries(isObject(command.tones) ? command.tones : {})) cell(toneVariant(tone), text)
        for (const [id, text] of Object.entries(isObject(command.characters) ? command.characters : {})) cell(charVariant(id), text)
      }
      ordinal++
    })
  }
  for (const [choice, value] of Object.entries(isObject(script.choices) ? script.choices : {})) {
    const options = isObject(value) && isObject(value.options) ? value.options : {}
    for (const [option, text] of Object.entries(options)) cells.push({ key: optionKey(choice, option), text, choice, option })
  }
  return cells
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function cellState(review: Review, key: string, text: unknown): ReviewState {
  const entry = review[key]
  return !entry ? 'ok' : same(entry.text, text) ? 'ng' : 'fixed'
}

/** 記録を付ける・替える（undefined で消す） */
export function withReview(review: Review, key: string, entry: ReviewEntry | undefined): Review {
  const next = { ...review }
  if (entry) next[key] = entry
  else delete next[key]
  return next
}

/** 決まった書式: 1 つの文言に 1 行、キーの順。台本に無くなった文言の記録（`cells` に無いキー）は落とす */
export function formatReview(review: Review, cells?: readonly ReviewCell[]): string {
  const keep = cells && new Set(cells.map((c) => c.key))
  const keys = Object.keys(review).filter((key) => !keep || keep.has(key)).sort()
  if (keys.length === 0) return '{}\n'
  return `{\n${keys.map((key) => `  ${JSON.stringify(key)}: ${inline(review[key])}`).join(',\n')}\n}\n`
}
