import { describe, expect, it, vi } from 'vitest'
import { BUILDING_MAP } from '../../data/buildings'
import { CHARACTER_MAP } from '../../data/character'
import { CITY_MAP } from '../../data/city'
import {
  addOrder, affairsBudgetProblem, affairsGain, affairsGrowth, assign, assignmentOf, assignmentProblem, BALANCE, buildingBonus, buildingLocked, cancelConstruction,
  cityEvents, cityOutput, cityRecords, commandRank, constructionProblem, constructionTurns, endFactionTurn, GameRuleError,
  governorBonus, governorOf, lordChangeProblem, maxAffairsBudget, maxRecruit, MAX_MORALE, mixMorale, officerAbility, officerPower, officerTraining, recruit,
  recruitCost, recruitLeft, recruitProblem, runEconomy, setAffairsBudget, slotsOf, setOfficers, startConstruction, startNextBattle,
  tierOf, turnsToNextTier, unassign,
  type CityState, type GameState,
} from '..'
import { playing } from '../testing'

/** No growth nor conditions: the characters' abilities are the data's */
const DATA = { characters: {}, summons: {} }

// The tests' own buildings, so that they do not follow the game's data
vi.mock('../../data/buildingData.json', () => ({
  default: [
    { id: 'market', name: '市場', description: '', supplies: 300, gold: 100, effects: [{ kind: 'marketPct', value: 15 }] },
    { id: 'workshop', name: '工房', description: '', supplies: 400, gold: 120, effects: [{ kind: 'productionPct', value: 15 }] },
    { id: 'granary', name: '倉庫', description: '', supplies: 300, gold: 80, effects: [{ kind: 'growthPct', value: 20 }] },
    { id: 'barracks', name: '兵舎', description: '', supplies: 400, gold: 150, effects: [{ kind: 'recruitPct', value: 50 }] },
    { id: 'temple', name: '神殿', description: '', supplies: 500, gold: 180, effects: [{ kind: 'growthPct', value: 30 }] },
    { id: 'grand_market', name: '大市場', description: '', supplies: 600, gold: 200, upgradeFrom: 'market', effects: [{ kind: 'marketPct', value: 30 }] },
    { id: 'harbor', name: '港', description: '', supplies: 600, gold: 200, requiredTags: ['港', '港湾'], effects: [{ kind: 'marketPct', value: 20 }] },
    { id: 'reliquary', name: '聖遺物堂', description: '', supplies: 500, gold: 200, requiredRelic: '聖杯', effects: [] },
  ],
}))

const FLUEN = 'P012' // カルタ書院, 港湾
const SILVA = 'P026' // カルタ書院, joined to フルーエン by a road
const AMBARIA = 'P004' // レオニス帝国

const scale = (value: number) => Math.max(0, (value - BALANCE.ABILITY_BASE) / (100 - BALANCE.ABILITY_BASE))

function withCity(state: GameState, cityId: string, change: Partial<CityState>): GameState {
  return { ...state, cities: { ...state.cities, [cityId]: { ...state.cities[cityId], ...change } } }
}

/** Runs the march phase with no orders, which runs the economy and starts the next turn */
function nextTurn(state: GameState): GameState {
  while (state.phase === 'strategy') state = endFactionTurn(state)
  return startNextBattle(state)
}

describe('city output', () => {
  it('derives the tier and the slots from the population', () => {
    const [tier2, tier3] = BALANCE.TIER_POPULATION
    expect(tierOf(tier2 - 1)).toBe(1)
    expect(tierOf(tier2)).toBe(2)
    expect(tierOf(tier3 - 1)).toBe(2)
    expect(tierOf(tier3)).toBe(3)
    expect([1, 2, 3].map((t) => slotsOf(t as 1 | 2 | 3))).toEqual([BALANCE.TIER_SLOTS[1], BALANCE.TIER_SLOTS[2], BALANCE.TIER_SLOTS[3]])
  })

  it('counts the turns until the next tier at a growth, none at the top tier or without growth', () => {
    const [tier2, tier3] = BALANCE.TIER_POPULATION
    expect(turnsToNextTier(tier2 - 1000, 300)).toBe(4)
    expect(turnsToNextTier(tier2, 300)).toBe(Math.ceil((tier3 - tier2) / 300))
    expect(turnsToNextTier(tier3, 300)).toBeNull()
    expect(turnsToNextTier(tier2 - 1000, 0)).toBeNull()
  })

  it('gives a governor bonuses from their abilities, none at ABILITY_BASE or below', () => {
    const marcus = CHARACTER_MAP['029'] // 政治 96・知力 90・魅力 89
    expect(governorBonus(DATA, '029')).toEqual({
      market: scale(marcus.politics) * BALANCE.GOVERNOR_MAX_BONUS,
      production: scale((marcus.politics + marcus.intelligence) / 2) * BALANCE.GOVERNOR_MAX_BONUS,
    })
    expect(governorBonus(DATA, undefined)).toEqual({ market: 0, production: 0 })
    // ミレイ (013) has 政治 19: no 商業 bonus, nothing below zero
    expect(governorBonus(DATA, '013').market).toBe(0)
  })

  it('sums the officers\' abilities, weighed as each role weighs them, into the role\'s power', () => {
    const c = (id: string) => CHARACTER_MAP[id]
    expect(officerAbility(DATA, '029', 'commerce')).toBeCloseTo((c('029').politics * 2 + c('029').intelligence) / 3)
    expect(officerAbility(DATA, '029', 'production')).toBeCloseTo((c('029').politics * 2 + c('029').intelligence) / 3)
    expect(officerAbility(DATA, '027', 'training')).toBeCloseTo((c('027').strength * 2 + c('027').leadership) / 3)
    expect(officerAbility(DATA, '016', 'recruitment')).toBeCloseTo((c('016').charm * 3 + c('016').strength) / 4)
    expect(officerAbility(DATA, '029', 'research')).toBe(c('029').intelligence)
    expect(officerPower(DATA, { training: ['016', '027'] }).training).toBeCloseTo(officerAbility(DATA, '016', 'training') + officerAbility(DATA, '027', 'training'))
    expect(officerPower(DATA, {})).toEqual({ commerce: 0, production: 0, training: 0, recruitment: 0, research: 0 })
  })

  it('raises the base by the gold spent and the power, its fraction rounded up by that chance, and trains by the power', () => {
    const growth = 100 * 1.5 * BALANCE.GROWTH_COEF_COMMERCE
    expect(affairsGrowth('commerce', 150, 100)).toBeCloseTo(growth)
    expect(affairsGrowth('production', 150, 100)).toBeCloseTo(100 * 1.5 * BALANCE.GROWTH_COEF_PRODUCTION)
    // The fraction is rounded up when the roll is below it
    const fraction = growth - Math.floor(growth)
    expect(affairsGain('commerce', 150, 100, 0, () => fraction - 0.01)).toBe(Math.ceil(growth))
    expect(affairsGain('commerce', 150, 100, 0, () => fraction + 0.01)).toBe(Math.floor(growth))
    // A little gold raises it now and then: as much on average as its share of more gold
    const rolls = Array.from({ length: 1000 }, (_, i) => affairsGain('commerce', 66, 40, 0, () => i / 1000))
    expect(Math.abs(rolls.reduce((sum, gain) => sum + gain, 0) - affairsGrowth('commerce', 66, 40) * 1000)).toBeLessThanOrEqual(1)
    expect(affairsGain('commerce', 150, 0, 0, () => 0)).toBe(0)
    expect(affairsGain('recruitment', 150, 100)).toBe(150)
    expect(affairsGain('recruitment', 150, 100, 0.5)).toBe(225)
    expect(officerTraining(150)).toBeCloseTo(150 * BALANCE.GROWTH_COEF_TRAINING)
    expect(officerTraining(1)).toBe(1)
    expect(officerTraining(0)).toBe(0)
  })

  it('forecasts what the funded officers do next turn from what is left of their budget', () => {
    let state = assign(playing('carta'), FLUEN, '016', 'commerce')
    const power = officerAbility(DATA, '016', 'commerce')
    // No budget: they spend nothing
    expect(cityOutput(state, FLUEN).affairs.commerce).toEqual({ spend: [0, 0], gain: [0, 0] })
    state = setAffairsBudget(state, FLUEN, 'commerce', 400)
    const { AFFAIRS_BUDGET_MIN: min, AFFAIRS_BUDGET_MAX: max } = BALANCE
    expect(cityOutput(state, FLUEN).affairs.commerce).toEqual({
      // The least rounded down, the most up
      spend: [min, max], gain: [Math.floor(affairsGrowth('commerce', power, min)), Math.ceil(affairsGrowth('commerce', power, max))],
    })
    state = setAffairsBudget(state, FLUEN, 'commerce', min + 10)
    expect(cityOutput(state, FLUEN).affairs.commerce?.spend).toEqual([min, min + 10])
    // Roles without officers are left out
    expect(cityOutput(state, FLUEN).affairs.production).toBeUndefined()
  })

  it('applies the governor and the buildings to 商業 and 生産, not the officers', () => {
    let state = playing('carta')
    const city = CITY_MAP[FLUEN]
    const governor = governorBonus(DATA, '029')
    const market = BUILDING_MAP.market.effects.find((e) => e.kind === 'marketPct')!
    expect(cityOutput(state, FLUEN)).toMatchObject({
      baseMarket: city.market,
      market: Math.round(city.market * (1 + governor.market)),
      production: Math.round(city.production * (1 + governor.production)),
      income: Math.floor(Math.round(city.market * (1 + governor.market)) * BALANCE.GOLD_PER_MARKET),
    })
    state = withCity(state, FLUEN, { buildings: ['market'] })
    expect(buildingBonus(['market']).marketPct).toBeCloseTo((market as { value: number }).value / 100)
    expect(cityOutput(state, FLUEN).market).toBe(Math.round(city.market * (1 + governor.market + buildingBonus(['market']).marketPct)))
    expect(cityOutput(assign(state, FLUEN, '016', 'commerce'), FLUEN).market).toBe(cityOutput(state, FLUEN).market)
  })
})

describe('economy run', () => {
  it('runs between the march phase and the next turn, reporting each city before and after', () => {
    const start = playing('carta')
    const state = nextTurn(start)
    expect(state.turn).toBe(2)
    expect(state.lastEconomy?.turn).toBe(2)
    const fluen = state.lastEconomy!.cities[FLUEN]
    expect(fluen.before.population).toBe(start.cities[FLUEN].population)
    expect(fluen.after.population).toBe(state.cities[FLUEN].population)
    expect(fluen.after.population).toBeGreaterThan(fluen.before.population)
  })

  it('adds the cities\' gold and pays the knights', () => {
    const state = playing('carta')
    const income = ['P012', 'P026'].reduce((sum, id) => sum + cityOutput(state, id).income, 0)
    const knights = Object.values(state.characters).filter((c) => c.factionId === 'carta').length
    const gold = state.gold.carta
    const next = runEconomy(state, 2)
    expect(next.lastEconomy!.factions.carta).toEqual({
      income, salary: knights * BALANCE.SALARY, mercenaryFees: 0, before: gold, after: gold + income - knights * BALANCE.SALARY,
    })
    expect(next.gold.carta).toBe(gold + income - knights * BALANCE.SALARY)
  })

  it('pays salaries down to 0, not below', () => {
    let state = playing('carta')
    state = { ...state, gold: { ...state.gold, carta: 0 }, cityOwners: { ...state.cityOwners, [FLUEN]: 'leonis', [SILVA]: 'leonis' } }
    expect(runEconomy(state, 2).gold.carta).toBe(0)
  })

  it('stores the city\'s 生産 when nothing is being built', () => {
    const state = playing('carta')
    const next = runEconomy(state, 2)
    expect(next.cities[FLUEN].storedSupplies).toBe(state.cities[FLUEN].storedSupplies + cityOutput(state, FLUEN).production)
  })

  it('puts the 生産 into the construction, completes it and stores the surplus', () => {
    let state = startConstruction(playing('carta'), FLUEN, 'workshop')
    const { production } = cityOutput(state, FLUEN)
    const stored = state.cities[FLUEN].storedSupplies
    state = runEconomy(state, 2)
    expect(state.cities[FLUEN].construction).toMatchObject({ work: { kind: 'building', buildingId: 'workshop' }, investedSupplies: production })
    expect(state.cities[FLUEN].storedSupplies).toBe(stored)

    const required = BUILDING_MAP.workshop.supplies
    state = withCity(state, FLUEN, { construction: { work: { kind: 'building', buildingId: 'workshop' }, requiredSupplies: required, investedSupplies: required - 10 } })
    state = runEconomy(state, 3)
    expect(state.cities[FLUEN].construction).toBeNull()
    expect(state.cities[FLUEN].buildings).toContain('workshop')
    expect(state.cities[FLUEN].storedSupplies).toBe(stored + production - 10)
    expect(state.lastEconomy!.cities[FLUEN].events).toContainEqual({ kind: 'buildingCompleted', buildingId: 'workshop' })
    expect(cityEvents(state, FLUEN)).toContainEqual({ turn: 3, kind: 'buildingCompleted', buildingId: 'workshop' })
    // The workshop counts from the next run
    expect(cityOutput(state, FLUEN).production).toBeGreaterThan(production)
  })

  it('trains the soldiers by themselves and by the 訓練 officers, up to MAX_MORALE', () => {
    let state = playing('carta')
    const morale = state.cities[FLUEN].troopMorale
    expect(runEconomy(state, 2).cities[FLUEN].troopMorale).toBe(morale + BALANCE.NATURAL_TRAINING)
    state = assign(state, FLUEN, '027', 'training')
    const training = Math.round(BALANCE.NATURAL_TRAINING + officerTraining(officerAbility(DATA, '027', 'training')))
    expect(cityOutput(state, FLUEN).training).toBe(training)
    expect(runEconomy(state, 2).cities[FLUEN].troopMorale).toBe(morale + training)
    expect(runEconomy(withCity(state, FLUEN, { troopMorale: MAX_MORALE }), 2).cities[FLUEN].troopMorale).toBe(MAX_MORALE)
    // No soldiers, nothing to train
    expect(runEconomy(withCity(state, FLUEN, { troops: 0 }), 2).cities[FLUEN].troopMorale).toBe(morale)
  })

  it('raises the base 商業 and 生産 by the officers spending gold of their budget, rolled for each role', () => {
    let state = playing('carta')
    state = assign(assign(state, FLUEN, '016', 'commerce'), FLUEN, '027', 'production')
    state = setAffairsBudget(setAffairsBudget(state, FLUEN, 'commerce', 200), FLUEN, 'production', 200)
    const gold = state.gold.carta
    const { AFFAIRS_BUDGET_MIN: min, AFFAIRS_BUDGET_MAX: max } = BALANCE
    // Each role rolls the gold, then the rounding: 商業 spends the least, rounded down, 生産 the most, rounded up
    const rolls = [0, 0.9999, 0.9999, 0]
    const next = runEconomy(state, 2, () => rolls.shift()!)
    const commerce = Math.floor(affairsGrowth('commerce', officerAbility(DATA, '016', 'commerce'), min))
    const production = Math.ceil(affairsGrowth('production', officerAbility(DATA, '027', 'production'), max))
    expect(next.cities[FLUEN]).toMatchObject({
      market: state.cities[FLUEN].market + commerce,
      production: state.cities[FLUEN].production + production,
      affairsBudget: { commerce: 200 - min, production: 200 - max },
    })
    expect(next.lastEconomy!.cities[FLUEN].affairs).toMatchObject({ commerce: { spent: min, gain: commerce }, production: { spent: max, gain: production } })
    // The budget was taken from the treasury when set aside
    expect(next.gold.carta - gold).toBe(next.lastEconomy!.factions.carta.income - next.lastEconomy!.factions.carta.salary)
    // The raised base counts from the next run
    expect(next.lastEconomy!.cities[FLUEN].after.market).toBe(cityOutput(next, FLUEN).market)
  })

  it('records each city\'s 人口・商業・生産 every turn, with the formulas the run used', () => {
    let state = assign(playing('carta'), FLUEN, '016', 'commerce')
    state = setAffairsBudget(state, FLUEN, 'commerce', 200)
    expect(cityRecords(state, FLUEN)).toEqual([expect.objectContaining({
      turn: 1, population: state.cities[FLUEN].population, market: cityOutput(state, FLUEN).market,
    })])
    const next = runEconomy(state, 2, () => 0)
    const [, record] = cityRecords(next, FLUEN)
    expect(record).toEqual({
      turn: 2, population: next.cities[FLUEN].population, market: cityOutput(next, FLUEN).market,
      production: cityOutput(next, FLUEN).production, baseMarket: next.cities[FLUEN].market, baseProduction: next.cities[FLUEN].production,
    })
    // The formulas are the latest run's only (lastEconomy)
    const line = (stat: string) => next.lastEconomy!.cities[FLUEN].log.find((l) => l.stat === stat)!
    const { spent, gain } = next.lastEconomy!.cities[FLUEN].affairs.commerce!
    expect(line('baseMarket')).toMatchObject({ before: state.cities[FLUEN].market, after: state.cities[FLUEN].market + gain })
    expect(line('baseMarket').formula).toContain(`金 ${spent}`)
    expect(line('baseMarket').formula).toContain(`→ ${gain}（端数は確率で切り上げ）`)
    expect(line('baseProduction').formula).toBe('担当官なし')
    const population = line('population')
    expect(population).toMatchObject({ before: state.cities[FLUEN].population, after: next.cities[FLUEN].population })
    expect(population.formula).toMatch(new RegExp(`= ${(population.after - population.before).toLocaleString('ja-JP')}$`))
    expect(line('market')).toMatchObject({ before: cityOutput(state, FLUEN).market, after: cityOutput(next, FLUEN).market })
    expect(cityRecords(runEconomy(next, 3), FLUEN).map((r) => r.turn)).toEqual([1, 2, 3])
  })

  it('tells the player what changed each number the domestic affairs move, and why', () => {
    let state = assign(playing('carta'), FLUEN, '016', 'commerce')
    state = setAffairsBudget(state, FLUEN, 'commerce', 200)
    state = withCity(startConstruction(state, FLUEN, 'market'), FLUEN, { troops: 300, troopMorale: 40 })
    const next = runEconomy(state, 2, () => 0)
    const report = next.lastEconomy!.cities[FLUEN]
    const change = (stat: string) => report.changes!.find((c) => c.stat === stat)!
    expect(report.changes!.map((c) => c.stat)).toEqual(['population', 'market', 'production', 'troops', 'troopMorale', 'storedSupplies'])
    // Each from the numbers before the run to those after
    expect(change('population')).toMatchObject({ before: state.cities[FLUEN].population, after: next.cities[FLUEN].population })
    expect(change('market')).toMatchObject({ before: cityOutput(state, FLUEN).market, after: cityOutput(next, FLUEN).market })
    expect(change('troopMorale')).toMatchObject({ before: 40, after: next.cities[FLUEN].troopMorale })
    expect(change('storedSupplies')).toMatchObject({ before: state.cities[FLUEN].storedSupplies, after: next.cities[FLUEN].storedSupplies })
    // The officers' raise of the base, and the bonuses on the rest
    const { spent, gain } = report.affairs.commerce!
    const market = change('market')
    expect(market.parts[0]).toEqual({ label: `担当官（金 ${spent}）`, value: `基礎 +${gain}` })
    const rest = market.after - market.before - gain
    expect(market.parts.slice(1)).toEqual(rest ? [{ label: '領主・施設・技術の効果', value: `${rest > 0 ? '+' : ''}${rest}` }] : [])
    expect(change('production').parts).toEqual([])
    // 生産 went into the market being built, none into the store
    const production = cityOutput(state, FLUEN).production
    expect(change('storedSupplies').parts).toEqual([
      { label: '生産', value: `+${production.toLocaleString('ja-JP')}` }, { label: '建設へ', value: `-${production.toLocaleString('ja-JP')}` },
    ])
    expect(change('troopMorale').parts).toEqual([{ label: '訓練', value: `+${next.cities[FLUEN].troopMorale - 40}` }])
    expect(change('troops')).toMatchObject({ before: 300, after: 300, parts: [] })
    expect(change('population').parts.map((p) => p.label)).toEqual([expect.stringMatching(/^経済/), expect.stringMatching(/^施設/), expect.stringMatching(/^領主/)])
  })

  it('tells the recruits joining and lowering the morale, and the officers with no budget', () => {
    let state = assign(playing('carta'), FLUEN, '016', 'recruitment')
    state = withCity(setAffairsBudget(state, FLUEN, 'recruitment', 500), FLUEN, { troops: 300, troopMorale: 90 })
    const next = runEconomy(state, 2, () => 0)
    const change = (stat: string) => next.lastEconomy!.cities[FLUEN].changes!.find((c) => c.stat === stat)!
    const { spent, gain } = next.lastEconomy!.cities[FLUEN].affairs.recruitment!
    expect(change('troops')).toEqual({ stat: 'troops', before: 300, after: 300 + gain, parts: [{ label: `担当官（金 ${spent}）`, value: `+${gain}` }] })
    const trained = Math.min(MAX_MORALE, 90 + cityOutput(state, FLUEN).training)
    expect(change('troopMorale').parts).toEqual([
      { label: '訓練', value: `+${trained - 90}` },
      { label: `新兵 ${gain} の合流（練度 ${cityOutput(state, FLUEN).recruitMorale}）`, value: `${next.cities[FLUEN].troopMorale - trained}` },
    ])
    // No construction: all the 生産 went into the store
    expect(change('storedSupplies').parts).toEqual([{ label: '生産', value: `+${cityOutput(state, FLUEN).production.toLocaleString('ja-JP')}` }])
    // The budget used up: the officers did nothing
    expect(runEconomy(setAffairsBudget(next, FLUEN, 'recruitment', 0), 3).lastEconomy!.cities[FLUEN].changes!.find((c) => c.stat === 'troops')!.parts)
      .toEqual([{ label: '担当官', value: '予算なし' }])
  })

  it('spends what is left of a budget at most, and nothing without officers or budget', () => {
    let state = assign(playing('carta'), FLUEN, '016', 'commerce')
    state = setAffairsBudget(state, FLUEN, 'commerce', 30)
    const next = runEconomy(state, 2, () => 0.9999)
    expect(next.cities[FLUEN].affairsBudget.commerce).toBe(0)
    expect(next.lastEconomy!.cities[FLUEN].affairs.commerce?.spent).toBe(30)
    // Used up: nothing more
    const after = runEconomy(next, 3)
    expect(after.cities[FLUEN].market).toBe(next.cities[FLUEN].market)
    expect(after.lastEconomy!.cities[FLUEN].affairs.commerce).toBeUndefined()
    // A budget with no officer stays
    const idle = setAffairsBudget(playing('carta'), FLUEN, 'production', 200)
    expect(runEconomy(idle, 2).cities[FLUEN]).toMatchObject({ production: idle.cities[FLUEN].production, affairsBudget: { production: 200 } })
  })

  it('recruits soldiers by the 募兵 officers spending their budget, joining at the recruits\' morale', () => {
    let state = assign(playing('carta'), FLUEN, '016', 'recruitment')
    state = setAffairsBudget(state, FLUEN, 'recruitment', 500)
    const city = state.cities[FLUEN]
    const output = cityOutput(state, FLUEN)
    const soldiers = affairsGain('recruitment', officerAbility(DATA, '016', 'recruitment'), BALANCE.AFFAIRS_BUDGET_MIN)
    expect(soldiers).toBeGreaterThan(0)
    expect(output.affairs.recruitment?.gain[0]).toBe(soldiers)
    const next = runEconomy(state, 2, () => 0).cities[FLUEN]
    expect(next.troops).toBe(city.troops + soldiers)
    expect(next.troopMorale).toBe(mixMorale(city.troops, city.troopMorale + output.training, soldiers, output.recruitMorale))
    expect(next.affairsBudget.recruitment).toBe(500 - BALANCE.AFFAIRS_BUDGET_MIN)
  })

  it('grows the population by the base 商業・生産, the buildings standing and the lord\'s 政治・魅力', () => {
    const state = withCity(playing('carta'), FLUEN, { buildings: ['market', 'granary'], construction: null })
    const city = state.cities[FLUEN]
    const lord = CHARACTER_MAP[city.assignments.governor!]
    const pull = city.market * BALANCE.POP_GROWTH_COEF_MARKET + city.production * BALANCE.POP_GROWTH_COEF_PRODUCTION
      + 2 * BALANCE.POP_GROWTH_FACILITY_BASE
    const boost = 1 + (lord.politics + lord.charm) / BALANCE.POP_GROWTH_GOVERNOR_DIVISOR
    // 倉庫 adds 人口の伸び +20%
    expect(cityOutput(state, FLUEN).growth).toBe(Math.floor(pull * boost * 1.2))
    expect(cityOutput(withCity(state, FLUEN, { assignments: { officers: {} } }), FLUEN).growth).toBe(Math.floor(pull * 1.2))
    // The population does not slow the growth
    expect(cityOutput(withCity(state, FLUEN, { population: 40000 }), FLUEN).growth).toBe(cityOutput(state, FLUEN).growth)
  })

  it('grows the population after the officers raised 商業・生産', () => {
    let state = withCity(playing('carta'), FLUEN, { construction: null })
    state = setAffairsBudget(setOfficers(state, FLUEN, 'commerce', ['015']), FLUEN, 'commerce', 300)
    const city = state.cities[FLUEN]
    // The least gold, its fraction rounded up
    const gain = Math.ceil(affairsGrowth('commerce', officerAbility(DATA, '015', 'commerce'), BALANCE.AFFAIRS_BUDGET_MIN))
    const next = runEconomy(state, 2, () => 0).cities[FLUEN]
    expect(next.market).toBe(city.market + gain)
    const lord = CHARACTER_MAP[city.assignments.governor!]
    const pull = next.market * BALANCE.POP_GROWTH_COEF_MARKET + city.production * BALANCE.POP_GROWTH_COEF_PRODUCTION
      + city.buildings.length * BALANCE.POP_GROWTH_FACILITY_BASE
    expect(next.population).toBe(city.population + Math.floor(pull * (1 + (lord.politics + lord.charm) / BALANCE.POP_GROWTH_GOVERNOR_DIVISOR)))
    expect(next.population).toBeGreaterThan(city.population + cityOutput(state, FLUEN).growth)
  })

  it('raises the tier and the building slots as the population reaches them', () => {
    const state = playing('carta')
    const [, tier3] = BALANCE.TIER_POPULATION
    const next = runEconomy(withCity(state, FLUEN, { population: tier3 - 1 }), 2)
    expect(next.cities[FLUEN].population).toBe(tier3 - 1 + cityOutput(withCity(state, FLUEN, { population: tier3 - 1 }), FLUEN).growth)
    expect(next.lastEconomy!.cities[FLUEN].events).toContainEqual({ kind: 'tierUp', tier: 3 })
    expect(cityEvents(next, FLUEN)).toContainEqual(expect.objectContaining({ kind: 'tierUp', tier: 3 }))
    expect(next.lastEconomy!.cities[FLUEN].after.tier).toBe(3)
    expect(cityOutput(next, FLUEN).slots).toBe(BALANCE.TIER_SLOTS[3])
  })

  it('keeps FIXED_SLOTS in a 聖地・要塞 whatever its population, and does not raise its tier', () => {
    const state = playing('carta')
    const fortress = 'P024' // ガルドハイム, 要塞
    const [tier2, tier3] = BALANCE.TIER_POPULATION
    expect(cityOutput(withCity(state, fortress, { population: tier2 - 1 }), fortress).slots).toBe(BALANCE.FIXED_SLOTS)
    expect(cityOutput(withCity(state, fortress, { population: tier3 }), fortress).slots).toBe(BALANCE.FIXED_SLOTS)
    const next = runEconomy(withCity(state, fortress, { population: tier3 - 1 }), 2)
    expect(next.cities[fortress].population).toBeGreaterThanOrEqual(tier3)
    expect(next.lastEconomy!.cities[fortress].events).not.toContainEqual(expect.objectContaining({ kind: 'tierUp' }))
    expect(cityOutput(state, FLUEN).fixedScale).toBe(false)
  })

  it('lets every city grow, the CPU factions\' too', () => {
    const state = playing('carta')
    const next = runEconomy(state, 2)
    expect(next.cities[AMBARIA].population).toBeGreaterThan(state.cities[AMBARIA].population)
    expect(next.gold.leonis).not.toBe(state.gold.leonis)
  })
})

describe('assignments', () => {
  it('starts each city with its lord as the governor', () => {
    const state = playing('carta')
    expect(state.cities[FLUEN].assignments).toEqual({ governor: '029', officers: {} })
    expect(assignmentOf(state, '029')).toBe('governor')
    expect(assignmentOf(state, '015')).toBeNull()
  })

  it('assigns knights of the city, one assignment each', () => {
    let state = assign(playing('carta'), FLUEN, '016', 'training')
    state = assign(state, FLUEN, '027', 'training')
    expect(state.cities[FLUEN].assignments.officers.training).toEqual(['016', '027'])
    // A new governor replaces the one before, and leaves their officer role
    state = assign(playing('carta'), SILVA, '061', 'training')
    state = assign(state, SILVA, '061', 'governor')
    expect(state.cities[SILVA].assignments).toEqual({ governor: '061', officers: { training: [] } })
    expect(assignmentOf(state, '067')).toBeNull()
    expect(commandRank(state, '061')).toBe(0) // a lord need not lead the invasions they join
    state = unassign(state, SILVA, '061')
    expect(governorOf(state, SILVA)).toBeUndefined()
    expect(unassign(state, SILVA, '061')).toBe(state)
  })

  it('keeps 君主 the lord of their city', () => {
    const state = playing('carta')
    const reason = '君主のいる都市の領主は交代できません'
    expect(lordChangeProblem(state, FLUEN)).toBe(reason)
    expect(lordChangeProblem(state, SILVA)).toBeNull()
    expect(assignmentProblem(state, FLUEN, '015', 'governor')).toBe(reason)
    expect(() => assign(state, FLUEN, '015', 'governor')).toThrow(GameRuleError)
    expect(() => unassign(state, FLUEN, '029')).toThrow(GameRuleError)
  })

  it('refuses assignments breaking the rules', () => {
    const state = playing('carta')
    expect(assignmentProblem(state, SILVA, '061', 'governor')).toBeNull()
    expect(assignmentProblem(state, FLUEN, '029', 'governor')).toBe('すでに領主です')
    expect(assignmentProblem(state, FLUEN, '013', 'commerce')).not.toBeNull() // アンバリア's knight
    expect(assignmentProblem(state, AMBARIA, '013', 'commerce')).toBe('自勢力の都市ではありません')
    expect(assignmentProblem(endFactionTurn(state), FLUEN, '015', 'commerce')).toBe('自勢力の都市ではありません')
    const ordered = addOrder(state, { factionId: 'carta', from: FLUEN, to: AMBARIA, commander: '015', knights: ['015'] })
    expect(assignmentProblem(ordered, FLUEN, '015', 'commerce')).toBe('侵攻予約中です')
    expect(() => assign(ordered, FLUEN, '015', 'commerce')).toThrow(GameRuleError)
    // The lord serves as no officer, and a role takes two at most
    expect(assignmentProblem(state, FLUEN, '029', 'commerce')).toBe('領主は担当官になれません')
    const full = setOfficers(state, FLUEN, 'commerce', ['015', '016'])
    expect(assignmentProblem(full, FLUEN, '027', 'commerce')).toBe(`商業担当官は${BALANCE.OFFICERS_PER_ROLE}人までです`)
    expect(assignmentProblem(full, FLUEN, '015', 'commerce')).toBe('すでに商業担当官です')
  })

  it('sets the officers of a role at once', () => {
    let state = playing('carta')
    state = setOfficers(state, FLUEN, 'commerce', ['015', '016'])
    expect(state.cities[FLUEN].assignments.officers.commerce).toEqual(['015', '016'])
    // Those left out lose the role; one taken from another role leaves it
    state = setOfficers(state, FLUEN, 'production', ['016'])
    state = setOfficers(state, FLUEN, 'commerce', ['015'])
    expect(state.cities[FLUEN].assignments.officers).toEqual({ commerce: ['015'], production: ['016'] })
    expect(() => setOfficers(state, FLUEN, 'training', ['015', '016', '027'])).toThrow(GameRuleError)
    expect(() => setOfficers(state, FLUEN, 'training', ['029'])).toThrow('領主は担当官になれません')
  })
})

describe('budgets', () => {
  it('moves gold between the treasury and a role\'s budget', () => {
    const start = playing('carta')
    let state = setAffairsBudget(start, FLUEN, 'commerce', 300)
    expect(state.cities[FLUEN].affairsBudget.commerce).toBe(300)
    expect(state.gold.carta).toBe(start.gold.carta - 300)
    state = setAffairsBudget(state, FLUEN, 'commerce', 100)
    expect(state.gold.carta).toBe(start.gold.carta - 100)
  })

  it('limits a budget to AFFAIRS_BUDGET_LIMIT and to what the treasury can add', () => {
    const initial = playing('carta')
    const state = { ...initial, gold: { ...initial.gold, carta: 500 } }
    expect(maxAffairsBudget(state, FLUEN, 'commerce')).toBe(500)
    expect(affairsBudgetProblem(state, FLUEN, 'commerce', 510)).toBe('金が足りません')
    const rich = { ...state, gold: { ...state.gold, carta: 100000 } }
    expect(maxAffairsBudget(rich, FLUEN, 'commerce')).toBe(BALANCE.AFFAIRS_BUDGET_LIMIT)
    expect(affairsBudgetProblem(rich, FLUEN, 'commerce', BALANCE.AFFAIRS_BUDGET_LIMIT + 10)).toBe(`予算は${BALANCE.AFFAIRS_BUDGET_LIMIT}までです`)
    expect(affairsBudgetProblem(state, FLUEN, 'commerce', -10)).toBe('金額が正しくありません')
    expect(affairsBudgetProblem(state, AMBARIA, 'commerce', 100)).toBe('自勢力の都市ではありません')
    expect(() => setAffairsBudget(state, FLUEN, 'recruitment', 600)).toThrow(GameRuleError)
  })
})

describe('construction', () => {
  it('pays the gold and starts building', () => {
    const start = playing('carta')
    const state = startConstruction(start, FLUEN, 'market')
    expect(state.gold.carta).toBe(start.gold.carta - BUILDING_MAP.market.gold)
    expect(state.cities[FLUEN].construction).toEqual({ work: { kind: 'building', buildingId: 'market' }, requiredSupplies: BUILDING_MAP.market.supplies, investedSupplies: 0 })
    expect(constructionTurns(state, FLUEN)).toBe(Math.ceil(BUILDING_MAP.market.supplies / cityOutput(state, FLUEN).production))
  })

  it('refuses buildings breaking the rules', () => {
    const state = playing('carta')
    expect(constructionProblem(state, FLUEN, 'nope')).not.toBeNull()
    expect(constructionProblem(startConstruction(state, FLUEN, 'market'), FLUEN, 'workshop')).toBe('ほかの施設を建設中です')
    expect(constructionProblem(withCity(state, FLUEN, { buildings: ['market'] }), FLUEN, 'market')).toBe('すでに建っています')
    expect(constructionProblem(withCity(state, FLUEN, { buildings: ['market', 'workshop', 'granary', 'barracks'] }), FLUEN, 'temple'))
      .toBe('施設の空きがありません')
    expect(constructionProblem(state, FLUEN, 'harbor')).toBeNull() // フルーエン is a port
    expect(constructionProblem(state, SILVA, 'harbor')).toBe('港・港湾の都市で建てられます')
    expect(constructionProblem(state, FLUEN, 'reliquary')).toBe('遺物「聖杯」が必要です')
    expect(constructionProblem({ ...state, gold: { ...state.gold, carta: 0 } }, FLUEN, 'market')).toBe('金が足りません')
    expect(constructionProblem(state, AMBARIA, 'market')).toBe('自勢力の都市ではありません')
  })

  it('builds an upgrade over the building it replaces', () => {
    let state = playing('carta')
    expect(constructionProblem(state, FLUEN, 'grand_market')).toBe('市場がある都市で建てられます')
    // No free slot is needed: it takes the market's
    state = withCity(state, FLUEN, { buildings: ['workshop', 'market', 'granary', 'barracks'] })
    expect(constructionProblem(state, FLUEN, 'grand_market')).toBeNull()
    state = startConstruction(state, FLUEN, 'grand_market')
    const required = BUILDING_MAP.grand_market.supplies
    state = withCity(state, FLUEN, { construction: { work: { kind: 'building', buildingId: 'grand_market' }, requiredSupplies: required, investedSupplies: required - 1 } })
    state = runEconomy(state, 2)
    expect(state.cities[FLUEN].buildings).toEqual(['workshop', 'grand_market', 'granary', 'barracks'])
    // The market cannot be built again beside its upgrade
    expect(constructionProblem(withCity(state, FLUEN, { buildings: ['grand_market'] }), FLUEN, 'market')).toBe('大市場が建っています')
  })

  it('locks the buildings the city cannot build at all yet, not those waiting for gold or a slot', () => {
    const state = withCity(playing('carta'), FLUEN, { buildings: ['workshop'] })
    expect(buildingLocked(state, FLUEN, 'market')).toBe(false)
    expect(buildingLocked({ ...state, gold: { ...state.gold, carta: 0 } }, FLUEN, 'market')).toBe(false)
    expect(buildingLocked(state, FLUEN, 'harbor')).toBe(false) // フルーエン is a port
    expect(buildingLocked(state, SILVA, 'harbor')).toBe(true)
    expect(buildingLocked(state, FLUEN, 'reliquary')).toBe(true)
    expect(buildingLocked(state, FLUEN, 'grand_market')).toBe(true)
    expect(buildingLocked(withCity(state, FLUEN, { buildings: ['market'] }), FLUEN, 'grand_market')).toBe(false)
    expect(buildingLocked(withCity(state, FLUEN, { buildings: ['grand_market'] }), FLUEN, 'market')).toBe(true)
  })

  it('cancels the construction without giving anything back', () => {
    const started = startConstruction(playing('carta'), FLUEN, 'market')
    const state = cancelConstruction(started, FLUEN)
    expect(state.cities[FLUEN].construction).toBeNull()
    expect(state.gold.carta).toBe(started.gold.carta)
  })
})

describe('recruiting', () => {
  it('adds soldiers for gold and lowers the morale by the recruits\'', () => {
    const state = playing('carta')
    const { troops, troopMorale } = state.cities[FLUEN]
    const next = recruit(state, FLUEN, 200)
    expect(next.cities[FLUEN].troops).toBe(troops + 200)
    expect(next.cities[FLUEN].troopMorale).toBe(Math.round((troops * troopMorale + 200 * BALANCE.RECRUIT_MORALE) / (troops + 200)))
    expect(next.gold.carta).toBe(state.gold.carta - recruitCost(200))
    expect(recruitLeft(next, FLUEN)).toBe(cityOutput(state, FLUEN).recruitCap - 200)
    // A new turn recruits afresh
    expect(recruitLeft(nextTurn(next), FLUEN)).toBe(cityOutput(nextTurn(next), FLUEN).recruitCap)
  })

  it('limits a turn\'s recruits and the gold', () => {
    const state = playing('carta')
    const cap = cityOutput(state, FLUEN).recruitCap
    const rich = { ...state, gold: { ...state.gold, carta: 100000 } }
    expect(recruitProblem(rich, FLUEN, cap)).toBeNull()
    expect(recruitProblem(rich, FLUEN, cap + 1)).toBe('このターンに募兵できる数を超えています')
    expect(recruitProblem(state, FLUEN, 0)).toBe('兵数を選んでください')
    const poor = { ...state, gold: { ...state.gold, carta: 10 } }
    expect(maxRecruit(poor, FLUEN)).toBe(Math.floor(10 / BALANCE.RECRUIT_GOLD))
    expect(recruitCost(maxRecruit(poor, FLUEN))).toBeLessThanOrEqual(10)
    expect(recruitProblem(poor, FLUEN, maxRecruit(poor, FLUEN) + 10)).toBe('金が足りません')
  })
})
