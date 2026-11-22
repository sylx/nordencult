import { DOMESTIC_EXP_PER_MONTH } from '../economy/balance'
import { CITY_IDS } from '../world'
import type { CharacterId, FactionId, GameEvent, GameState, KnightGrew, KnightRecovered } from '../types'
import { dueToHeal, heal } from './conditions'
import { addExperience, growthMultiplier, hasGrown } from './experience'

/** Who serves in a city as its lord or an officer, each once, the lord first */
function servingIn(state: GameState, cityId: string): CharacterId[] {
  const { governor, officers } = state.cities[cityId]?.assignments ?? { officers: {} }
  return [...new Set([...(governor ? [governor] : []), ...Object.values(officers ?? {}).flat()])]
}

/**
 * The knights' month (an economy run, after the rest of it; `turn` the turn starting): every lord and officer of every
 * city gains DOMESTIC_EXP_PER_MONTH × their 成長度's multiplier of domestic experience (a mercenary nothing), which may
 * raise their 政治・魅力; then 負傷・病気 due by `turn` heal. The factions the player plays are told of their knights
 * who grew (KnightGrew) and healed (KnightRecovered), one event each a run
 */
export function runGrowth(state: GameState, turn: number, random: () => number = Math.random): GameState {
  let next = state
  const healed = new Map<FactionId, KnightRecovered['knights'][number][]>()
  for (const { characterId, kinds } of dueToHeal(state, turn)) {
    for (const kind of kinds) next = heal(next, characterId, kind)
    const factionId = state.characters[characterId].factionId
    if (factionId && state.playerFactions.includes(factionId)) healed.set(factionId, [...healed.get(factionId) ?? [], { characterId, conditions: kinds }])
  }

  const grew = new Map<FactionId, KnightGrew['knights'][number][]>()
  for (const cityId of CITY_IDS) {
    for (const id of servingIn(next, cityId)) {
      const { state: after, result } = addExperience(next, id, { domestic: DOMESTIC_EXP_PER_MONTH * growthMultiplier(id) }, random)
      next = after
      const factionId = next.characters[id]?.factionId
      if (!hasGrown(result) || !factionId || !state.playerFactions.includes(factionId)) continue
      grew.set(factionId, [...grew.get(factionId) ?? [], { characterId: id, gains: result.gains, newSkills: result.newSkills }])
    }
  }

  let serial = next.serial
  const events: GameEvent[] = [
    ...[...grew].map(([factionId, knights]): KnightGrew => ({ id: `event-${serial++}`, kind: 'knightGrew', turn, factionId, knights })),
    ...[...healed].map(([factionId, knights]): KnightRecovered => ({ id: `event-${serial++}`, kind: 'knightRecovered', turn, factionId, knights })),
  ]
  return events.length > 0 ? { ...next, events: [...next.events, ...events], serial } : next
}
