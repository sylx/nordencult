import { cellState, reviewCells, type Review } from 'norden-dialogue'
import type { PreviewVars } from './App'
import type { Json } from './edit'
import { CHARACTER_LIST, CHARACTER_MAP, VOICE_TONE_LABELS } from './game'

/** 書き直しの確認の再生の 1 回: ブロックを、ある文言が出る変数と口調で */
export interface ReviewPlay {
  block: string
  vars: Record<string, string | number>
  tones: Record<string, string>
  /** どの文言を見る回か（「荒くれ」「共通」など） */
  label: string
}

export const toneLabel = (tone: string) => (VOICE_TONE_LABELS as Record<string, string>)[tone]?.replace(/（.*$/, '') ?? tone

/** 文言の種類の名前: 共通・口調・騎士 */
export function variantLabel(variant: string | undefined): string {
  if (variant?.startsWith('tone:')) return toneLabel(variant.slice(5))
  if (variant?.startsWith('char:')) return CHARACTER_MAP[variant.slice(5)]?.name ?? variant.slice(5)
  return '共通'
}

/**
 * 書き直し済みの文言をすべて見られる、ブロックの再生の列（台本の順）。変数の話し手のセリフは、その口調・騎士ごとに 1 回。
 * 口調別・共通の文言を見る回の話し手は、その行に騎士別の文言の無い騎士にする（騎士別が先に使われるので）
 */
export function reviewQueue(script: Json, review: Review, vars: PreviewVars): ReviewPlay[] {
  const blocks = (script.blocks ?? {}) as Record<string, Json[]>
  const plays = new Map<string, ReviewPlay>()
  const plain = new Set<string>()
  for (const cell of reviewCells(script)) {
    if (cell.block === undefined || cellState(review, cell.key, cell.text) !== 'fixed') continue
    const command = blocks[cell.block][cell.index!]
    const param = typeof command.say === 'string' && command.say.startsWith('$') ? command.say.slice(1) : undefined
    if (!param) {
      plain.add(cell.block)
      continue
    }
    const variant = cell.variant!
    const tones = { ...vars.tones }
    let speaker = String(vars.vars[param])
    if (variant.startsWith('char:')) {
      speaker = variant.slice(5)
      delete tones[param]
    } else {
      const own = (command.characters ?? {}) as Json
      if (speaker in own) speaker = (CHARACTER_LIST.find((c) => c.mercenaryInfo && !(c.id in own)) ?? CHARACTER_LIST.find((c) => !(c.id in own)))?.id ?? speaker
      tones[param] = variant.startsWith('tone:') ? variant.slice(5) : ''
    }
    const play = { block: cell.block, vars: { ...vars.vars, [param]: speaker }, tones, label: variantLabel(variant) }
    const key = JSON.stringify([play.block, play.vars, play.tones])
    if (!plays.has(key)) plays.set(key, play)
  }
  const queue = [...plays.values()]
  // A block with nothing a speaker's 口調 changes is played once as it is
  for (const block of plain) {
    if (!queue.some((p) => p.block === block)) queue.push({ block, vars: vars.vars, tones: vars.tones, label: '' })
  }
  const order = Object.keys(blocks)
  return queue.sort((a, b) => order.indexOf(a.block) - order.indexOf(b.block))
}
