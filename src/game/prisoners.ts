import { CHARACTER_MAP } from '../data/character'
import type { PersonalityTag } from '../data/characterVoice'
import { FACTION_MAP } from '../data/faction'
import { isMercenary } from './army'
import { withPrisonerRecord } from './chronicle'
import { successorLord, withGovernor, withoutAssignee } from './economy/domestic'
import { GameRuleError } from './errors'
import { escapeOf, leaveMovements } from './movement'
import {
  citiesOf, engagementOf, isRuler, leadingKnight, movementOf, ownerOf, prisonerActionOf, prisonerMovementOf, prisonerOrderOf, stationedIn,
} from './queries'
import { isClose, isFamily, relationTo } from './relations'
import { releaseEquipment } from './relics/equipment'
import { wanderer } from './roaming'
import { loseRuler } from './succession'
import { isSummon } from './summons/character'
import { releaseSummons } from './summons/summons'
import type { CharacterId, CharacterState, CityId, FactionId, GameState, Movement, PrisonerOrder, PrisonerOrderDraft, PrisonerRecord } from './types'
import { abilitiesOf, abilityOf } from './growth/abilities'

/**
 * Prisoners (捕虜): knights captured in a battle are held in a city of the faction that took them
 * (CharacterState.prisoner). In each progress phase they may escape (runEscapes) and ride alone to the nearest city of
 * their faction; they can be taken to another city on a move or a transport (MoveOrder.prisoners).
 * The faction holding them may let them go (解放), have a knight of the city try to win them over (登用) or execute
 * them (処断) — each ordered (PrisonerOrder) and carried out as the progress phase starts (carryOutPrisonerOrder).
 */

/** A prisoner of 武力 or 知力 100 escapes in a progress phase at this rate (in proportion to the higher of them) */
export const ESCAPE_RATE = 0.25
/** A prisoner being taken along on a move or a transport escapes this many times as often */
export const ESCAPE_RATE_MOVING = 2

/**
 * The chance a prisoner escapes in a progress phase: the higher of 武力・知力 × 0.01 × ESCAPE_RATE, ESCAPE_RATE_MOVING
 * times that on the way. None when their faction has fallen (it holds no city), nor in the turn they are to be
 * released, persuaded or executed (they do not escape even when the persuasion fails)
 */
export function escapeChance(state: GameState, characterId: CharacterId): number {
  const character = state.characters[characterId]
  const data = abilitiesOf(state, characterId)
  if (!character?.prisoner || !data || !character.factionId || citiesOf(state, character.factionId).length === 0) return 0
  // One to be released, persuaded or executed this turn stays for it
  if (prisonerActionOf(state, characterId)) return 0
  const chance = Math.max(data.strength, data.intelligence) * 0.01 * ESCAPE_RATE
  return Math.min(1, prisonerMovementOf(state, characterId) ? chance * ESCAPE_RATE_MOVING : chance)
}

/**
 * The prisoners' escapes at the start of a progress phase (before its moves, so the map shows them on their way):
 * each prisoner, in id order, escapes at escapeChance and rides alone (as 単騎移動) from where they are to the
 * nearest city of their faction (escapeOf: an 'escape' movement), leaving the move or the transport they were on
 */
export function runEscapes(state: GameState, random: () => number = Math.random): GameState {
  const escaped = Object.keys(state.characters).sort().filter((id) => {
    const chance = escapeChance(state, id)
    return chance > 0 && random() < chance
  })
  if (escaped.length === 0) return state
  const characters: Record<string, CharacterState> = { ...state.characters }
  let movements: Movement[] = [...state.movements]
  let serial = state.serial
  for (const id of escaped) {
    const carrying = prisonerMovementOf(state, id)
    const at = carrying ? carrying.route[0] : characters[id].cityId!
    const escape = escapeOf(state, id, at, `escape-${serial++}`)
    characters[id] = escape.character
    movements = movements.map((m) => (m.prisoners?.includes(id) ? { ...m, prisoners: m.prisoners.filter((p) => p !== id) } : m))
    if (escape.movement) movements.push(escape.movement)
  }
  return { ...state, characters, movements, serial }
}

/**
 * How long a prisoner has been held, in months: 1 in the turn they were captured, 2 the next … (「捕縛から N ヶ月目」).
 * 0 for one not held prisoner
 */
export function prisonerMonths(state: GameState, characterId: CharacterId): number {
  const character = state.characters[characterId]
  if (!character?.prisoner) return 0
  return Math.max(1, state.turn - (character.capturedTurn ?? state.turn) + 1)
}

/**
 * Debugging: the knight held prisoner in `cityId`, as if captured there this turn: they leave their assignment in the city they
 * served in, keep their faction (none for one serving nobody) and take off what they wear (releaseEquipment); a summoned
 * unit is never held prisoner: it is gone (releaseSummons). The caller checks they may be (not a mercenary,
 * not away on a movement, the city another faction's)
 */
export function debugImprison(state: GameState, characterId: CharacterId, cityId: CityId): GameState {
  const before = state.characters[characterId]
  const served = before?.cityId ? state.cities[before.cityId] : undefined
  const cities = served && !before.prisoner
    ? { ...state.cities, [before.cityId!]: { ...served, assignments: withoutAssignee(served.assignments, characterId) } }
    : state.cities
  return releaseSummons(releaseEquipment({ ...state, cities, characters: { ...state.characters, [characterId]: { cityId, factionId: before?.factionId ?? null, prisoner: true, capturedTurn: state.turn } } }))
}

const check = (problem: string | null) => {
  if (problem) throw new GameRuleError(problem)
}

const nameOf = (id: CharacterId) => CHARACTER_MAP[id]?.name ?? id

/** What the faction holding a prisoner can do with them: let them go, try to win them over, execute them */
export type PrisonerAction = 'release' | 'persuade' | 'execute'

/** The faction holding a prisoner (the faction of the city they are held in), or undefined */
export function holderOf(state: GameState, characterId: CharacterId): FactionId | undefined {
  const character = state.characters[characterId]
  return character?.prisoner && character.cityId ? ownerOf(state, character.cityId) : undefined
}

/** A prisoner whose faction has fallen (none, or holding no city) */
const fallen = (state: GameState, characterId: CharacterId): boolean => {
  const factionId = state.characters[characterId]?.factionId
  return !factionId || citiesOf(state, factionId).length === 0
}

const ORDERED: Readonly<Record<PrisonerAction, string>> = { release: '解放を予約しています', persuade: '登用を予約しています', execute: '処断を予約しています' }

/**
 * Why the faction holding a prisoner cannot do `action` with them now, whoever's turn it is: being taken away or to
 * be this turn, a release, a persuasion or an execution already ordered; for a persuasion, the head of a faction (君主), one holding
 * a grudge against the faction, nobody in the city to persuade them. null when it can
 */
export function prisonerProblem(state: GameState, characterId: CharacterId, action: PrisonerAction): string | null {
  const holder = holderOf(state, characterId)
  if (!holder) return `${nameOf(characterId)}は捕虜ではありません`
  if (prisonerMovementOf(state, characterId)) return '移送中です'
  if (prisonerOrderOf(state, characterId)) return '移送を予約しています'
  const ordered = prisonerActionOf(state, characterId)
  if (ordered) return ORDERED[ordered.kind]
  if (action !== 'persuade') return null
  if (isRuler(state, characterId)) return '君主は登用できません'
  if (state.characters[characterId].grudge === holder) return `${FACTION_MAP[holder]?.name ?? holder}を恨んでいます`
  if (persuaders(state, characterId).length === 0) return '説得できる騎士がいません'
  return null
}

/** Why the active faction cannot do `action` with a prisoner now: not its turn, not its prisoner, or prisonerProblem */
export function prisonerActionProblem(state: GameState, characterId: CharacterId, action: PrisonerAction): string | null {
  if (state.phase !== 'strategy' || !state.activeFaction) return '手番ではありません'
  if (holderOf(state, characterId) !== state.activeFaction) return '自勢力の捕虜ではありません'
  return prisonerProblem(state, characterId, action)
}

/**
 * Why a knight cannot persuade a prisoner (説得役): it takes a knight of the faction holding them serving in the city
 * they are held in and there now, not a mercenary nor a summoned unit, not sent anywhere this turn nor persuading
 * another (engagementOf). null when they can
 */
export function persuaderProblem(state: GameState, prisoner: CharacterId, persuader: CharacterId): string | null {
  const holder = holderOf(state, prisoner)
  const character = state.characters[persuader]
  if (!holder || !character || character.prisoner || character.factionId !== holder || character.cityId !== state.characters[prisoner].cityId) {
    return `${nameOf(persuader)}はこの都市の騎士ではありません`
  }
  if (isMercenary(persuader)) return '傭兵は説得できません'
  if (isSummon(persuader)) return '召喚ユニットは説得できません'
  const engaged = engagementOf(state, persuader)
  return engaged ? `${engaged}です` : null
}

/** The knights who can persuade a prisoner now (persuaderProblem), in id order */
export function persuaders(state: GameState, prisoner: CharacterId): CharacterId[] {
  const cityId = state.characters[prisoner]?.cityId
  return cityId ? stationedIn(state, cityId).filter((id) => !persuaderProblem(state, prisoner, id)) : []
}

/** Orders a release, a persuasion or an execution of a prisoner of the active faction, carried out as the progress phase starts */
export function addPrisonerOrder(state: GameState, draft: PrisonerOrderDraft): GameState {
  if (draft.factionId !== state.activeFaction) throw new GameRuleError('手番ではありません')
  check(prisonerActionProblem(state, draft.prisoner, draft.kind))
  if (draft.kind === 'persuade') check(persuaderProblem(state, draft.prisoner, draft.persuader))
  const order: PrisonerOrder = { ...draft, id: `prisoner-${state.serial}` }
  return { ...state, prisonerOrders: [...state.prisonerOrders, order], serial: state.serial + 1 }
}

/** Takes back a release, a persuasion or an execution of the active faction during its strategy phase */
export function cancelPrisonerOrder(state: GameState, orderId: string): GameState {
  const order = state.prisonerOrders.find((o) => o.id === orderId)
  if (!order) return state
  if (state.phase !== 'strategy' || state.activeFaction !== order.factionId) throw new GameRuleError('手番でない勢力の予約は取り消せません')
  return { ...state, prisonerOrders: state.prisonerOrders.filter((o) => o.id !== orderId) }
}

/**
 * 登用の成功率. Never shown in the game (the player guesses): the debug console tells it (prisoner chance).
 * The prisoner's 信条 sets where it starts (none: PERSUADE_BELIEF_NONE), their 行動・気質 move it, and so do the
 * persuader's 魅力 and what they are to the prisoner, the months held (from the second on) and their faction fallen
 */
export const PERSUADE_BELIEF: Readonly<Partial<Record<PersonalityTag, number>>> = { loyal: 0.05, devout: 0.15, nihilist: 0.25, ambitious: 0.3 }
export const PERSUADE_BELIEF_NONE = 0.2
export const PERSUADE_TRAITS: Readonly<Partial<Record<PersonalityTag, number>>> = { pragmatic: 0.1, valiant: -0.05, stubborn: -0.1, sociable: 0.05 }
/** For each point of the persuader's 魅力 above 50 (below: less) */
export const PERSUADE_CHARM_RATE = 0.003
/** The persuader being family (血縁・配偶者), a best friend, a rival of theirs */
export const PERSUADE_FAMILY = 0.3
export const PERSUADE_BEST_FRIEND = 0.25
export const PERSUADE_RIVAL = 0.15
/** For each month held from the second on, up to PERSUADE_MONTHS_MAX */
export const PERSUADE_MONTHLY = 0.02
export const PERSUADE_MONTHS_MAX = 0.2
/** Their faction has fallen */
export const PERSUADE_FALLEN = 0.2
export const PERSUADE_MAX = 0.95

/** What makes up the chance of a persuasion (persuadeChance), each with its share: for the debug console */
export function persuadeFactors(state: GameState, prisoner: CharacterId, persuader: CharacterId): { label: string; value: number }[] {
  const tags = CHARACTER_MAP[prisoner]?.personality ?? []
  const belief = tags.find((tag) => PERSUADE_BELIEF[tag] !== undefined)
  const relation = relationTo(prisoner, persuader)
  const relationShare = isFamily(relation) ? PERSUADE_FAMILY : relation === 'best_friend' ? PERSUADE_BEST_FRIEND : relation === 'rival' ? PERSUADE_RIVAL : 0
  const months = Math.min(PERSUADE_MONTHS_MAX, (Math.max(1, prisonerMonths(state, prisoner)) - 1) * PERSUADE_MONTHLY)
  return [
    { label: `信条（${belief ?? 'なし'}）`, value: belief ? PERSUADE_BELIEF[belief]! : PERSUADE_BELIEF_NONE },
    ...tags.filter((tag) => PERSUADE_TRAITS[tag] !== undefined).map((tag) => ({ label: tag, value: PERSUADE_TRAITS[tag]! })),
    { label: `説得役の魅力（${abilityOf(state, persuader, 'charm', 50)}）`, value: (abilityOf(state, persuader, 'charm', 50) - 50) * PERSUADE_CHARM_RATE },
    ...(relationShare > 0 ? [{ label: `関係（${relation}）`, value: relationShare }] : []),
    { label: `捕縛から${prisonerMonths(state, prisoner)}ヶ月目`, value: months },
    ...(fallen(state, prisoner) ? [{ label: '元の勢力が滅亡', value: PERSUADE_FALLEN }] : []),
  ]
}

/**
 * The chance `persuader` wins `prisoner` over in a progress phase (persuadeFactors, 0..PERSUADE_MAX). 0 for the head of
 * a faction (君主) or one holding a grudge against the faction holding them
 */
export function persuadeChance(state: GameState, prisoner: CharacterId, persuader: CharacterId): number {
  const holder = holderOf(state, prisoner)
  if (!holder || isRuler(state, prisoner) || state.characters[prisoner].grudge === holder) return 0
  const sum = persuadeFactors(state, prisoner, persuader).reduce((total, f) => total + f.value, 0)
  return Math.round(Math.min(PERSUADE_MAX, Math.max(0, sum)) * 1000) / 1000
}

/** A record of what the faction holding a prisoner did with them, as they are now (before it is done) */
function recordOf(state: GameState, prisoner: CharacterId): Omit<PrisonerRecord, 'kind'> {
  const { cityId, factionId } = state.characters[prisoner]
  return { turn: state.turn, prisoner, by: ownerOf(state, cityId!)!, cityId: cityId!, from: factionId, months: prisonerMonths(state, prisoner) }
}

/**
 * What came of a release, a persuasion or an execution carried out: the prisoner rode off home (released) or, their
 * faction fallen, wanders (wandering); they were won over (recruited) or not (refused); they were executed (executed);
 * or it could not be carried out any more (void)
 */
export type PrisonerOrderOutcome = 'released' | 'wandering' | 'recruited' | 'refused' | 'executed' | 'void'

/**
 * Whether a release, a persuasion or an execution ordered can still be carried out: the prisoner still held in a city
 * of the faction that ordered it (and not being taken away), and for a persuasion the persuader still serving in that
 * city and there
 */
export function prisonerOrderStands(state: GameState, order: PrisonerOrder): boolean {
  const character = state.characters[order.prisoner]
  if (!character?.prisoner || holderOf(state, order.prisoner) !== order.factionId || prisonerMovementOf(state, order.prisoner)) return false
  if (order.kind !== 'persuade') return true
  const persuader = state.characters[order.persuader]
  return Boolean(persuader && !persuader.prisoner && persuader.factionId === order.factionId && persuader.cityId === character.cityId && !movementOf(state, order.persuader))
}

/**
 * Carries out a release, a persuasion or an execution ordered this turn (prisonerOrderStands; one that cannot be is
 * void), and takes it off the progress phase's queue (MarchState.prisonerOrders):
 * - A prisoner released rides alone to the nearest city of their faction, as one escaping does (escapeOf, `released`:
 *   nobody captures them on the way); one whose faction has fallen wanders (放浪) from where they were held.
 * - A persuasion wins the prisoner over at persuadeChance (one draw of `random`): they serve the faction in that city.
 *   Failing, nothing happens: they stay a prisoner (they may be persuaded again).
 * - An execution: the prisoner is gone for good (carryOutExecution), and so is the order (nothing refers to them).
 * All are kept in the chronicle (a persuasion failing is not). A release or a persuasion stays ordered until the turn
 * ends (the prisoners persuaded in vain do not escape: escapeChance)
 */
export function carryOutPrisonerOrder(state: GameState, orderId: string, random: () => number = Math.random): { state: GameState; outcome: PrisonerOrderOutcome } {
  const order = state.prisonerOrders.find((o) => o.id === orderId)
  const next = state.march?.prisonerOrders?.includes(orderId)
    ? { ...state, march: { ...state.march, prisonerOrders: state.march.prisonerOrders.filter((id) => id !== orderId) } }
    : state
  if (!order || !prisonerOrderStands(next, order)) return { state: next, outcome: 'void' }
  const cityId = next.characters[order.prisoner].cityId!
  if (order.kind === 'execute') return { state: carryOutExecution(next, order.prisoner, random), outcome: 'executed' }
  if (order.kind === 'release') {
    const record: PrisonerRecord = { ...recordOf(next, order.prisoner), kind: 'released' }
    const escape = escapeOf(next, order.prisoner, cityId, `escape-${next.serial}`, true)
    return {
      state: {
        ...next,
        characters: { ...next.characters, [order.prisoner]: escape.character },
        movements: escape.movement ? [...next.movements, escape.movement] : next.movements,
        chronicle: withPrisonerRecord(next.chronicle, record),
        serial: next.serial + 1,
      },
      outcome: escape.movement ? 'released' : 'wandering',
    }
  }
  if (random() >= persuadeChance(next, order.prisoner, order.persuader)) return { state: next, outcome: 'refused' }
  const record: PrisonerRecord = { ...recordOf(next, order.prisoner), kind: 'recruited', persuader: order.persuader }
  return {
    state: {
      ...next,
      characters: { ...next.characters, [order.prisoner]: { cityId, factionId: order.factionId } },
      chronicle: withPrisonerRecord(next.chronicle, record),
    },
    outcome: 'recruited',
  }
}

/**
 * The releases, persuasions and executions ordered this turn that `which` picks (all when omitted), in the order they were made
 * (carryOutPrisonerOrder): those of the factions not the player's as the progress phase starts; those of a faction
 * the player plays are queued for their dialogues (MarchState.prisonerOrders), and any left of them before the moves
 */
export function runPrisonerOrders(state: GameState, random: () => number = Math.random, which: (order: PrisonerOrder) => boolean = () => true): GameState {
  return state.prisonerOrders.filter(which).reduce((next, order) => carryOutPrisonerOrder(next, order.id, random).state, state)
}

/** The releases, persuasions and executions still queued for their dialogues in the progress phase, carried out without them (before its moves) */
export function runQueuedPrisonerOrders(state: GameState, random: () => number = Math.random): GameState {
  const queued = state.march?.prisonerOrders ?? []
  return queued.reduce((next, id) => carryOutPrisonerOrder(next, id, random).state, state)
}

/**
 * Those close to a prisoner (血縁・配偶者・親友) in the game, who will hate the faction executing them, in id order: not
 * mercenaries, and not the head (君主) of that faction, who ordered it
 */
function mourners(state: GameState, prisoner: CharacterId): CharacterId[] {
  const by = holderOf(state, prisoner)
  return Object.keys(state.characters).sort().filter((id) =>
    id !== prisoner && isClose(relationTo(prisoner, id)) && !isMercenary(id) && !isSummon(id) && !(by && state.rulers[by] === id))
}

/** Those close to a prisoner serving the faction holding them, who leave it (出奔) when it executes them (carryOutExecution) */
export function executionDeserters(state: GameState, prisoner: CharacterId): CharacterId[] {
  const by = holderOf(state, prisoner)
  return mourners(state, prisoner).filter((id) => {
    const c = state.characters[id]
    return c.factionId === by && !c.prisoner && !c.roaming
  })
}

/** Those close to a prisoner elsewhere (other factions, wandering, held prisoner) who will hate the faction executing them */
export function executionGrudges(state: GameState, prisoner: CharacterId): CharacterId[] {
  const deserters = executionDeserters(state, prisoner)
  return mourners(state, prisoner).filter((id) => !deserters.includes(id))
}

/**
 * A knight's orders this turn are off: out of the invasions (one left without a knight able to lead it is off; its
 * commander gone, the knight of the highest rank left leads), the moves (one left without knights is off), the
 * transports and the persuasions they were to make
 */
function withoutOrdersOf(state: GameState, id: CharacterId): GameState {
  const orders = state.orders.flatMap((o) => {
    if (!o.knights.includes(id)) return [o]
    const knights = o.knights.filter((k) => k !== id)
    const commander = o.commander === id ? leadingKnight(state, knights) : o.commander
    return commander === undefined ? [] : [{ ...o, knights, commander, ...(o.units && { units: o.units.filter((u) => u.knightId !== id) }) }]
  })
  const moveOrders = state.moveOrders.flatMap((o) => {
    if (!o.knights.includes(id)) return [o]
    const knights = o.knights.filter((k) => k !== id)
    return knights.length > 0 ? [{ ...o, knights }] : []
  })
  return {
    ...state,
    orders,
    moveOrders,
    transportOrders: state.transportOrders.filter((o) => o.knight !== id),
    prisonerOrders: state.prisonerOrders.filter((o) => !(o.kind === 'persuade' && o.persuader === id)),
  }
}

/**
 * A knight leaving the faction they serve (出奔) holding a grudge against it: wandering (放浪) from where they are (on a
 * movement: where it is; it goes on without them), off their orders and their assignment (a lord followed by another:
 * successorLord). What they wear goes back to the box (the caller releases it)
 */
function desert(state: GameState, id: CharacterId, grudge: FactionId, random: () => number): GameState {
  const { cityId } = state.characters[id]
  const at = movementOf(state, id)?.route[0] ?? cityId!
  let next = withoutOrdersOf(leaveMovements(state, id), id)
  next = { ...next, characters: { ...next.characters, [id]: wanderer(at, grudge) } }
  const city = cityId ? next.cities[cityId] : undefined
  if (city) {
    const lord = city.assignments.governor === id
    const assignments = withoutAssignee(city.assignments, id)
    next = {
      ...next,
      cities: { ...next.cities, [cityId!]: { ...city, assignments: lord ? withGovernor(assignments, successorLord(next, cityId!, new Set([id]), random)) : assignments } },
    }
  }
  return next
}

/** Debugging: executes a prisoner of any faction there and then, whoever's turn it is (prisonerProblem) */
export function debugExecute(state: GameState, prisoner: CharacterId, random: () => number = Math.random): GameState {
  check(prisonerProblem(state, prisoner, 'execute'))
  return carryOutExecution(state, prisoner, random)
}

/**
 * The faction holding a prisoner executes them (処断): the knight is gone for good (out of `characters`, and out of
 * the orders; the character data keeps them). Those close to them (血縁・配偶者・親友) hate the faction (grudge): those
 * serving it leave it (出奔: executionDeserters), the others hold the grudge where they are (executionGrudges). The
 * head (君主) of a faction executed is followed by another (loseRuler). Kept in the chronicle
 */
function carryOutExecution(state: GameState, prisoner: CharacterId, random: () => number): GameState {
  const by = holderOf(state, prisoner)!
  const from = state.characters[prisoner].factionId
  const ruler = isRuler(state, prisoner)
  const deserters = executionDeserters(state, prisoner)
  const grudges = executionGrudges(state, prisoner)
  const record: PrisonerRecord = { ...recordOf(state, prisoner), kind: 'executed' }
  const characters: Record<CharacterId, CharacterState> = { ...state.characters }
  delete characters[prisoner]
  for (const id of grudges) characters[id] = { ...characters[id], grudge: by }
  const prisonerOrders = state.prisonerOrders.filter((o) => o.prisoner !== prisoner)
  let next: GameState = { ...state, characters, prisonerOrders, chronicle: withPrisonerRecord(state.chronicle, record) }
  for (const id of deserters) next = desert(next, id, by, random)
  if (ruler && from) next = loseRuler(next, from, prisoner, by, random)
  return releaseSummons(releaseEquipment(next))
}

/** Debugging: a prisoner held as if captured `months` months ago (1: this turn) */
export function debugSetPrisonerMonths(state: GameState, characterId: CharacterId, months: number): GameState {
  const character = state.characters[characterId]
  if (!character?.prisoner) return state
  return { ...state, characters: { ...state.characters, [characterId]: { ...character, capturedTurn: state.turn - Math.max(1, months) + 1 } } }
}
