import type { PersuaderView, PrisonerActionView, PrisonerView, SuccessorCandidateView } from 'norden-ui'
import { CHARACTER_MAP, CHARACTER_START, type RelationType } from '../../data/character'
import { PERSONALITY_LABELS } from '../../data/characterVoice'
import { FACTION_MAP } from '../../data/faction'
import {
  battlesOf, citiesOf, executionDeserters, holderOf, isMercenary, isRuler, isSummon, persuaderProblem, prisonerActionOf, prisonerActionProblem,
  prisonerMonths, prisonerRecords, prisonersIn, relationTo, stationedIn, successorCandidates, type CharacterId, type CityId, type FactionId,
  type GameState,
} from '../../game'
import { factionView, knightView } from './views'

/** The prisoner screen's cards, the persuaders to choose from and the successors of a faction's head, from the game state */

/** What a knight is to another, as the screens say it (父, 兄弟, 親友, ライバル …) */
export const RELATION_LABELS: Readonly<Record<RelationType, string>> = {
  father: '父', mother: '母', son: '息子', daughter: '娘', brother: '兄弟', sister: '姉妹', married: '配偶者', best_friend: '親友', rival: 'ライバル',
}

/** What `other` is to `id`, in words, or undefined */
const relationLabel = (id: CharacterId, other: CharacterId) => {
  const relation = relationTo(id, other)
  return relation && RELATION_LABELS[relation]
}

const nameOf = (id: CharacterId) => CHARACTER_MAP[id]?.name ?? id

/** A knight's personality in short words (the label before its explanation: 忠義一筋（命令絶対） → 忠義一筋) */
export const personalityWords = (id: CharacterId): string[] =>
  (CHARACTER_MAP[id]?.personality ?? []).map((tag) => PERSONALITY_LABELS[tag]?.split('（')[0] ?? tag)

/**
 * The faction a prisoner served: theirs, or (once it fell, when they are of none) the side they were on in the battle
 * they were last captured in, or where the game starts them for a prisoner of the start (null when none is known)
 */
export function formerFactionOf(game: GameState, id: CharacterId): FactionId | null {
  const factionId = game.characters[id]?.factionId
  if (factionId) return factionId
  const captured = battlesOf(game, id).filter(({ unit }) => !unit || unit.captured).at(-1)
  if (captured) return captured.unit?.side === 'attacker' ? captured.battle.attacker : captured.battle.defender
  return CHARACTER_START.find((start) => start.id === id && start.isPrisoner)?.factionId ?? null
}

/** What the faction holding a prisoner would bring about executing them: their faction's head followed or gone, and those close to them leaving */
export function executionWarnings(game: GameState, id: CharacterId): string[] {
  const factionId = game.characters[id]?.factionId
  const lines: string[] = []
  if (factionId && isRuler(game, id)) {
    const name = FACTION_MAP[factionId]?.name ?? factionId
    lines.push(successorCandidates(game, factionId).length > 0 ? `${name}は後継者を立てます` : `${name}は跡を継ぐ者がなく滅びます`)
  }
  for (const deserter of executionDeserters(game, id)) {
    lines.push(`${nameOf(deserter)}（${nameOf(id)}の${relationLabel(id, deserter) ?? '縁者'}）が出奔します`)
  }
  return lines
}

const ACTIONS: readonly PrisonerActionView[] = ['release', 'persuade', 'execute']

/** A prisoner held in a city of the faction the screens are about, on the prisoner screen */
export function prisonerView(game: GameState, id: CharacterId): PrisonerView {
  const formerFaction = formerFactionOf(game, id)
  const headOf = isRuler(game, id) ? FACTION_MAP[game.characters[id]?.factionId ?? ''] : undefined
  const ordered = prisonerActionOf(game, id)
  const unavailable = Object.fromEntries(ACTIONS.flatMap((action) => {
    const problem = prisonerActionProblem(game, id, action)
    return problem ? [[action, problem]] : []
  }))
  return {
    knight: knightView(game, id),
    formerFaction: factionView(formerFaction) ?? null,
    fallen: formerFaction !== null && citiesOf(game, formerFaction).length === 0,
    rulerTitle: headOf && `${headOf.name}${headOf.patriarchLabel}`,
    months: prisonerMonths(game, id),
    personality: personalityWords(id),
    order: ordered && (ordered.kind === 'release' ? { kind: 'release' } : { kind: 'persuade', persuader: nameOf(ordered.persuader) }),
    unavailable,
    executionWarnings: executionWarnings(game, id),
  }
}

/** The prisoners held in a city, on the prisoner screen */
export const prisonerViews = (game: GameState, cityId: CityId): PrisonerView[] => prisonersIn(game, cityId).map((id) => prisonerView(game, id))

/**
 * The knights of the faction holding a prisoner in the city now who may persuade them, with what they are to the
 * prisoner and why one cannot (persuaderProblem); not its mercenaries nor summoned units. What makes one likelier is not told
 */
export function persuaderViews(game: GameState, prisoner: CharacterId): PersuaderView[] {
  const cityId = game.characters[prisoner]?.cityId
  const holder = holderOf(game, prisoner)
  if (!cityId || !holder) return []
  return stationedIn(game, cityId)
    .filter((id) => game.characters[id].factionId === holder && !isMercenary(id) && !isSummon(id))
    .map((id) => ({ knight: knightView(game, id), relation: relationLabel(prisoner, id), unavailableReason: persuaderProblem(game, prisoner, id) ?? undefined }))
}

/** The head of a faction executed last (the chronicle), or undefined */
export function executedRuler(game: GameState, factionId: FactionId): CharacterId | undefined {
  return prisonerRecords(game).filter((r) => r.kind === 'executed' && r.from === factionId).at(-1)?.prisoner
}

/** Those who may succeed the head of a faction, with what they were to the head before (`previous`) */
export function successorViews(game: GameState, factionId: FactionId, previous?: CharacterId): SuccessorCandidateView[] {
  return successorCandidates(game, factionId).map((id) => ({ knight: knightView(game, id), relation: previous ? relationLabel(previous, id) : undefined }))
}
