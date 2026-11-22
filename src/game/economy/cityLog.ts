import { CHARACTER_MAP } from '../../data/character'
import { abilitiesOf, type CharacterLookup } from '../growth/abilities'
import { MAX_MORALE } from '../army'
import type {
  AffairsResult, CityChange, CityChangePart, CityEconomy, CityId, CityLogLine, CityRecord, CityState, ConstructionWork,
} from '../types'
import {
  GROWTH_COEF_COMMERCE, GROWTH_COEF_PRODUCTION, POP_GROWTH_COEF_MARKET, POP_GROWTH_COEF_PRODUCTION, POP_GROWTH_FACILITY_BASE,
  POP_GROWTH_GOVERNOR_DIVISOR,
} from './balance'
import { affairsGrowth, outputOf, type BuildingBonus, type CityOutput, type PopulationGrowth } from './output'

/**
 * The record of a city's numbers kept each turn (GameState.chronicle), and the log of how an economy
 * run changed them (CityEconomy.log, the latest run's only): each line the formula of balance.ts with the numbers it
 * used, for checking the rules and coefficients
 */

/** Up to two decimals (or `digits`), e.g. 85.33, 12,000 */
const num = (value: number, digits = 2) => value.toLocaleString('ja-JP', { maximumFractionDigits: digits })
const pct = (fraction: number) => `${num(fraction * 100)}%`

/** `tech`: the bonuses of the technologies the city's faction has researched */
export function cityRecord(characters: CharacterLookup, city: CityState, cityId: CityId, turn: number, tech?: BuildingBonus): CityRecord {
  const { market, production, baseMarket, baseProduction } = outputOf(characters, city, cityId, tech)
  return { turn, population: city.population, market, production, baseMarket, baseProduction }
}

/** The base 商業・生産 the officers raised: spent × X/100 × GROWTH_COEF_*, its fraction rounded up by that chance (affairsGain) */
function baseLine(
  role: 'commerce' | 'production', before: CityState, after: CityState, output: CityOutput, result: AffairsResult | undefined,
): CityLogLine {
  const [stat, key, coef] = role === 'commerce'
    ? ['baseMarket', 'market', GROWTH_COEF_COMMERCE] as const
    : ['baseProduction', 'production', GROWTH_COEF_PRODUCTION] as const
  const power = output.officers[role]
  const formula = result
    ? `担当官: 金 ${num(result.spent)} × 能力 ${num(power)} / 100 × ${coef} = ${num(affairsGrowth(role, power, result.spent))} → ${result.gain}（端数は確率で切り上げ）`
    : power > 0 ? '担当官: 予算なし' : '担当官なし'
  return { stat, before: before[key], after: after[key], formula }
}

/** The population growth: floor((経済 + 施設) × 領主 × (1 + 施設の人口の伸び)) (populationGrowth) */
function populationLine(characters: CharacterLookup, before: CityState, after: CityState, growth: PopulationGrowth): CityLogLine {
  const lord = after.assignments.governor ? abilitiesOf(characters, after.assignments.governor) : undefined
  const economy = `経済 (商業 ${num(after.market)} × ${POP_GROWTH_COEF_MARKET} + 生産 ${num(after.production)} × ${POP_GROWTH_COEF_PRODUCTION} = ${num(growth.economy)})`
  const facilities = `施設 (${after.buildings.length} × ${POP_GROWTH_FACILITY_BASE} = ${num(growth.facilities)})`
  const governor = lord
    ? `領主 (1 + (政治 ${lord.politics} + 魅力 ${lord.charm}) / ${POP_GROWTH_GOVERNOR_DIVISOR} = ${num(growth.governor, 4)})`
    : '領主不在 1'
  return {
    stat: 'population',
    before: before.population,
    after: after.population,
    formula: `floor((${economy} + ${facilities}) × ${governor} × (1 + 施設 ${pct(growth.buildingPct)})) = ${num(growth.total)}`,
  }
}

/** The effective 商業・生産 of the new turn: round(base × (1 + governor's + buildings' + technologies' bonus)) (outputOf) */
function effectiveLine(stat: 'market' | 'production', before: CityOutput, after: CityOutput): CityLogLine {
  const [base, buildings, tech] = stat === 'market'
    ? [after.baseMarket, after.buildings.marketPct, after.tech.marketPct]
    : [after.baseProduction, after.buildings.productionPct, after.tech.productionPct]
  return {
    stat,
    before: before[stat],
    after: after[stat],
    formula: `round(基礎 ${num(base)} × (1 + 領主 ${pct(after.governor[stat])} + 施設 ${pct(buildings)} + 技術 ${pct(tech)})) = ${num(after[stat])}`,
  }
}

/**
 * How a city's economy run changed its base 商業・生産 (the officers), its population and its effective 商業・生産.
 * `output` is the city's before the run, `growth` the population growth the run applied, `tech` the bonuses of its
 * faction's technologies after the run
 */
export function explainCity(
  characters: CharacterLookup, cityId: CityId, before: CityState, after: CityState, output: CityOutput,
  affairs: Partial<Record<'commerce' | 'production', AffairsResult>>, growth: PopulationGrowth, tech?: BuildingBonus,
): CityLogLine[] {
  const next = outputOf(characters, after, cityId, tech)
  return [
    baseLine('commerce', before, after, output, affairs.commerce),
    baseLine('production', before, after, output, affairs.production),
    populationLine(characters, before, after, growth),
    effectiveLine('market', output, next),
    effectiveLine('production', output, next),
  ]
}

/** e.g. +4, -12, ±0 */
const signed = (value: number) => (value === 0 ? '±0' : `${value > 0 ? '+' : ''}${num(value)}`)

/** Where the 生産 went instead of the store */
const WORK_INTO: Readonly<Record<ConstructionWork['kind'], string>> = { building: '建設へ', relicRepair: '修復へ', relicProduction: '製造へ' }

/**
 * What an economy run changed of a city's numbers the domestic affairs move, and what changed each, for the player
 * (the domestic screen: 前ターンの変化). The arguments are those of explainCity
 */
export function explainChanges(
  characters: CharacterLookup, cityId: CityId, before: CityState, after: CityState, output: CityOutput, affairs: CityEconomy['affairs'],
  growth: PopulationGrowth, tech?: BuildingBonus,
): CityChange[] {
  const next = outputOf(characters, after, cityId, tech)
  const officers = (role: 'commerce' | 'production' | 'recruitment', gain: (value: number) => string): CityChangePart[] => {
    const result = affairs[role]
    if (result) return [{ label: `担当官（金 ${num(result.spent)}）`, value: gain(result.gain) }]
    return output.officers[role] > 0 ? [{ label: '担当官', value: '予算なし' }] : []
  }
  // The base the officers raised, then what the lord's, the buildings' and the technologies' bonuses make of the rest
  const effective = (stat: 'market' | 'production', role: 'commerce' | 'production'): CityChange => {
    const rest = next[stat] - output[stat] - (affairs[role]?.gain ?? 0)
    return {
      stat,
      before: output[stat],
      after: next[stat],
      parts: [
        ...officers(role, (gain) => `基礎 ${signed(gain)}`),
        ...(rest !== 0 ? [{ label: '領主・施設・技術の効果', value: signed(rest) }] : []),
      ],
    }
  }

  const lord = after.assignments.governor ? CHARACTER_MAP[after.assignments.governor] : undefined
  const whole = (value: number) => num(Math.round(value))
  const population: CityChange = {
    stat: 'population',
    before: before.population,
    after: after.population,
    parts: [
      {
        label: `経済（商業 ${num(after.market)}×${POP_GROWTH_COEF_MARKET} + 生産 ${num(after.production)}×${POP_GROWTH_COEF_PRODUCTION}）`,
        value: `+${whole(growth.economy)}`,
      },
      { label: `施設（${after.buildings.length}件×${POP_GROWTH_FACILITY_BASE}）`, value: `+${whole(growth.facilities)}` },
      { label: lord ? `領主（${lord.name}）` : '領主（不在）', value: `×${growth.governor.toFixed(2)}` },
      ...(growth.buildingPct ? [{ label: '人口の伸び（施設の効果）', value: `×${(1 + growth.buildingPct).toFixed(2)}` }] : []),
    ],
  }

  // The soldiers train, then the recruits join them at the recruits' morale (growCity)
  const recruits = affairs.recruitment?.gain ?? 0
  const trained = Math.min(MAX_MORALE, before.troopMorale + output.training)
  const morale: CityChange = {
    stat: 'troopMorale',
    before: before.troopMorale,
    after: after.troopMorale,
    parts: [
      before.troops > 0 ? { label: '訓練', value: signed(trained - before.troopMorale) } : { label: '訓練', value: '兵がいない' },
      ...(recruits > 0
        ? [{ label: `新兵 ${num(recruits)} の合流（練度 ${output.recruitMorale}）`, value: signed(after.troopMorale - trained) }]
        : []),
    ],
  }

  // 生産 goes into the work (up to what completes it, the rest into the store), or into the store
  const work = before.construction && !before.construction.paused ? before.construction : null
  const invested = work ? Math.min(output.production, Math.max(0, work.requiredSupplies - work.investedSupplies)) : 0
  const supplies: CityChange = {
    stat: 'storedSupplies',
    before: before.storedSupplies,
    after: after.storedSupplies,
    parts: [
      { label: '生産', value: `+${num(output.production)}` },
      ...(work ? [{ label: WORK_INTO[work.work.kind], value: signed(-invested) }] : []),
    ],
  }

  return [
    population,
    effective('market', 'commerce'),
    effective('production', 'production'),
    { stat: 'troops', before: before.troops, after: after.troops, parts: officers('recruitment', (gain) => `+${num(gain)}`) },
    morale,
    supplies,
  ]
}
