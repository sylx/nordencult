import { BUILDING_MAP } from '../data/buildings'
import { CHARACTER_MAP } from '../data/character'
import { CITY_LIST, CITY_MAP } from '../data/city'
import { FACTION_MAP } from '../data/faction'
import { RELIC_MAP } from '../data/relics'
import { TECH_MAP } from '../data/techs'
import { ABILITY_KEYS, createInitialState, isGrowthUnitType, wanderer, type CharacterState, type GameState } from '../game'

/** The first problems are enough to tell why a save is not read */
const LIMIT = 8

const kindOf = (value: unknown): string => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value)

/** Paths of the numbers JSON cannot keep (NaN, Infinity: they would come back null) */
function unsavableNumbers(value: unknown, path: string, found: string[]): void {
  if (found.length >= LIMIT) return
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) found.push(path)
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => unsavableNumbers(item, `${path}[${index}]`, found))
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) unsavableNumbers(item, path ? `${path}.${key}` : key, found)
  }
}

/** The fields that may be null, and the kind of what they hold otherwise */
const NULLABLE: Readonly<Record<string, string>> = { activeFaction: 'string', lastEconomy: 'object', march: 'object', lastBattle: 'object' }

let kinds: Record<string, string> | null = null
/** Every field of a new game's state and its kind */
function fieldKinds(): Record<string, string> {
  kinds ??= Object.fromEntries(Object.entries(createInitialState()).map(([key, value]) => [key, kindOf(value)]))
  return kinds
}

/**
 * Why a state cannot be saved or loaded, in words for the player (the first few); none: it can.
 * It looks at what a broken or outdated save gets wrong: fields missing, numbers that are no numbers, and ids the
 * game's data does not have (cities, characters, factions, relics, technologies, buildings). It does not check the rules
 */
export function saveProblems(state: GameState): string[] {
  const problems: string[] = []
  const add = (problem: string) => { if (problems.length < LIMIT && !problems.includes(problem)) problems.push(problem) }
  const raw = state as unknown as Record<string, unknown>

  // Every field a new game has, of the same kind (a field that may be null is of either)
  for (const [key, kind] of Object.entries(fieldKinds())) {
    const found = kindOf(raw[key])
    if (found === 'undefined') add(`${key} がありません`)
    else if (NULLABLE[key] ? found !== 'null' && found !== NULLABLE[key] : found !== kind) add(`${key} の形が違います`)
  }
  if (problems.length > 0) return problems

  if (!Number.isInteger(state.turn) || state.turn < 1) add('ターンの数が正しくありません')
  if (state.phase !== 'strategy' && state.phase !== 'march') add('フェーズが正しくありません')
  if ((state.phase === 'march') !== (state.march !== null)) add('進行フェーズの状態が食い違っています')
  // The chronicle is walked apart: it is large, and the rules never read it
  const { chronicle, ...core } = state
  const numbers: string[] = []
  unsavableNumbers(core, '', numbers)
  for (const path of numbers) add(`${path} が数ではありません`)
  if (kindOf(chronicle.cities) !== 'object' || !Array.isArray(chronicle.battles) || !Array.isArray(chronicle.prisoners)) add('記録（chronicle）の形が違います')

  const faction = (id: unknown, where: string) => { if (typeof id !== 'string' || !FACTION_MAP[id]) add(`${where}: 勢力 ${String(id)} はデータにありません`) }
  const city = (id: unknown, where: string) => { if (typeof id !== 'string' || !CITY_MAP[id]) add(`${where}: 都市 ${String(id)} はデータにありません`) }
  const character = (id: unknown, where: string) => {
    if (typeof id !== 'string' || !state.characters[id]) add(`${where}: 騎士 ${String(id)} がいません`)
  }

  for (const id of state.playerFactions) faction(id, 'プレイヤーの勢力')
  if (state.activeFaction !== null) faction(state.activeFaction, '手番')
  for (const [cityId, owner] of Object.entries(state.cityOwners)) {
    city(cityId, '都市の持ち主')
    faction(owner, '都市の持ち主')
  }
  for (const { id } of CITY_LIST) if (!state.cities[id]) add(`都市 ${id} の状態がありません`)
  for (const [cityId, cityState] of Object.entries(state.cities)) {
    city(cityId, '都市')
    for (const buildingId of cityState.buildings ?? []) if (!BUILDING_MAP[buildingId]) add(`都市 ${cityId}: 施設 ${buildingId} はデータにありません`)
    const work = cityState.construction?.work
    if (work?.kind === 'building' && !BUILDING_MAP[work.buildingId]) add(`都市 ${cityId}: 建設中の施設 ${work.buildingId} はデータにありません`)
    if (work && work.kind !== 'building' && !RELIC_MAP[work.relicId]) add(`都市 ${cityId}: 遺物 ${work.relicId} はデータにありません`)
    const { governor, officers } = cityState.assignments ?? { officers: {} }
    for (const id of [...(governor ? [governor] : []), ...Object.values(officers ?? {}).flat()]) character(id, `都市 ${cityId} の役目`)
  }
  for (const [id, c] of Object.entries(state.characters)) {
    if (!CHARACTER_MAP[id] && !state.summons[id]) add(`騎士 ${id} はデータにありません`)
    if (c.cityId !== null) city(c.cityId, `騎士 ${id}`)
    if (c.factionId !== null) faction(c.factionId, `騎士 ${id}`)
    if (c.roaming !== undefined) city(c.roaming, `騎士 ${id}`)
    if (c.growth !== undefined) {
      const { combat, domestic, gains } = c.growth
      const exp = (value: unknown) => typeof value === 'number' && value >= 0
      if (kindOf(combat) !== 'object' || !Object.entries(combat).every(([type, value]) => isGrowthUnitType(type) && exp(value))
        || !exp(domestic) || kindOf(gains) !== 'object'
        || !Object.entries(gains).every(([key, value]) => (ABILITY_KEYS as readonly string[]).includes(key) && Number.isInteger(value))) {
        add(`騎士 ${id}: 成長の形が違います`)
      }
    }
    if (c.conditions !== undefined && (kindOf(c.conditions) !== 'object'
      || !Object.entries(c.conditions).every(([kind, value]) => (kind === 'injured' || kind === 'sick') && Number.isInteger(value?.until)))) {
      add(`騎士 ${id}: 状態（負傷・病気）の形が違います`)
    }
  }
  for (const id of Object.keys(state.summons)) character(id, '召喚ユニット')
  for (const [factionId, id] of Object.entries(state.rulers)) {
    faction(factionId, '君主')
    character(id, `${factionId} の君主`)
  }
  for (const order of state.prisonerOrders) {
    faction(order.factionId, `捕虜の予約 ${order.id}`)
    character(order.prisoner, `捕虜の予約 ${order.id}`)
    if (order.kind === 'persuade') character(order.persuader, `捕虜の予約 ${order.id}`)
  }
  for (const factionId of state.pendingSuccession) faction(factionId, '後継者の選択')
  for (const id of Object.keys(state.mercenaries)) if (!CHARACTER_MAP[id]?.mercenaryInfo) add(`傭兵 ${id} はデータにありません`)
  for (const [factionId, items] of Object.entries(state.relics)) {
    faction(factionId, '遺物')
    for (const item of items) {
      if (!RELIC_MAP[item.relicId]) add(`遺物 ${item.relicId} はデータにありません`)
      if (item.equippedBy) character(item.equippedBy.characterId, `遺物 ${item.id} の装備`)
      if (item.buildingIn !== undefined) city(item.buildingIn, `遺物 ${item.id}`)
    }
  }
  for (const [factionId, research] of Object.entries(state.research)) {
    faction(factionId, '研究')
    for (const techId of [...(research.current ? [research.current] : []), ...research.researched, ...Object.keys(research.progress)]) {
      if (!TECH_MAP[techId]) add(`技術 ${techId} はデータにありません`)
    }
  }
  for (const factionId of [...Object.keys(state.gold), ...Object.keys(state.mercenaryStanding)]) faction(factionId, '勢力ごとの値')
  for (const order of state.orders) {
    faction(order.factionId, `出撃 ${order.id}`)
    city(order.from, `出撃 ${order.id}`)
    city(order.to, `出撃 ${order.id}`)
    for (const id of order.knights) character(id, `出撃 ${order.id}`)
  }
  for (const move of [...state.moveOrders, ...state.movements]) {
    faction(move.factionId, `移動 ${move.id}`)
    city(move.from, `移動 ${move.id}`)
    city(move.to, `移動 ${move.id}`)
    for (const id of [...move.knights, ...move.prisoners ?? []]) character(id, `移動 ${move.id}`)
  }
  for (const transport of state.transportOrders) {
    faction(transport.factionId, `輸送 ${transport.id}`)
    city(transport.from, `輸送 ${transport.id}`)
    city(transport.to, `輸送 ${transport.id}`)
    character(transport.knight, `輸送 ${transport.id}`)
  }
  const battle = state.march?.current
  if (battle) {
    city(battle.cityId, `戦闘 ${battle.id}`)
    for (const id of [...battle.attacker.knights, ...battle.defender.knights]) character(id, `戦闘 ${battle.id}`)
  }
  return problems
}

/** `record` with the keys of `initial` it does not have */
const withMissing = <T>(record: Readonly<Record<string, T>>, initial: Readonly<Record<string, T>>): Record<string, T> => ({ ...initial, ...record })

/**
 * A save made before the game's data grew, with what the data has since: the characters, mercenaries, cities and
 * factions the state does not know are added as a new game starts them. A character whose city is not their
 * faction's in this game (or a prisoner whose city is not another faction's) starts serving nobody, in that city;
 * a new city's lord governs it only when the lord is new too. What the state already has is left as it is
 * (the same object comes back when nothing is missing). Ids the data no longer has are not its business (saveProblems)
 */
export function reconcile(state: GameState): GameState {
  const initial = createInitialState(state.playerFactions)
  const missing = (record: object, from: object) => Object.keys(from).some((id) => !(id in record))
  const records = ['characters', 'mercenaries', 'cities', 'gold', 'research', 'relics', 'mercenaryStanding'] as const
  // A faction the state has no head of may have been destroyed; only one new to the data (not in gold) gets its head
  if (!records.some((key) => missing(state[key], initial[key]))) return state

  const cityOwners = { ...state.cityOwners }
  const cities = { ...state.cities }
  for (const [id, city] of Object.entries(initial.cities)) {
    if (cities[id]) continue
    const { governor } = city.assignments
    cities[id] = governor && state.characters[governor] ? { ...city, assignments: { officers: {} } } : city
    if (initial.cityOwners[id]) cityOwners[id] = initial.cityOwners[id]
  }
  const characters: Record<string, CharacterState> = { ...state.characters }
  for (const [id, start] of Object.entries(initial.characters)) {
    if (characters[id]) continue
    const owner = start.cityId === null ? undefined : cityOwners[start.cityId]
    const inPlace = start.cityId === null || (start.prisoner ? owner !== undefined && owner !== start.factionId : owner === start.factionId)
    characters[id] = inPlace ? start : wanderer(start.cityId!)
  }
  return {
    ...state,
    cityOwners,
    cities,
    characters,
    mercenaries: withMissing(state.mercenaries, initial.mercenaries),
    gold: withMissing(state.gold, initial.gold),
    research: withMissing(state.research, initial.research),
    relics: withMissing(state.relics, initial.relics),
    mercenaryStanding: withMissing(state.mercenaryStanding, initial.mercenaryStanding),
    rulers: { ...newHeads(state, initial, characters), ...state.rulers },
  }
}

/** The heads of the factions new to the data (the state has no gold of), those of them in place in the state */
function newHeads(state: GameState, initial: GameState, characters: Readonly<Record<string, CharacterState>>): Record<string, string> {
  return Object.fromEntries(Object.entries(initial.rulers)
    .filter(([factionId, id]) => !(factionId in state.gold) && characters[id]?.factionId === factionId))
}
