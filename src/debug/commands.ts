import { bgmReverb, currentBgm, setBgmReverb } from '../audio/bgm'
import { BUILDING_MAP } from '../data/buildings'
import { CHARACTER_LIST, CHARACTER_MAP, CHARACTER_TYPE_LABELS, isSpecialCharacterId } from '../data/character'
import { CITY_LIST, CITY_MAP } from '../data/city'
import { FACTION_LIST, factionName } from '../data/faction'
import { RELIC_LIST, relicName } from '../data/relics'
import { TECH_LIST, TECH_MAP } from '../data/techs'
import { UNIT_TYPE_MAP } from '../data/unitTypes'
import { SCENES, isDialogueId, type DialogueId } from '../dialogue'
import {
  abilitiesOf, recordMerits, awayReason, createInitialState, battlesOf, characterOf, charactersIn, cityEvents, cityRecords, debugSummon, isSummon, renameProblem, renameSummon, summonStrength, withSummonHp, clearFlag, citiesOf, dateOf, debugAddRelic, debugEquipRelic, debugImprison, debugUnequipRelic, equipmentOf, BALANCE, debugAddResearchPoints, debugCompleteTech, debugFillConstruction, debugFillResearch, debugSetCity, debugSetGold,
  debugSetMercenarySoldiers, debugSetStanding, endFactionTurn, setFlag, factionPower, governorOf, isMercenary, isPlayerFaction, isRecovering, isRuler, addPrisonerOrder, cancelPrisonerOrder, debugExecute, debugSetPrisonerMonths, executionDeserters, executionGrudges, holderOf, persuadeChance, persuadeFactors, persuaderProblem, persuaders, prisonerActionOf, prisonerProblem, prisonerRecords, relationTo, succeed, successorCandidates, mercenaryAt, movementOf, ownerOf, prisonerMonths, prisonerMovementOf, prisonersIn, relicsOf, researchOf, researchOutput, resolveBattle, rulerOf, turnOrder, unitTypesOf, viewFaction,
  type BattleFate, type BattleSide, type BattleWinner, type CityChronicleEvent, type CityConstruction, type CityLogStat, type CityId, type DebugCityField, type FactionId, type GameState, type GameStore, type RelicItem,
} from '../game'
import {
  deleteSave, exportSave, listSaves, loadSave, MANUAL_SLOTS, pack, readSave, SAVE_CAPACITY, saveFileName, savesSize, writeSave, type SaveFiles, type SaveStorage,
} from '../save'
import { playDialogue } from '../scenes/playDialogue'
import type { SceneNavigator } from '../scenes/types'
import { KNIGHT_GROWTH_COMMANDS, MERIT_COMMAND, meritCells } from './growthCommands'
import { DebugError, helpLines, type DebugArg, type DebugCandidate, type DebugCommand } from './shell'
import { table } from './text'

/** What the commands work on. The navigator is a getter: it changes with the scene */
export interface DebugContext {
  store: GameStore
  /** Where the saves are kept */
  storage: SaveStorage
  /** Saves written out as files and read back */
  files: SaveFiles
  /** Tells something later than the command that caused it (a file picked): `error` in the colour of a problem */
  print: (lines: readonly string[], error?: boolean) => void
  navigator: () => SceneNavigator
  clear: () => void
  close: () => void
}

type Arg = DebugArg<DebugContext>
type Command = DebugCommand<DebugContext>

const factionArg: Arg = { name: 'faction', candidates: () => FACTION_LIST.map((f) => ({ value: f.id, label: f.name })) }
/** Omitted: the faction the screens are about */
const viewedFactionArg: Arg = { ...factionArg, optional: true }
const cityArg: Arg = { name: 'city', candidates: () => CITY_LIST.map((c) => ({ value: c.id, label: c.name })) }
// The special characters (991..999, templates of summoned units) are never in the game
const knightArg: Arg = {
  name: 'knight', candidates: () => CHARACTER_LIST.flatMap((c) => (isSpecialCharacterId(c.id) ? [] : [{ value: c.id, label: c.name }])),
}
const relicArg: Arg = { name: 'relic', candidates: () => RELIC_LIST.map((r) => ({ value: r.id, label: r.brokenName ?? r.name })) }
/** A relic of a faction's box (RelicItem.id), any faction's */
const relicItemArg: Arg = {
  name: 'item',
  candidates: ({ store }) => Object.entries(store.getState().relics).flatMap(([factionId, items]) =>
    items.map((item) => ({ value: item.id, label: `${relicName(item.relicId, item.repaired)}（${factionName(factionId)}）` }))),
}
const slotArg: Arg = { name: 'slot', optional: true, int: true, candidates: () => Array.from({ length: BALANCE.EQUIPMENT_SLOTS }, (_, slot) => ({ value: `${slot}` })) }
const mercenaryArg: Arg = {
  name: 'mercenary', candidates: () => CHARACTER_LIST.flatMap((c) => (c.mercenaryInfo ? [{ value: c.id, label: `${c.mercenaryInfo.name} ${c.name}` }] : [])),
}
/** A relic summoning a monster (Relic.summon) */
const summonRelicArg: Arg = { name: 'relic', candidates: () => RELIC_LIST.flatMap((r) => (r.summon ? [{ value: r.id, label: r.name }] : [])) }
/** A summoned unit of the game, any faction's */
const summonArg: Arg = {
  name: 'summon',
  candidates: ({ store }) => Object.entries(store.getState().summons).map(([id, summon]) => ({ value: id, label: summon.name })),
}
/** One of the player's save slots */
const slotIdArg: Arg = { name: 'slot', candidates: () => MANUAL_SLOTS.map((value) => ({ value })) }
const techArg: Arg = { name: 'tech', candidates: () => TECH_LIST.map((t) => ({ value: t.id, label: t.name })) }

const words = (...values: readonly string[]) => (): DebugCandidate[] => values.map((value) => ({ value }))

const dialogueArg: Arg = { name: 'scene', candidates: () => Object.entries(SCENES).map(([value, scene]) => ({ value, label: scene.script.title })) }

/** The input names of the dialogue scenes (any of them), and what each takes once typed: `merc=` then a knight */
function dialogueInputs(context: DebugContext, word: string): DebugCandidate[] {
  const inputs = new Map(Object.values(SCENES).flatMap((scene) => Object.entries(scene.input)))
  const eq = word.indexOf('=')
  if (eq < 0) return [...inputs].map(([name, type]) => ({ value: `${name}=`, label: type, partial: true }))
  const name = word.slice(0, eq)
  const values = inputs.get(name) === 'character' ? knightArg : inputs.get(name) === 'city' ? cityArg : undefined
  return (values?.candidates?.(context, word) ?? []).map((c) => ({ ...c, value: `${name}=${c.value}` }))
}

/** A scene's input: its sample in the state now, with the `name=value` given over it */
function dialogueInput(id: DialogueId, pairs: readonly string[], state: GameState): Record<string, string | number> {
  const scene = SCENES[id]
  const input: Record<string, string | number> = { ...scene.sample?.(state) }
  for (const pair of pairs) {
    const [name, value] = pair.split(/=(.*)/s)
    const type = (scene.input as Record<string, string>)[name]
    if (!type || value === undefined) throw new DebugError(`${id} の入力は ${Object.keys(scene.input).map((n) => `${n}=…`).join(' ')} です: ${pair}`)
    input[name] = type === 'number' ? Number(value) : value
  }
  const missing = Object.keys(scene.input).filter((name) => input[name] === undefined)
  if (missing.length > 0) throw new DebugError(`入力が足りません（この状態では決められません）: ${missing.join('・')}`)
  return input
}

/** 政治・知力・統率・武力・魅力 in a line */
const abilityLine = (a: { politics: number; intelligence: number; leadership: number; strength: number; charm: number }) =>
  `政治${a.politics} 知力${a.intelligence} 統率${a.leadership} 武力${a.strength} 魅力${a.charm}`

const inputLabel = (input: object | null | undefined) => (input ? Object.entries(input).map(([k, v]) => `${k}=${v}`).join(' ') : 'なし')

/** A flag's value as typed: true, false or a number */
function flagValue(word: string): boolean | number {
  if (word === 'true' || word === 'false') return word === 'true'
  const value = Number(word)
  if (word === '' || !Number.isFinite(value)) throw new DebugError(`フラグの値は true・false か数にしてください: ${word}`)
  return value
}

const factionOf = (args: readonly string[], index: number, state: GameState): FactionId => args[index] ?? viewFaction(state)

/** A prisoner of the game, any faction's */
const prisonerArg: Arg = {
  name: 'prisoner',
  candidates: ({ store }) => Object.keys(store.getState().characters).sort()
    .filter((id) => store.getState().characters[id].prisoner).map((id) => ({ value: id, label: CHARACTER_MAP[id]?.name ?? id })),
}

const percent = (chance: number) => `${Math.round(chance * 1000) / 10}%`
const signedPercent = (value: number) => `${value >= 0 ? '+' : ''}${Math.round(value * 1000) / 10}%`

/** The release or persuasion ordered for a prisoner this turn, in words */
function prisonerOrderLabel(state: GameState, id: string): string {
  const order = prisonerActionOf(state, id)
  if (!order) return ''
  if (order.kind === 'persuade') return `登用（説得役 ${CHARACTER_MAP[order.persuader]?.name ?? order.persuader}）`
  return order.kind === 'release' ? '解放' : '処断'
}

/** What became of a faction whose head was executed: its new head, the successor still to choose, or its fall */
function rulerChangeLabel(state: GameState, factionId: FactionId): string {
  const ruler = rulerOf(state, factionId)
  if (ruler) return `${factionName(factionId)} の君主: ${CHARACTER_MAP[ruler]?.name ?? ruler}`
  if (state.pendingSuccession.includes(factionId)) return `${factionName(factionId)} は後継者を選ぶ（faction succeed）`
  return `${factionName(factionId)} は後継者がなく滅亡した`
}

const cityLabel = (id: CityId | null) => (id ? `${CITY_MAP[id]?.name ?? id} (${id})` : 'なし')
const techLabel = (id: string | null) => (id ? TECH_MAP[id]?.name ?? id : 'なし')
const knightNames = (ids: readonly string[]) => ids.map((id) => CHARACTER_MAP[id]?.name ?? id).join('・') || 'なし'
/** What a relic of the box is doing: 法王府に依頼中, worn by a knight, used building in a city */
const relicStatus = (item: RelicItem) =>
  item.papalRepair ? '依頼中'
    : item.equippedBy ? `装備: ${CHARACTER_MAP[item.equippedBy.characterId]?.name ?? item.equippedBy.characterId}`
    : item.buildingIn ? `建設中: ${CITY_MAP[item.buildingIn]?.name ?? item.buildingIn}`
    : ''
const relicsLabel = (state: GameState, factionId: FactionId) =>
  relicsOf(state, factionId).map((item) => `${relicName(item.relicId, item.repaired)}${relicStatus(item) && `（${relicStatus(item)}）`}`).join('・') || 'なし'
/** A knight's slots: the relic in each, or 空き */
const equipmentLabel = (state: GameState, id: string) =>
  equipmentOf(state, id).map((item) => (item ? `${relicName(item.relicId, true)} (${item.id})` : '空き')).join(' / ')
const knightsOf = (state: GameState, factionId: FactionId) =>
  Object.values(state.characters).filter((c) => c.factionId === factionId && !c.prisoner).length

/** The city a character serving nobody is in */
const roamingLabel = (state: GameState, id: string) => cityLabel(state.characters[id]?.roaming ?? null)

/** A mercenary's state: who hired them or where they are */
function mercenaryRow(state: GameState, id: string): string[] {
  const info = CHARACTER_MAP[id].mercenaryInfo!
  const { soldiers, contract } = state.mercenaries[id]
  const status = contract ? `契約中（月額 ${contract.monthly}）` : isRecovering(state, id) ? '回復中' : '市場'
  const place = contract ? `${factionName(state.characters[id].factionId)} ${cityLabel(mercenaryAt(state, id))}` : roamingLabel(state, id)
  return [id, info.name, CHARACTER_MAP[id].name, status, place, `${soldiers}/${info.maxSoldiers}`]
}

/** A summoned unit in detail */
function summonLines(state: GameState, id: string): string[] {
  const summon = state.summons[id]
  if (!summon) throw new DebugError(`${id} は召喚ユニットではありません`)
  const { cityId, factionId } = state.characters[id]
  return table([
    ['召喚ユニット', `${summon.name} (${id})`],
    ['魔物', `${UNIT_TYPE_MAP[summon.unitType]?.name ?? summon.unitType}（型紙 ${summon.templateId}・遺物 ${relicName(summon.relicId, true)}）`],
    ['勢力', factionName(factionId)],
    ['都市', cityLabel(cityId)],
    ['状態', awayReason(state, id) ?? '待機'],
    ['HP', `${summon.hp}/${summon.maxHp}`],
    ['攻撃力・防御力', `${summonStrength(state, id)!.attack} / ${summonStrength(state, id)!.defense}（基本攻撃力・基本防御力。士気 ${BALANCE.SUMMON_MORALE}）`],
    ['能力', `統率${summon.leadership} 武力${summon.strength} 知力${summon.intelligence}`],
  ])
}

function researchLabel(state: GameState, factionId: FactionId): string {
  const { current, progress } = researchOf(state, factionId)
  const tech = current ? TECH_MAP[current] : undefined
  return tech ? `${tech.name} ${progress[tech.id] ?? 0}/${tech.cost}` : '研究先なし'
}

function constructionLabel(construction: CityConstruction | null): string {
  if (!construction) return 'なし'
  const { work, investedSupplies, requiredSupplies, paused } = construction
  const name = work.kind === 'building'
    ? `${BUILDING_MAP[work.buildingId]?.name ?? work.buildingId}${work.relicItemId ? `（遺物 ${work.relicItemId}）` : ''}`
    : relicName(work.relicId, work.kind === 'relicProduction')
  return `${name} ${investedSupplies}/${requiredSupplies}${paused ? '（中断）' : ''}`
}

const CITY_FIELDS: Readonly<Record<string, { field: DebugCityField; label: string }>> = {
  population: { field: 'population', label: '人口' },
  market: { field: 'market', label: '商業' },
  production: { field: 'production', label: '生産' },
  supplies: { field: 'storedSupplies', label: '物資' },
  troops: { field: 'troops', label: '兵' },
  morale: { field: 'troopMorale', label: '練度' },
}

const CITY_LOG_STAT_LABELS: Readonly<Record<CityLogStat, string>> = {
  population: '人口', baseMarket: '商業（基礎）', baseProduction: '生産（基礎）', market: '商業', production: '生産',
}
const SIDE_LABELS: Readonly<Record<BattleSide, string>> = { attacker: '攻撃側', defender: '防衛側' }
const FATE_LABELS: Readonly<Record<BattleFate, string>> = { survived: '残った', retreated: '退却', wipedOut: '壊滅' }

/** 灰歴312年4月 */
function dateLabel(turn: number): string {
  const { year, month } = dateOf(turn)
  return `${year}年${month}月`
}

function cityEventLabel(event: CityChronicleEvent): string {
  if (event.kind === 'buildingCompleted') return `${BUILDING_MAP[event.buildingId]?.name ?? event.buildingId}が完成`
  if (event.kind === 'tierUp') return `格上げ（${event.tier}）`
  return `${factionName(event.by)}が占領${event.from ? `（${factionName(event.from)}から）` : ''}`
}

function cityRow(state: GameState, id: CityId): string[] {
  const city = state.cities[id]
  return [
    id, CITY_MAP[id]?.name ?? id, factionName(ownerOf(state, id)), `${city.population}`, `${city.market}`, `${city.production}`,
    `${city.storedSupplies}`, `${city.troops}`, `${city.troopMorale}`,
  ]
}

const valueAt = (state: GameState, keys: readonly string[]): unknown =>
  keys.filter(Boolean).reduce<unknown>((value, key) => (value as Record<string, unknown> | null | undefined)?.[key], state)

const isBranch = (value: unknown) => typeof value === 'object' && value !== null

/** The keys under the path typed so far, e.g. cities.P0 gives cities.P000. and on */
function statePaths({ store }: DebugContext, word: string): DebugCandidate[] {
  const keys = word.split('.').slice(0, -1)
  const parent = valueAt(store.getState(), keys)
  if (!isBranch(parent)) return []
  const prefix = keys.map((key) => `${key}.`).join('')
  return Object.entries(parent as object).map(([key, value]) => (
    isBranch(value) ? { value: `${prefix}${key}.`, partial: true } : { value: prefix + key }
  ))
}

export const DEBUG_COMMANDS: readonly Command[] = [
  {
    name: 'help', summary: 'コマンドの一覧、またはコマンドの使い方',
    args: [{ name: 'command', optional: true, open: true, candidates: () => DEBUG_COMMANDS.map((c) => ({ value: c.name, label: c.summary })) }],
    run: ([name]) => helpLines(DEBUG_COMMANDS, name),
  },
  { name: 'clear', summary: '画面を消す', run: (_, { clear }) => clear() },
  { name: 'exit', summary: 'コンソールを閉じる', run: (_, { close }) => close() },
  {
    name: 'status', summary: 'ターン・フェーズ・手番・シーン',
    run: (_, { store, navigator }) => {
      const state = store.getState()
      const { year, month } = dateOf(state.turn)
      const battle = state.march?.current
      return table([
        ['ターン', `${state.turn}（灰歴${year}年${month}月）`],
        ['フェーズ', state.phase],
        ['手番', state.activeFaction ? factionName(state.activeFaction) : 'なし'],
        ['プレイヤー', state.playerFactions.map((id) => factionName(id)).join('・')],
        ['シーン', navigator().current.id],
        ['戦闘', battle ? `${battle.id} ${cityLabel(battle.cityId)}` : 'なし'],
      ])
    },
  },
  {
    name: 'faction', summary: '勢力を見る',
    subcommands: [
      {
        name: 'list', summary: '勢力の一覧（* はプレイヤー）',
        run: (_, { store }) => {
          const state = store.getState()
          return table([
            ['', 'id', '勢力', '金', '都市', '騎士', '国力'],
            ...FACTION_LIST.map((f) => [
              isPlayerFaction(state, f.id) ? '*' : '', f.id, f.name, `${state.gold[f.id] ?? 0}`, `${citiesOf(state, f.id).length}`,
              `${knightsOf(state, f.id)}`, `${factionPower(state, f.id)}`,
            ]),
          ])
        },
      },
      {
        name: 'ruler', summary: '勢力の君主（勢力を省くと全勢力。後継者を選ぶ勢力も）', args: [{ ...factionArg, optional: true }],
        run: ([factionId], { store }) => {
          const state = store.getState()
          const ids = factionId ? [factionId] : FACTION_LIST.map((f) => f.id)
          return table([
            ['勢力', '君主', '状態', '後継者の候補'],
            ...ids.map((id) => {
              const ruler = rulerOf(state, id)
              const pending = state.pendingSuccession.includes(id)
              return [
                factionName(id), ruler ? `${CHARACTER_MAP[ruler]?.name ?? ruler} (${ruler})` : pending ? '（後継者を選ぶ）' : 'なし',
                ruler ? (state.characters[ruler]?.prisoner ? '捕虜' : isRuler(state, ruler) ? '' : '勢力を離れた') : citiesOf(state, id).length === 0 ? '滅亡' : '',
                pending ? `${successorCandidates(state, id).length}人` : '',
              ]
            }),
          ])
        },
      },
      {
        name: 'succeed', summary: '騎士を勢力の君主にする（後継者の選択。手番の条件なし）', args: [knightArg, viewedFactionArg],
        run: (args, { store }) => {
          const state = store.getState()
          const id = args[0]
          const factionId = factionOf(args, 1, state)
          if (!successorCandidates(state, factionId).includes(id)) throw new DebugError(`${CHARACTER_MAP[id]?.name ?? id} は ${factionName(factionId)} に仕える騎士ではありません`)
          store.update((s) => succeed(s, factionId, id))
          return `${CHARACTER_MAP[id].name} が ${factionName(factionId)} の君主になった`
        },
      },
      {
        name: 'show', summary: '勢力の詳細', args: [viewedFactionArg],
        run: (args, { store }) => {
          const state = store.getState()
          const id = factionOf(args, 0, state)
          return table([
            ['勢力', `${factionName(id)} (${id})`],
            ['君主', rulerOf(state, id) ? `${characterOf(state, rulerOf(state, id)!)?.name ?? rulerOf(state, id)} (${rulerOf(state, id)})` : 'なし'],
            ['金', `${state.gold[id] ?? 0}`],
            ['都市', citiesOf(state, id).map((city) => CITY_MAP[city]?.name ?? city).join('・') || 'なし'],
            ['騎士', `${knightsOf(state, id)}`],
            ['研究', researchLabel(state, id)],
            ['研究済み', researchOf(state, id).researched.map(techLabel).join('・') || 'なし'],
            ['遺物', relicsLabel(state, id)],
          ])
        },
      },
    ],
  },
  {
    name: 'gold', summary: '勢力の金を変える',
    subcommands: [
      {
        name: 'add', summary: '金を足す', args: [{ name: 'amount', int: true }, viewedFactionArg],
        run: ([amount, ...rest], { store }) => {
          const id = factionOf(rest, 0, store.getState())
          store.update((s) => debugSetGold(s, id, (s.gold[id] ?? 0) + Number(amount)))
          return `${factionName(id)} の金: ${store.getState().gold[id]}`
        },
      },
      {
        name: 'set', summary: '金を決める', args: [{ name: 'amount', int: true }, viewedFactionArg],
        run: ([amount, ...rest], { store }) => {
          const id = factionOf(rest, 0, store.getState())
          store.update((s) => debugSetGold(s, id, Number(amount)))
          return `${factionName(id)} の金: ${store.getState().gold[id]}`
        },
      },
    ],
  },
  {
    name: 'research', summary: '研究を見る・進める',
    subcommands: [
      {
        name: 'list', summary: '勢力ごとの研究（* はプレイヤー）',
        run: (_, { store }) => {
          const state = store.getState()
          return table([
            ['', '勢力', '研究中', '毎ターン', '済', '宙に浮いた'],
            ...turnOrder(state).map((id) => {
              const [low, high] = researchOutput(state, id).total
              const research = researchOf(state, id)
              return [
                isPlayerFaction(state, id) ? '*' : '', factionName(id), researchLabel(state, id), `+${low === high ? low : `${low}〜${high}`}`,
                `${research.researched.length}`, `${research.carry}`,
              ]
            }),
          ])
        },
      },
      {
        name: 'add', summary: '研究ポイントを足す（研究先が無ければ宙に浮く）', args: [{ name: 'points', int: true }, viewedFactionArg],
        run: ([points, ...rest], { store }) => {
          const id = factionOf(rest, 0, store.getState())
          store.update((s) => debugAddResearchPoints(s, id, Number(points)))
          return `${factionName(id)}: ${researchLabel(store.getState(), id)}`
        },
      },
      {
        name: 'fill', summary: '研究中の技術に必要なポイントを全部入れる（次のターンの初めに完成）', args: [viewedFactionArg],
        run: (args, { store }) => {
          const id = factionOf(args, 0, store.getState())
          if (!researchOf(store.getState(), id).current) throw new DebugError(`${factionName(id)} は何も研究していません`)
          store.update((s) => debugFillResearch(s, id))
          return `${factionName(id)}: ${researchLabel(store.getState(), id)}`
        },
      },
      {
        name: 'complete', summary: '技術をその場で研究済みにする（前提の技術も）', args: [techArg, viewedFactionArg],
        run: ([techId, ...rest], { store }) => {
          const id = factionOf(rest, 0, store.getState())
          store.update((s) => debugCompleteTech(s, id, techId))
          return `${factionName(id)}: ${techLabel(techId)} を研究済みにした`
        },
      },
    ],
  },
  {
    name: 'relic', summary: '遺物を見る・足す',
    subcommands: [
      {
        name: 'list', summary: '勢力ごとのアイテムボックス（勢力を付けると遺物ごとの ID と状態）', args: [{ ...factionArg, optional: true }],
        run: ([faction], { store }) => {
          const state = store.getState()
          if (!faction) return table(turnOrder(state).map((id) => [factionName(id), relicsLabel(state, id)]))
          const items = relicsOf(state, faction)
          if (items.length === 0) return `${factionName(faction)} の遺物はありません`
          return table([
            ['id', '遺物', '修復', '状態'],
            ...items.map((item) => [item.id, relicName(item.relicId, item.repaired), item.repaired ? '済' : '', relicStatus(item)]),
          ])
        },
      },
      {
        name: 'add', summary: '遺物を足す（既定は壊れた状態）',
        args: [relicArg, viewedFactionArg, { name: 'state', optional: true, candidates: words('broken', 'repaired') }],
        run: ([relicId, faction, condition], { store }) => {
          const id = faction ?? viewFaction(store.getState())
          const repaired = condition === 'repaired'
          store.update((s) => debugAddRelic(s, id, relicId, repaired))
          return `${factionName(id)}: ${relicName(relicId, repaired)} を足した`
        },
      },
      {
        name: 'summon', summary: '遺物なしで召喚ユニットを都市に出す（都市の勢力のもの。手番の条件なし。名前は自動）', args: [cityArg, summonRelicArg],
        run: ([cityId, relicId], { store }) => {
          let id = ''
          store.update((s) => {
            const summoned = debugSummon(s, cityId, relicId)
            id = summoned.id
            return summoned.state
          })
          return summonLines(store.getState(), id)
        },
      },
      {
        name: 'equip', summary: '騎士に遺物を装備させる（手番・予約の条件なし。枠の既定は空いた枠）', args: [knightArg, relicItemArg, slotArg],
        run: ([id, itemId, slot], { store }) => {
          store.update((s) => debugEquipRelic(s, id, itemId, slot === undefined ? undefined : Number(slot)))
          return `${CHARACTER_MAP[id].name} の装備: ${equipmentLabel(store.getState(), id)}`
        },
      },
      {
        name: 'unequip', summary: '騎士の遺物を外す（手番・予約の条件なし。枠の既定は 0）', args: [knightArg, slotArg],
        run: ([id, slot], { store }) => {
          store.update((s) => debugUnequipRelic(s, id, Number(slot ?? 0)))
          return `${CHARACTER_MAP[id].name} の装備: ${equipmentLabel(store.getState(), id)}`
        },
      },
    ],
  },
  {
    name: 'city', summary: '都市を見る・変える',
    subcommands: [
      {
        name: 'list', summary: '都市の一覧', args: [{ ...factionArg, optional: true }],
        run: ([faction], { store }) => {
          const state = store.getState()
          const ids = faction ? citiesOf(state, faction) : CITY_LIST.map((c) => c.id)
          return table([
            ['id', '都市', '勢力', '人口', '商業', '生産', '物資', '兵', '練度'],
            ...ids.map((id) => cityRow(state, id)),
          ])
        },
      },
      {
        name: 'show', summary: '都市の詳細', args: [cityArg],
        run: ([id], { store }) => {
          const state = store.getState()
          const city = state.cities[id]
          const governor = governorOf(state, id)
          return table([
            ['都市', `${cityLabel(id)} ${factionName(ownerOf(state, id))}`],
            ...Object.values(CITY_FIELDS).map(({ field, label }) => [label, `${city[field]}`]),
            ['施設', city.buildings.map((b) => BUILDING_MAP[b]?.name ?? b).join('・') || 'なし'],
            ['建設', constructionLabel(city.construction)],
            ['領主', governor ? knightNames([governor]) : 'なし'],
            ['騎士', knightNames(charactersIn(state, id))],
            ['捕虜', knightNames(prisonersIn(state, id))],
          ])
        },
      },
      {
        name: 'set', summary: '都市の数値を決める',
        args: [
          cityArg,
          { name: 'field', candidates: () => Object.entries(CITY_FIELDS).map(([value, { label }]) => ({ value, label })) },
          { name: 'value', int: true },
        ],
        run: ([id, name, value], { store }) => {
          const { field, label } = CITY_FIELDS[name]
          store.update((s) => debugSetCity(s, id, field, Number(value)))
          return `${cityLabel(id)} の${label}: ${store.getState().cities[id][field]}`
        },
      },
      {
        name: 'log', summary: '直近のターンの経済の処理の数式', args: [cityArg],
        run: ([id], { store }) => {
          const economy = store.getState().lastEconomy
          const log = economy?.cities[id]?.log ?? []
          if (!economy || log.length === 0) return `${cityLabel(id)} の数式はまだありません（経済の処理は 2 ターン目から）`
          return [
            `${cityLabel(id)} 第${economy.turn}ターン`,
            ...table(log.map((line) => [CITY_LOG_STAT_LABELS[line.stat], `${line.before} → ${line.after}`, line.formula])),
          ]
        },
      },
      {
        name: 'history', summary: '都市の記録（ターンごとの人口・商業・生産と、施設の完成・格上げ・占領）', args: [cityArg],
        run: ([id], { store }) => {
          const state = store.getState()
          const events = cityEvents(state, id)
          return [
            ...table([
              ['ターン', '年月', '人口', '商業', '生産', '商業（基礎）', '生産（基礎）', '出来事'],
              ...cityRecords(state, id).map((r) => [
                `${r.turn}`, dateLabel(r.turn), `${r.population}`, `${r.market}`, `${r.production}`, `${r.baseMarket}`, `${r.baseProduction}`,
                events.filter((e) => e.turn === r.turn).map(cityEventLabel).join('、'),
              ]),
            ]),
          ]
        },
      },
      {
        name: 'fill', summary: '建設・修復・生産に必要な物資を全部入れる（中断も解く。次のターンの初めに完成）', args: [cityArg],
        run: ([id], { store }) => {
          if (!store.getState().cities[id]?.construction) throw new DebugError(`${cityLabel(id)} は何も建設していません`)
          store.update((s) => debugFillConstruction(s, id))
          return `${cityLabel(id)} の建設: ${constructionLabel(store.getState().cities[id].construction)}`
        },
      },
    ],
  },
  {
    name: 'knight', summary: '騎士を見る・捕虜にする・成長と状態を見る・変える',
    subcommands: [
      {
        name: 'list', summary: '勢力に仕える騎士の都市・率いる兵種・装備', args: [viewedFactionArg],
        run: (args, { store }) => {
          const state = store.getState()
          const factionId = factionOf(args, 0, state)
          const ids = Object.keys(state.characters).sort().filter((id) => state.characters[id].factionId === factionId && !state.characters[id].prisoner)
          if (ids.length === 0) return `${factionName(factionId)} に仕える騎士はいません`
          return table([
            ['id', '騎士', '種別', '都市', '兵種', '装備'],
            ...ids.map((id) => [
              id, characterOf(state, id)?.name ?? id, CHARACTER_TYPE_LABELS[characterOf(state, id)?.type ?? 'knight'], cityLabel(state.characters[id].cityId),
              unitTypesOf(state, id).map((type) => UNIT_TYPE_MAP[type]?.name ?? type).join('・'),
              isSummon(id) ? `HP ${state.summons[id].hp}/${state.summons[id].maxHp}` : isMercenary(id) ? '' : equipmentLabel(state, id),
            ]),
          ])
        },
      },
      {
        name: 'show', summary: '騎士の詳細', args: [knightArg],
        run: ([id], { store }) => {
          const state = store.getState()
          const knight = CHARACTER_MAP[id]
          const { cityId, factionId, prisoner, roaming, grudge } = state.characters[id] ?? { cityId: null, factionId: null }
          return table([
            ['騎士', `${knight.name} (${id}) ${CHARACTER_TYPE_LABELS[knight.type]}`],
            ['勢力', factionId ? factionName(factionId) : prisoner ? '勢力なし' : isMercenary(id) ? '雇われていない' : '放浪'],
            ['都市', cityLabel(cityId)],
            ['居所', cityLabel(roaming ?? null)],
            ['怨恨勢力', grudge ? factionName(grudge) : 'なし'],
            ['状態', prisoner ? `捕虜（捕縛から${prisonerMonths(state, id)}ヶ月目）` : awayReason(state, id) ?? '待機'],
            ['君主', isRuler(state, id) ? `${factionName(factionId!)}の君主` : '—'],
            ['能力', abilityLine(abilitiesOf(state, id) ?? knight)],
            ...(abilityLine(abilitiesOf(state, id) ?? knight) !== abilityLine(knight) ? [['能力（データ）', abilityLine(knight)]] : []),
            ['兵種', unitTypesOf(state, id).map((type) => UNIT_TYPE_MAP[type]?.name ?? type).join('・')],
            ['装備', isMercenary(id) ? '（傭兵は装備できない）' : equipmentLabel(state, id)],
          ])
        },
      },
      {
        name: 'battles', summary: '騎士（召喚ユニット）の参戦履歴', args: [{ ...knightArg, open: true }],
        run: ([id], { store }) => {
          const state = store.getState()
          const fought = battlesOf(state, id)
          if (fought.length === 0) return `${characterOf(state, id)?.name ?? id} の参戦の記録はありません`
          return table([
            ['ターン', '年月', '都市', '側', '勝敗', '兵種', '兵', '結末', '勲功', '順位'],
            ...fought.map(({ battle, unit }) => {
              const side = unit?.side ?? 'defender'
              // The knight's 勲功 with the commander's share of the units led indirectly (recordMerits)
              const merit = recordMerits(battle).find((m) => m.side === side && m.characterId === id)?.merit
              return [
                `${battle.turn}`, dateLabel(battle.turn), cityLabel(battle.cityId), `${SIDE_LABELS[side]}${unit?.commander ? '（軍団長）' : ''}`,
                battle.winner === side ? '勝ち' : '負け',
                unit ? UNIT_TYPE_MAP[unit.unitType]?.name ?? unit.unitType : '—', unit ? `${unit.soldiers} → ${unit.left}` : '—',
                unit ? `${FATE_LABELS[unit.fate]}${unit.captured ? '・捕縛' : ''}` : '戦闘なしで捕縛',
                ...meritCells(merit, (battle.meritRanks?.indexOf(id) ?? -1) + 1),
              ]
            }),
          ])
        },
      },
      ...KNIGHT_GROWTH_COMMANDS,
      {
        name: 'imprison', summary: '騎士を都市の捕虜にする（元の勢力のまま。傭兵と移動中の騎士はできない）', args: [knightArg, cityArg],
        run: ([id, cityId], { store }) => {
          const state = store.getState()
          const name = CHARACTER_MAP[id].name
          if (isMercenary(id)) throw new DebugError(`${name} は傭兵です（傭兵は捕虜になりません）`)
          if (movementOf(state, id) || prisonerMovementOf(state, id)) throw new DebugError(`${name} は移動中です`)
          const owner = ownerOf(state, cityId)
          if (!owner) throw new DebugError(`${cityLabel(cityId)} はどの勢力の都市でもありません`)
          const factionId = state.characters[id]?.factionId ?? null
          if (factionId === owner) throw new DebugError(`${cityLabel(cityId)} は ${name} の勢力の都市です`)
          store.update((s) => debugImprison(s, id, cityId))
          return `${name} を ${cityLabel(cityId)}（${factionName(owner)}）の捕虜にした`
        },
      },
    ],
  },
  {
    name: 'prisoner', summary: '捕虜を見る・解放・登用・処断する',
    subcommands: [
      {
        name: 'list', summary: '捕虜の一覧（捕らえている勢力・都市・元の勢力・捕縛からの月数・予約）', args: [{ ...factionArg, optional: true }],
        run: ([factionId], { store }) => {
          const state = store.getState()
          const ids = Object.keys(state.characters).sort()
            .filter((id) => state.characters[id].prisoner && (!factionId || holderOf(state, id) === factionId))
          if (ids.length === 0) return '捕虜はいません'
          return table([
            ['id', '捕虜', '捕らえている勢力', '都市', '元の勢力', '月数', '予約'],
            ...ids.map((id) => {
              const { cityId, factionId: from } = state.characters[id]
              const holder = holderOf(state, id)
              return [
                id, CHARACTER_MAP[id]?.name ?? id, holder ? factionName(holder) : 'なし', cityLabel(cityId), from ? factionName(from) : '滅亡',
                `${prisonerMonths(state, id)}ヶ月目${isRuler(state, id) ? '（君主）' : ''}`, prisonerOrderLabel(state, id),
              ]
            }),
          ])
        },
      },
      {
        name: 'release', summary: '捕虜の解放を予約する（手番の勢力の捕虜）', args: [prisonerArg],
        run: ([id], { store }) => {
          const state = store.getState()
          store.update((s) => addPrisonerOrder(s, { kind: 'release', factionId: state.activeFaction ?? '', prisoner: id }))
          return `${CHARACTER_MAP[id].name} の解放を予約した（進行フェーズの始めに解放）`
        },
      },
      {
        name: 'persuade', summary: '捕虜の登用（説得）を予約する（手番の勢力の捕虜。説得役は同じ都市の騎士）', args: [prisonerArg, { ...knightArg, name: 'persuader' }],
        run: ([id, persuader], { store }) => {
          const state = store.getState()
          store.update((s) => addPrisonerOrder(s, { kind: 'persuade', factionId: state.activeFaction ?? '', prisoner: id, persuader }))
          return `${CHARACTER_MAP[id].name} の説得を予約した（説得役 ${CHARACTER_MAP[persuader].name}、成功率 ${percent(persuadeChance(state, id, persuader))}）`
        },
      },
      {
        name: 'sentence', summary: '捕虜の処断を予約する（手番の勢力の捕虜。その場で処断するのは execute）', args: [prisonerArg],
        run: ([id], { store }) => {
          const state = store.getState()
          store.update((s) => addPrisonerOrder(s, { kind: 'execute', factionId: state.activeFaction ?? '', prisoner: id }))
          return `${CHARACTER_MAP[id].name} の処断を予約した（進行フェーズの始めに処断）`
        },
      },
      {
        name: 'cancel', summary: '捕虜の解放・登用・処断の予約を取り消す', args: [prisonerArg],
        run: ([id], { store }) => {
          const order = prisonerActionOf(store.getState(), id)
          if (!order) throw new DebugError(`${CHARACTER_MAP[id].name} の予約はありません`)
          store.update((s) => cancelPrisonerOrder(s, order.id))
          return `${CHARACTER_MAP[id].name} の予約を取り消した`
        },
      },
      {
        name: 'chance', summary: '登用の成功率と内訳（説得役を省くと説得できる騎士ごと）', args: [prisonerArg, { ...knightArg, name: 'persuader', optional: true }],
        run: ([id, persuader], { store }) => {
          const state = store.getState()
          if (!state.characters[id]?.prisoner) throw new DebugError(`${CHARACTER_MAP[id]?.name ?? id} は捕虜ではありません`)
          const problem = prisonerProblem(state, id, 'persuade')
          if (!persuader) {
            const ids = persuaders(state, id)
            if (ids.length === 0) return `説得できる騎士がいません${problem ? `（${problem}）` : ''}`
            return [
              ...(problem ? [`登用できません: ${problem}`] : []),
              ...table([
                ['id', '説得役', '魅力', '関係', '成功率'],
                ...ids.map((p) => [p, CHARACTER_MAP[p]?.name ?? p, `${abilitiesOf(state, p)?.charm ?? ''}`, relationTo(id, p) ?? '', percent(persuadeChance(state, id, p))]),
              ]),
            ]
          }
          return [
            ...(problem ? [`登用できません: ${problem}`] : []),
            ...(persuaderProblem(state, id, persuader) ? [`説得役になれません: ${persuaderProblem(state, id, persuader)}`] : []),
            ...table([
              ['要素', '値'],
              ...persuadeFactors(state, id, persuader).map((f) => [f.label, signedPercent(f.value)]),
              ['成功率（0〜95%）', percent(persuadeChance(state, id, persuader))],
            ]),
          ]
        },
      },
      {
        name: 'execute', summary: '捕虜をその場で処断する（どの勢力の捕虜でも。手番の条件なし。予約は sentence）', args: [prisonerArg],
        run: ([id], { store }) => {
          const state = store.getState()
          const deserters = executionDeserters(state, id)
          const grudges = executionGrudges(state, id)
          const head = isRuler(state, id) ? state.characters[id].factionId : null
          store.update((s) => debugExecute(s, id))
          const after = store.getState()
          return [
            `${CHARACTER_MAP[id].name} を処断した`,
            ...(deserters.length > 0 ? [`出奔: ${knightNames(deserters)}`] : []),
            ...(grudges.length > 0 ? [`恨む: ${knightNames(grudges)}`] : []),
            ...(head ? [rulerChangeLabel(after, head)] : []),
          ]
        },
      },
      {
        name: 'months', summary: '捕縛からの月数を決める（1: このターンに捕らえた）', args: [prisonerArg, { name: 'months', int: true }],
        run: ([id, months], { store }) => {
          if (!store.getState().characters[id]?.prisoner) throw new DebugError(`${CHARACTER_MAP[id]?.name ?? id} は捕虜ではありません`)
          store.update((s) => debugSetPrisonerMonths(s, id, Number(months)))
          return `${CHARACTER_MAP[id].name}: 捕縛から${prisonerMonths(store.getState(), id)}ヶ月目`
        },
      },
      {
        name: 'history', summary: '捕虜の記録（解放・登用・処断。古い順）',
        run: (_, { store }) => {
          const records = prisonerRecords(store.getState())
          if (records.length === 0) return '捕虜の記録はありません'
          const kinds = { released: '解放', recruited: '登用', executed: '処断' }
          return table([
            ['年月', '', '捕虜', '勢力', '都市', '元の勢力', '月数', '説得役'],
            ...records.map((r) => [
              dateLabel(r.turn), kinds[r.kind], CHARACTER_MAP[r.prisoner]?.name ?? r.prisoner, factionName(r.by), cityLabel(r.cityId),
              r.from ? factionName(r.from) : '滅亡', `${r.months}ヶ月目`, r.kind === 'recruited' ? CHARACTER_MAP[r.persuader]?.name ?? r.persuader : '',
            ]),
          ])
        },
      },
    ],
  },
  {
    name: 'summon', summary: '召喚ユニットを見る・変える（出すのは relic summon）',
    subcommands: [
      {
        name: 'list', summary: '召喚ユニットの一覧（勢力を付けるとその勢力のもの）', args: [{ ...factionArg, optional: true }],
        run: ([faction], { store }) => {
          const state = store.getState()
          const ids = Object.keys(state.summons).sort().filter((id) => !faction || state.characters[id]?.factionId === faction)
          if (ids.length === 0) return '召喚ユニットはいません'
          return table([
            ['id', '名前', '魔物', '勢力', '都市', 'HP', '統率', '武力', '知力'],
            ...ids.map((id) => {
              const summon = state.summons[id]
              return [
                id, summon.name, UNIT_TYPE_MAP[summon.unitType]?.name ?? summon.unitType, factionName(state.characters[id]?.factionId ?? null),
                cityLabel(state.characters[id]?.cityId ?? null), `${summon.hp}/${summon.maxHp}`, `${summon.leadership}`, `${summon.strength}`, `${summon.intelligence}`,
              ]
            }),
          ])
        },
      },
      {
        name: 'show', summary: '召喚ユニットの詳細', args: [summonArg],
        run: ([id], { store }) => summonLines(store.getState(), id),
      },
      {
        name: 'hp', summary: '召喚ユニットの HP を決める（0〜最大）', args: [summonArg, { name: 'hp', int: true }],
        run: ([id, hp], { store }) => {
          if (!store.getState().summons[id]) throw new DebugError(`${id} は召喚ユニットではありません`)
          store.update((s) => withSummonHp(s, id, Number(hp)))
          const summon = store.getState().summons[id]
          return `${summon.name} の HP: ${summon.hp}/${summon.maxHp}`
        },
      },
      {
        name: 'name', summary: '召喚ユニットの名前を変える', args: [summonArg, { name: 'name', open: true }],
        run: ([id, name], { store }) => {
          const problem = renameProblem(store.getState(), id, name)
          if (problem) throw new DebugError(problem)
          store.update((s) => renameSummon(s, id, name))
          return `${id} の名前: ${store.getState().summons[id].name}`
        },
      },
    ],
  },
  {
    name: 'mercenary', summary: '傭兵を見る・変える',
    subcommands: [
      {
        name: 'list', summary: '全傭兵の状態・居所または雇い主・兵数',
        run: (_, { store }) => {
          const state = store.getState()
          return table([
            ['id', '傭兵団', '騎士', '状態', '居所', '兵数'],
            ...Object.keys(state.mercenaries).sort().map((id) => mercenaryRow(state, id)),
          ])
        },
      },
      {
        name: 'soldiers', summary: '傭兵の兵数を決める', args: [mercenaryArg, { name: 'soldiers', int: true }],
        run: ([id, soldiers], { store }) => {
          store.update((s) => debugSetMercenarySoldiers(s, id, Number(soldiers)))
          return `${CHARACTER_MAP[id].mercenaryInfo!.name} の兵数: ${store.getState().mercenaries[id].soldiers}`
        },
      },
      {
        name: 'standing', summary: '傭兵業界の友好度を見る・決める', args: [{ name: 'value', int: true, optional: true }, viewedFactionArg],
        run: ([value, ...rest], { store }) => {
          const id = factionOf(rest, 0, store.getState())
          if (value !== undefined) store.update((s) => debugSetStanding(s, id, Number(value)))
          return `${factionName(id)} の友好度: ${store.getState().mercenaryStanding[id] ?? 0}`
        },
      },
    ],
  },
  {
    name: 'wanderer', summary: '放浪の騎士を見る',
    subcommands: [
      {
        name: 'list', summary: '放浪の騎士の居所と怨恨勢力',
        run: (_, { store }) => {
          const state = store.getState()
          const ids = Object.keys(state.characters).sort().filter((id) => state.characters[id].roaming && !isMercenary(id))
          if (ids.length === 0) return '放浪の騎士はいません'
          return table([
            ['id', '騎士', '居所', '怨恨勢力'],
            ...ids.map((id) => [id, CHARACTER_MAP[id]?.name ?? id, roamingLabel(state, id), state.characters[id].grudge ? factionName(state.characters[id].grudge) : 'なし']),
          ])
        },
      },
    ],
  },
  {
    name: 'turn', summary: '手番を進める',
    subcommands: [
      {
        name: 'end', summary: '手番の勢力の戦略フェーズを終える',
        run: (_, { store }) => {
          store.update((s) => endFactionTurn(s))
          const { activeFaction, phase } = store.getState()
          return activeFaction ? `手番: ${factionName(activeFaction)}` : `フェーズ: ${phase}`
        },
      },
    ],
  },
  MERIT_COMMAND,
  {
    name: 'battle', summary: '戦闘を決着させる・記録を見る',
    subcommands: [
      {
        name: 'list', summary: '戦闘の記録（id を付けるとその戦闘の部隊）',
        args: [{ name: 'battle', optional: true, candidates: ({ store }) => store.getState().chronicle.battles.map((b) => ({ value: b.id, label: `${cityLabel(b.cityId)} 第${b.turn}ターン` })) }],
        run: ([id], { store }) => {
          const state = store.getState()
          const { battles } = state.chronicle
          if (battles.length === 0) return '戦闘の記録はありません'
          if (!id) {
            return table([
              ['id', 'ターン', '年月', '都市', '攻撃側', '防衛側', '勝ち', '決まり方', '部隊'],
              ...battles.map((b) => [
                b.id, `${b.turn}`, dateLabel(b.turn), cityLabel(b.cityId), factionName(b.attacker), b.defender ? factionName(b.defender) : '中立',
                `${SIDE_LABELS[b.winner]}${b.cityCaptured ? '（占領）' : ''}`, b.reason ?? '—',
                `${b.units.filter((u) => u.side === 'attacker').length} 対 ${b.units.filter((u) => u.side === 'defender').length}`,
              ]),
            ])
          }
          const battle = battles.find((b) => b.id === id)
          if (!battle) throw new DebugError(`戦闘 ${id} の記録はありません`)
          return [
            ...table([
              ['側', '騎士', '兵種', '兵', '結末', '部隊の勲功', '順位'],
              ...battle.units.map((u) => [
                `${SIDE_LABELS[u.side]}${u.commander ? '（軍団長）' : ''}`,
                u.knightId === null ? '（間接）' : u.name ?? characterOf(state, u.knightId)?.name ?? u.knightId,
                UNIT_TYPE_MAP[u.unitType]?.name ?? u.unitType, `${u.soldiers} → ${u.left}`, `${FATE_LABELS[u.fate]}${u.captured ? '・捕縛' : ''}`,
                ...meritCells(u.merit, u.knightId ? (battle.meritRanks?.indexOf(u.knightId) ?? -1) + 1 : 0),
              ]),
            ]),
            ...(battle.captives ? [`戦闘なしで捕縛: ${knightNames(battle.captives)}`] : []),
          ]
        },
      },
      {
        name: 'win', summary: '勝った側を決めて結果へ（退却・殲滅は無かったものとする）',
        args: [{ name: 'side', candidates: words('attacker', 'defender') }],
        run: ([side], { store, navigator }) => {
          const battleId = store.getState().march?.current?.id
          if (!battleId) throw new DebugError('進行中の戦闘はありません')
          store.update((s) => resolveBattle(s, battleId, side as BattleWinner))
          navigator().goTo('battleResult', { battleId })
        },
      },
    ],
  },
  {
    name: 'dialogue', summary: '会話シーンを見る・再生する',
    subcommands: [
      {
        name: 'list', summary: '会話シーンの一覧（入力と、この状態での既定の入力）',
        run: (_, { store }) => table([
          ['id', '題', '入力', '既定の入力'],
          ...Object.entries(SCENES).map(([id, scene]) => [
            id, scene.script.title, Object.entries(scene.input).map(([name, type]) => `${name}:${type}`).join(' '),
            inputLabel(scene.sample?.(store.getState())),
          ]),
        ]),
      },
      {
        name: 'play', summary: '会話シーンを再生する（省いた入力は既定の値。終わると状態に反映）',
        args: [dialogueArg, { name: '入力=値', optional: true, open: true, rest: true, candidates: dialogueInputs }],
        run: ([id, ...pairs], { store, close }) => {
          if (!isDialogueId(id)) throw new DebugError(`${id} という会話シーンはありません`)
          const input = dialogueInput(id, pairs, store.getState())
          close()
          playDialogue(id, input as never).catch((error: unknown) => console.error(error))
          return `${id} を再生します（${inputLabel(input)}）`
        },
      },
    ],
  },
  {
    name: 'flag', summary: '会話シーンのフラグを見る・変える',
    subcommands: [
      {
        name: 'list', summary: 'フラグの一覧',
        run: (_, { store }) => {
          const { flags } = store.getState()
          const keys = Object.keys(flags).sort()
          return keys.length === 0 ? 'フラグはありません' : table(keys.map((key) => [key, `${flags[key]}`]))
        },
      },
      {
        name: 'set', summary: 'フラグを決める（<シーン id>:<名前> true|false|数）',
        args: [
          { name: 'key', open: true, candidates: ({ store }) => Object.keys(store.getState().flags).sort().map((value) => ({ value })) },
          { name: 'value', candidates: words('true', 'false'), open: true },
        ],
        run: ([key, value], { store }) => {
          store.update((s) => setFlag(s, key, flagValue(value)))
          return `${key}: ${store.getState().flags[key]}`
        },
      },
      {
        name: 'clear', summary: 'フラグを消す（立てる前に戻す）',
        args: [{ name: 'key', candidates: ({ store }) => Object.keys(store.getState().flags).sort().map((value) => ({ value })) }],
        run: ([key], { store }) => {
          store.update((s) => clearFlag(s, key))
          return `${key} を消した`
        },
      },
    ],
  },
  {
    name: 'bgm', summary: 'BGM を調べる',
    subcommands: [
      {
        name: 'reverb', summary: 'BGM のリバーブを入れる・切る（省くといまの状態。切ると原音だけになり音が小さくなる）',
        args: [{ name: 'state', optional: true, candidates: words('on', 'off') }],
        run: ([state]) => {
          if (state !== undefined) {
            if (state !== 'on' && state !== 'off') throw new DebugError(`on か off にしてください: ${state}`)
            setBgmReverb(state === 'on')
          }
          return `BGM のリバーブ: ${bgmReverb() ? 'on' : 'off'}（曲: ${currentBgm() ?? 'なし'}）`
        },
      },
    ],
  },
  {
    name: 'save', summary: 'セーブを見る・書く・読み込む、ファイルに書き出す・ファイルから読み込む',
    subcommands: [
      {
        name: 'list', summary: 'セーブの一覧と使用量',
        run: (_, { storage }) => {
          const saves = listSaves(storage)
          const used = savesSize(storage)
          return [
            ...(saves.length === 0 ? ['セーブはありません'] : table([
              ['スロット', '版', 'ターン', '年月', '勢力', '文字数', '保存した日時'],
              ...saves.map(({ slot, size, meta, problem }) => (meta
                ? [slot, `${meta.version}`, `${meta.turn}`, dateLabel(meta.turn), meta.playerFactions.map((id) => factionName(id)).join('・'), `${size}`, meta.savedAt]
                : [slot, '—', '—', '—', problem ?? '読めません', `${size}`, '—'])),
            ])),
            `使用量: ${used.toLocaleString()} 文字（オートセーブを含む。目安の上限 ${SAVE_CAPACITY.toLocaleString()} の ${(used / SAVE_CAPACITY * 100).toFixed(1)}%）`,
          ]
        },
      },
      {
        name: 'write', summary: 'いまの状態をスロットに書く（手番の条件なし）', args: [slotIdArg],
        run: ([slot], { store, storage }) => {
          const result = writeSave(storage, slot, store.getState())
          if (!result.ok) throw new DebugError(result.problem)
          return `${slot} に保存した（${result.value.size.toLocaleString()} 文字）`
        },
      },
      {
        name: 'load', summary: 'スロットを読み込む（いまの進行は失われる）', args: [slotIdArg],
        run: ([slot], { store, storage }) => {
          const result = readSave(storage, slot)
          if (!result.ok) throw new DebugError(result.problem)
          store.load(result.value.state)
          return `${slot} を読み込んだ（第${result.value.state.turn}ターン）`
        },
      },
      {
        name: 'delete', summary: 'スロットのセーブを消す', args: [slotIdArg],
        run: ([slot], { storage }) => {
          deleteSave(storage, slot)
          return `${slot} を消した`
        },
      },
      {
        name: 'export', summary: 'いまの状態をファイルに書き出す（圧縮しない JSON。テスト用のセーブにもなる）',
        run: (_, { store, files }) => {
          const state = store.getState()
          const name = saveFileName(state)
          files.write(name, exportSave(state))
          return `${name} に書き出した`
        },
      },
      {
        name: 'import', summary: 'ファイルから読み込む（いまの進行は失われる）',
        run: (_, { store, files, print }) => {
          void files.pick().then((text) => {
            if (text === null) return print(['ファイルは選ばれなかった'])
            const result = loadSave(text)
            if (!result.ok) return print([`ファイルを読み込めません。${result.problem}`], true)
            store.load(result.value.state)
            print([`ファイルを読み込んだ（第${result.value.state.turn}ターン）`])
          })
          return 'ファイルを選ぶと読み込む'
        },
      },
      {
        name: 'size', summary: 'いまの状態の大きさ（そのまま・圧縮して）と、フィールドごとの内訳',
        run: (_, { store }) => {
          const state = store.getState()
          const row = (label: string, value: unknown) => {
            const json = JSON.stringify(value) ?? ''
            return [label, json.length.toLocaleString(), pack(json).length.toLocaleString()]
          }
          const { chronicle, ...core } = state
          const fields = Object.entries(state).map(([key, value]) => row(key, value)).sort((a, b) => Number(b[1].replaceAll(',', '')) - Number(a[1].replaceAll(',', '')))
          return table([
            ['', 'そのまま', '圧縮して'],
            row('全体', state), row('いまの状態（記録の他）', core), row('記録（chronicle）', chronicle),
            ['—', '', ''],
            ...fields.slice(0, 8),
          ])
        },
      },
    ],
  },
  {
    name: 'game', summary: 'ゲームを始め直す',
    subcommands: [
      {
        name: 'new', summary: '1 ターン目から始める（いまの進行は失われる。勢力を省くといまのプレイヤーの勢力）',
        args: [{ ...factionArg, optional: true, rest: true }],
        run: (factions, { store }) => {
          const players = factions.length > 0 ? factions : store.getState().playerFactions
          store.load(createInitialState(players))
          return `1 ターン目から始めた（${players.map((id) => factionName(id)).join('・') || 'プレイヤーなし'}）`
        },
      },
    ],
  },
  {
    name: 'scene', summary: 'シーンを移る', args: [{ name: 'scene', candidates: words('title', 'strategy') }],
    run: ([scene], { navigator }) => navigator().goTo(scene as 'title' | 'strategy'),
  },
  {
    name: 'state', summary: 'ゲームの状態を JSON で見る（例: state cities.P012.assignments）',
    args: [{ name: 'path', optional: true, open: true, candidates: statePaths }],
    run: ([path = ''], { store }) => {
      const value = valueAt(store.getState(), path.split('.'))
      if (value === undefined) throw new DebugError(`${path} はありません`)
      return JSON.stringify(value, null, 2).split('\n')
    },
  },
]
