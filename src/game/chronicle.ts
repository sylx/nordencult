import type {
  Battle, BattleFate, BattleRecord, BattleRecordUnit, BattleRetreat, BattleSide, BattleSurvivor, BattleWinner, BattleWipeout, BattleEndReason,
  CharacterId, Chronicle, CityChronicle, CityChronicleEvent, CityId, CityRecord, GameState, Imprisonment, PrisonerRecord,
} from './types'

/**
 * 記録 (GameState.chronicle): each city's numbers turn by turn, the battles fought and what was done with the
 * prisoners, only ever added to.
 * The rules never read it: only the screens and the debug console do
 */

type CityNumbers = Omit<CityRecord, 'turn'>

const NO_CITY: CityChronicle = { population: [], market: [], production: [], baseMarket: [], baseProduction: [], events: [] }

/** With a city's numbers for the next turn (and what happened to it in the economy run starting that turn) */
export function withCityNumbers(chronicle: Chronicle, cityId: CityId, numbers: CityNumbers, events: readonly CityChronicleEvent[] = []): Chronicle {
  const city = chronicle.cities[cityId] ?? NO_CITY
  const next: CityChronicle = {
    population: [...city.population, numbers.population],
    market: [...city.market, numbers.market],
    production: [...city.production, numbers.production],
    baseMarket: [...city.baseMarket, numbers.baseMarket],
    baseProduction: [...city.baseProduction, numbers.baseProduction],
    events: events.length > 0 ? [...city.events, ...events] : city.events,
  }
  return { ...chronicle, cities: { ...chronicle.cities, [cityId]: next } }
}

/** With what a faction did with a prisoner */
export const withPrisonerRecord = (chronicle: Chronicle, record: PrisonerRecord): Chronicle =>
  ({ ...chronicle, prisoners: [...chronicle.prisoners ?? [], record] })

/** What the factions did with their prisoners, oldest first */
export const prisonerRecords = (state: Pick<GameState, 'chronicle'>): readonly PrisonerRecord[] => state.chronicle.prisoners ?? []

export function withCityEvent(chronicle: Chronicle, cityId: CityId, event: CityChronicleEvent): Chronicle {
  const city = chronicle.cities[cityId] ?? NO_CITY
  return { ...chronicle, cities: { ...chronicle.cities, [cityId]: { ...city, events: [...city.events, event] } } }
}

/** A city's numbers at the start of each turn so far, oldest first */
export function cityRecords(state: Pick<GameState, 'chronicle'>, cityId: CityId): CityRecord[] {
  const city = state.chronicle.cities[cityId] ?? NO_CITY
  return city.population.map((population, index) => ({
    turn: index + 1, population, market: city.market[index], production: city.production[index],
    baseMarket: city.baseMarket[index], baseProduction: city.baseProduction[index],
  }))
}

/** What happened to a city so far, oldest first */
export const cityEvents = (state: Pick<GameState, 'chronicle'>, cityId: CityId): readonly CityChronicleEvent[] =>
  state.chronicle.cities[cityId]?.events ?? []

/** What resolveBattle knows of a battle as it resolves it */
export interface BattleOutcomeFacts {
  turn: number
  battle: Battle
  winner: BattleWinner
  reason: BattleEndReason | null
  retreats: readonly BattleRetreat[]
  wipeouts: readonly BattleWipeout[]
  /** The units still on the battlefield when it was decided */
  remaining: readonly BattleSurvivor[]
  /** Knights the winning side took prisoner */
  prisoners: readonly Imprisonment[]
  /** Knights captured in the city taken without a battle */
  captives: readonly CharacterId[]
  /** The summoned units' names as the battle started */
  summonNames: Readonly<Record<CharacterId, string>>
  /** Each unit's 勲功, by side in the order of its army's units (unitMerits); omitted: none */
  merits?: Readonly<Record<BattleSide, readonly number[]>>
  /** 勲功第一〜第三 of the side that won; omitted: none */
  meritRanks?: readonly CharacterId[]
}

/**
 * The record of a battle: each unit with the soldiers it started and left with and how it left.
 * A unit without a knight cannot be told from the others of its side, so those are matched in order: the ones
 * still on the battlefield first, then the ones that retreated; the rest were wiped out
 */
export function battleRecord({
  turn, battle, winner, reason, retreats, wipeouts, remaining, prisoners, captives, summonNames, merits, meritRanks,
}: BattleOutcomeFacts): BattleRecord {
  const held = new Set(prisoners.map((p) => p.characterId))
  const units: BattleRecordUnit[] = []
  for (const side of ['attacker', 'defender'] as const satisfies readonly BattleSide[]) {
    const army = battle[side]
    const unled = {
      survived: remaining.filter((u) => u.side === side && u.knightId === null).map((u) => u.soldiers),
      retreated: retreats.filter((r) => r.side === side && r.knightId === null).map((r) => r.soldiers),
    }
    for (const [index, unit] of army.units.entries()) {
      const merit = merits?.[side][index] ?? 0
      let fate: BattleFate = 'wipedOut'
      let left = 0
      if (unit.knightId === null) {
        if (unled.survived.length > 0) [fate, left] = ['survived', unled.survived.shift()!]
        else if (unled.retreated.length > 0) [fate, left] = ['retreated', unled.retreated.shift() ?? unit.soldiers]
      } else {
        const retreat = retreats.find((r) => r.side === side && r.knightId === unit.knightId)
        const survivor = remaining.find((u) => u.side === side && u.knightId === unit.knightId)
        if (retreat) [fate, left] = ['retreated', retreat.captured ? 0 : retreat.soldiers ?? unit.soldiers]
        else if (!wipeouts.some((w) => w.side === side && w.knightId === unit.knightId) && survivor) [fate, left] = ['survived', survivor.soldiers]
      }
      units.push({
        side, knightId: unit.knightId,
        ...(unit.knightId !== null && summonNames[unit.knightId] !== undefined && { name: summonNames[unit.knightId] }),
        ...(unit.knightId !== null && unit.knightId === army.commander && { commander: true as const }),
        unitType: unit.unitType, soldiers: unit.soldiers, left, fate,
        ...(unit.knightId !== null && held.has(unit.knightId) && { captured: true as const }),
        ...(merit > 0 && { merit }),
      })
    }
  }
  return {
    id: battle.id, turn, cityId: battle.cityId, attacker: battle.attacker.factionId, defender: battle.defender.factionId,
    winner, reason, cityCaptured: winner === 'attacker', units,
    ...(captives.length > 0 && { captives: [...captives] }),
    ...(meritRanks && meritRanks.length > 0 && { meritRanks: [...meritRanks] }),
  }
}

/** A battle a knight was in: the record, and the unit they led (null: captured in a city taken without a battle) */
export interface KnightBattle {
  battle: BattleRecord
  unit: BattleRecordUnit | null
}

/** The battles a knight (or a summoned unit) was in so far, oldest first */
export function battlesOf(state: Pick<GameState, 'chronicle'>, knightId: CharacterId): KnightBattle[] {
  return state.chronicle.battles.flatMap((battle): KnightBattle[] => {
    const unit = battle.units.find((u) => u.knightId === knightId)
    return unit ? [{ battle, unit }] : battle.captives?.includes(knightId) ? [{ battle, unit: null }] : []
  })
}
