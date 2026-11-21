import { CHARACTER_MAP, type RelationType } from '../data/character'
import type { CharacterId } from './types'

/** 血縁・配偶者: parents, children, brothers and sisters, and the one married to them */
const FAMILY: readonly RelationType[] = ['father', 'mother', 'son', 'daughter', 'brother', 'sister', 'married']

/** What `other` is to `id` (父, 兄弟, 親友, ライバル …) by the character data, or undefined (a summoned unit has none) */
export const relationTo = (id: CharacterId, other: CharacterId): RelationType | undefined =>
  CHARACTER_MAP[id]?.relations?.find((r) => r.characterId === other)?.relation

/** 血縁・配偶者 */
export const isFamily = (relation: RelationType | undefined): boolean => relation !== undefined && FAMILY.includes(relation)

/** 血縁・配偶者・親友: those who mourn a knight executed (not a rival) */
export const isClose = (relation: RelationType | undefined): boolean => isFamily(relation) || relation === 'best_friend'

/** What a knight is to another, as the screens and the dialogue say it (父, 兄弟, 親友, ライバル …) */
export const RELATION_LABELS: Readonly<Record<RelationType, string>> = {
  father: '父', mother: '母', son: '息子', daughter: '娘', brother: '兄弟', sister: '姉妹', married: '配偶者', best_friend: '親友', rival: 'ライバル',
}
