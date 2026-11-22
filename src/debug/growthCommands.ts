import { CHARACTER_LIST, CHARACTER_MAP, CHARACTER_SPECIALTY_LABELS, growthRateOf, isSpecialCharacterId } from '../data/character'
import { UNIT_TYPE_MAP } from '../data/unitTypes'
import {
  ABILITY_KEYS, ABILITY_LABELS, abilitiesOf, addExperience, afflict, BALANCE, BRANCH_ABILITIES, branchExp, CHARACTER_SKILL_LABELS, characterOf,
  combatExp, CONDITION_LABELS, conditionMonths, expToNextGain, GROWTH_UNIT_TYPES, growthMultiplier, growthUnitLevel, grownAbilities, grows, heal,
  isGrowthUnitType, skillsOf, type AbilityKey, type BattleSide, type CharacterSkill, type ConditionKind, type GameState, type GrowthBranch,
  type GrowthResult, type UnitLevelUp,
} from '../game'
import type { DebugContext } from './commands'
import { DebugError, type DebugArg, type DebugCommand } from './shell'
import { table } from './text'

/**
 * The debug console's commands of 騎士の成長・状態 (M012): a knight's growth, experience added, 負傷・病気, and the
 * 勲功 of the last battle
 */

type Arg = DebugArg<DebugContext>

const knightArg: Arg = {
  name: 'knight', candidates: () => CHARACTER_LIST.flatMap((c) => (isSpecialCharacterId(c.id) ? [] : [{ value: c.id, label: c.name }])),
}
const monthsArg: Arg = { name: 'months', optional: true, int: true }

const SIDE_LABELS: Readonly<Record<BattleSide, string>> = { attacker: '攻撃側', defender: '防衛側' }
const BRANCH_LABELS: Readonly<Record<GrowthBranch, string>> = { martial: '武芸', arcane: '魔術', domestic: '内政' }
const RANK_LABELS = ['', '勲功第一', '勲功第二', '勲功第三'] as const

const unitName = (unitType: string) => UNIT_TYPE_MAP[unitType]?.name ?? unitType
const nameOf = (state: GameState, id: string) => characterOf(state, id)?.name ?? id

/** 「統率 +1・武力 +1・騎兵 LV2・鼓舞を習得」 (none: なし) */
export function growthLine(result: Pick<GrowthResult, 'gains'> & { levelUps: readonly UnitLevelUp[]; newSkills: readonly CharacterSkill[] }): string {
  const parts = [
    ...ABILITY_KEYS.filter((key) => result.gains[key]).map((key) => `${ABILITY_LABELS[key]} +${result.gains[key]}`),
    ...result.levelUps.map(({ unitType, level }) => `${unitName(unitType)} LV${level}`),
    ...result.newSkills.map((skill) => `${CHARACTER_SKILL_LABELS[skill]}を習得`),
  ]
  return parts.join('・') || 'なし'
}

const expLine = (exp: Partial<Record<string, number>>) =>
  Object.entries(exp).filter(([, value]) => value).map(([type, value]) => `${unitName(type)} ${value}`).join('・') || '—'

/** A knight of the state, or a DebugError */
function knightIn(state: GameState, id: string) {
  if (!state.characters[id]) throw new DebugError(`${CHARACTER_MAP[id]?.name ?? id} はゲームにいません`)
  return CHARACTER_MAP[id]
}

function growthReport(state: GameState, id: string): string[] {
  const knight = knightIn(state, id)
  const growth = state.characters[id].growth
  const data = Object.fromEntries(ABILITY_KEYS.map((key) => [key, knight[key]])) as Record<AbilityKey, number>
  const grown = grownAbilities(state, id)!
  const effective = abilitiesOf(state, id)!
  const conditions = (Object.keys(state.characters[id].conditions ?? {}) as ConditionKind[])
  return [
    ...table([
      ['騎士', `${knight.name} (${id})${grows(id) ? '' : '（傭兵: 成長しない）'}`],
      ['成長度', `${growthRateOf(id)}（倍率 ${growthMultiplier(id)}${knight.growthRate === undefined ? '・既定' : ''}）`],
      ['内政の経験値', `${growth?.domestic ?? 0}（月 ${BALANCE.DOMESTIC_EXP_PER_MONTH * growthMultiplier(id)}）`],
      ['能力', skillsOf(state, id).map((s) => CHARACTER_SKILL_LABELS[s]).join('・') || 'なし'],
      ['専門', knight.specialty ? CHARACTER_SPECIALTY_LABELS[knight.specialty] : 'なし'],
      ['状態', conditions.map((kind) => `${CONDITION_LABELS[kind]}（あと${conditionMonths(state, id, kind)}ヶ月）`).join('・') || 'なし'],
    ]),
    '',
    ...table([
      ['兵科', '戦闘の経験値', 'LV', '次の LV まで'],
      ...GROWTH_UNIT_TYPES.map((unitType) => {
        const exp = combatExp(growth, unitType)
        const next = BALANCE.UNIT_LEVEL_EXP.find((threshold) => threshold > exp)
        return [unitName(unitType), `${exp}`, `${growthUnitLevel(state, id, unitType)}`, next === undefined ? '—' : `${next - exp}`]
      }),
    ]),
    '',
    ...table([
      ['系統', '経験値', '次に伸びるまで', '伸びる能力値'],
      ...(['martial', 'arcane', 'domestic'] as const).map((branch) => {
        const exp = branchExp(growth, branch)
        return [BRANCH_LABELS[branch], `${exp}`, `${expToNextGain(exp)}`, BRANCH_ABILITIES[branch].map((key) => ABILITY_LABELS[key]).join('・')]
      }),
    ]),
    '',
    ...table([
      ['能力値', 'データ', '伸び', '伸びた値', '実効'],
      ...ABILITY_KEYS.map((key) => [ABILITY_LABELS[key], `${data[key]}`, `+${growth?.gains[key] ?? 0}`, `${grown[key]}`, `${effective[key]}`]),
    ]),
  ]
}

function meritReport(state: GameState): string[] {
  const report = state.lastBattle
  if (!report) return ['直前の戦闘はありません']
  if (!report.merits) return ['直前の戦闘に勲功の記録はありません（M012 より前の戦闘）']
  const { battle } = report
  const tallyLines = (report.tallies ?? []).map((t) => {
    const unit = battle[t.side].units[t.unitIndex]
    const leader = unit?.knightId ? nameOf(state, unit.knightId) : '（間接）'
    const merit = t.attacks * BALANCE.MERIT_ATTACK + t.attacked * BALANCE.MERIT_ATTACKED + t.kills * BALANCE.MERIT_KILL
    return [SIDE_LABELS[t.side], leader, unit ? unitName(unit.unitType) : '?', `${t.attacks}`, `${t.attacked}`, `${t.kills}`, `${merit}`]
  })
  return [
    `配点: 攻撃 ${BALANCE.MERIT_ATTACK}・被攻撃 ${BALANCE.MERIT_ATTACKED}・殲滅 ${BALANCE.MERIT_KILL}（間接の部隊は ${BALANCE.INDIRECT_MERIT_RATE} を軍団長に）`,
    ...(tallyLines.length > 0
      ? table([['側', '部隊', '兵科', '攻撃', '被攻撃', '殲滅', '勲功'], ...tallyLines])
      : ['部隊の働きの記録がありません（戦わずに決着した）']),
    '',
    ...table([
      ['順', '側', '騎士', '勲功', '順位', '戦闘の経験値', '伸び', '負傷'],
      ...report.merits.map((m, i) => [
        `${i + 1}`, SIDE_LABELS[m.side], nameOf(state, m.characterId), `${m.merit}`, m.rank ? RANK_LABELS[m.rank] : '—',
        grows(m.characterId) ? expLine(m.combatExp) : '（成長しない）', growthLine(m), m.injured ? '負傷' : '',
      ]),
    ]),
  ]
}

/** The subcommands added to `knight` */
export const KNIGHT_GROWTH_COMMANDS: readonly DebugCommand<DebugContext>[] = [
  {
    name: 'growth', summary: '騎士の成長度・経験値（兵科ごと・内政）・系統の経験値と次に伸びるまで・伸び・兵科 LV・状態', args: [knightArg],
    run: ([id], { store }) => growthReport(store.getState(), id),
  },
  {
    name: 'exp', summary: '経験値を足す（兵科か domestic。成長度の倍率は掛けない）。伸びと LV の上昇を出す',
    args: [knightArg, { name: 'kind', candidates: () => [...GROWTH_UNIT_TYPES.map((t) => ({ value: t, label: unitName(t) })), { value: 'domestic', label: '内政' }] },
      { name: 'amount', int: true }],
    run: ([id, kind, amount], { store }) => {
      const state = store.getState()
      const knight = knightIn(state, id)
      if (!grows(id)) throw new DebugError(`${knight.name} は成長しません（傭兵）`)
      if (kind !== 'domestic' && !isGrowthUnitType(kind)) throw new DebugError(`${kind} は経験値のある兵科ではありません`)
      const value = Number(amount)
      if (!(value > 0)) throw new DebugError('足す値は 1 以上です')
      const { state: next, result } = addExperience(state, id, kind === 'domestic' ? { domestic: value } : { combat: { [kind]: value } })
      store.update(() => next)
      return `${knight.name} に ${kind === 'domestic' ? '内政' : unitName(kind)}の経験値 ${value} を足した: ${growthLine(result)}`
    },
  },
  {
    name: 'injure', summary: `負傷させる（統率 -10%・武力と知力 -20%。月数の省略: ${BALANCE.INJURY_MONTHS}）`, args: [knightArg, monthsArg],
    run: ([id, months], { store }) => {
      const knight = knightIn(store.getState(), id)
      store.update((s) => afflict(s, id, 'injured', months ? Number(months) : undefined))
      return `${knight.name} を負傷させた（あと${conditionMonths(store.getState(), id, 'injured')}ヶ月）`
    },
  },
  {
    name: 'sicken', summary: `病気にする（全能力値 -20%。月数の省略: ${BALANCE.SICKNESS_MONTHS}）`, args: [knightArg, monthsArg],
    run: ([id, months], { store }) => {
      const knight = knightIn(store.getState(), id)
      store.update((s) => afflict(s, id, 'sick', months ? Number(months) : undefined))
      return `${knight.name} を病気にした（あと${conditionMonths(store.getState(), id, 'sick')}ヶ月）`
    },
  },
  {
    name: 'heal', summary: '負傷・病気を治す', args: [knightArg],
    run: ([id], { store }) => {
      const knight = knightIn(store.getState(), id)
      store.update((s) => heal(s, id))
      return `${knight.name} を治した`
    },
  },
]

/** `merit` */
export const MERIT_COMMAND: DebugCommand<DebugContext> = {
  name: 'merit', summary: '戦闘の勲功を見る',
  subcommands: [
    {
      name: 'last', summary: '直前の戦闘の部隊ごとの攻撃・被攻撃・殲滅の回数と、騎士ごとの勲功・順位・経験値・伸び',
      run: (_, { store }) => meritReport(store.getState()),
    },
  ],
}

/** The 勲功 and 順位 of a unit of a battle record, for `knight battles` and `battle list` */
export const meritCells = (merit: number | undefined, rank: number): [string, string] =>
  [merit ? `${merit}` : '—', rank > 0 ? RANK_LABELS[rank] : '—']
