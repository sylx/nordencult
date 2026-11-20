import { useState, type ReactNode } from 'react'
import { BuildingImage, ConstructionProgress, isRelicWork, workBusyReason, workLabel } from '../../components/parts/BuildingSlots'
import Button from '../../components/parts/Button'
import SectionFrame from '../../components/parts/SectionFrame'
import KnightCard from '../../components/parts/KnightCard'
import BuildingDetailDialog from '../cityCommand/BuildingDetailDialog'
import ConfirmDialog from '../../components/window/ConfirmDialog'
import WindowFrame from '../../components/window/WindowFrame'
import type {
  BuildOptionView, BuildingView, CityStatView, CityView, ConstructionView, DomesticBudgetsView, DomesticChangesView, DomesticFundedRole, DomesticOfficerRole,
  DomesticOfficersView, KnightView, PopulationGrowthView, RelicOptionView,
} from '../types'
import DomesticOfficers, { ABILITY_LABELS, KnightFace, OFFICER_ROLES, OFFICERS_PER_ROLE, knightAbility, roleAptitude, weightsLabel } from './DomesticOfficers'
import DomesticStatus from './DomesticStatus'
import Tooltip from '../../components/parts/Tooltip'
import '../screens.css'
import './DomesticScreen.css'

export interface DomesticScreenProps {
  /** The city whose domestic affairs are managed */
  city: CityView
  /**
   * Buildings the city could start: those without `upgradeFrom` are offered for an empty slot,
   * the others as upgrades of the building they replace. `locked` ones are not shown
   */
  buildOptions?: readonly BuildOptionView[]
  /** Relics the city could repair or produce: listed on their own, from the relic frame beside the building slots */
  relicOptions?: readonly RelicOptionView[]
  /** Faction treasury gold (shown alongside the city's population and stockpiled supplies) */
  gold?: number
  /** The population's growth next turn and the turns until the next tier (a forecast), shown under the population */
  populationGrowth?: PopulationGrowthView
  /** Bars at the top (e.g. 商業・生産・練度・新兵の練度) with the buildings' boosts stacked on them; city.stats when omitted */
  stats?: readonly CityStatView[]
  /** How the population, soldiers and supplies changed since the last turn, and why (the bars' changes are in `stats`) */
  changes?: DomesticChangesView
  /**
   * Play the changes since the last turn out as the screen opens (the numbers grow or fall to where they are now);
   * read once, as the screen is first drawn. Otherwise they are only marked ▲▼
   */
  playGrowth?: boolean
  /** The changes were played out: the host need not play them again (e.g. until the next turn) */
  onGrowthPlayed?: () => void
  /** Start constructing a building in the active empty slot, or an upgrade over the building it replaces */
  onBuild?: (buildingId: string) => void
  /** Start repairing or producing a relic */
  onRelicWork?: (option: RelicOptionView) => void
  /** Demolish a standing building (invoked after the confirmation dialog is accepted) */
  onDemolish?: (buildingId: string) => void
  /** Cancel the current construction (returns half of invested supplies to the city's stored supplies) */
  onCancelConstruction?: () => void
  /** Pause or resume the current construction (when paused, produced supplies go to stored supplies) */
  onPauseConstruction?: (paused: boolean) => void
  /** The city's knights, from whom its lord and officers are chosen; city.knights when omitted */
  knights?: readonly KnightView[]
  /** The knights holding each domestic officer role (up to two each) */
  officers?: DomesticOfficersView
  /** What each role's officers bring, e.g. 商業 +4〜7/ターン or 練度 +15/ターン */
  officerEffects?: Partial<Record<DomesticOfficerRole, string>>
  /** Gold set aside for the 商業・生産・募兵 officers to spend (the slider's most is BUDGET_LIMIT, or what `gold` allows) */
  budgets?: DomesticBudgetsView
  /** Gold a funded role's officers spend in a turn, the least and the most: a budget below the most is marked as short */
  budgetPerTurn?: readonly [number, number]
  /** Set the gold set aside for a funded role (the host moves the difference from or back to the treasury) */
  onChangeBudget?: (role: DomesticFundedRole, amount: number) => void
  /** Make another of the city's knights its lord (the lord holds no officer role, so the host drops them from `officers`) */
  onChangeLord?: (knightId: string) => void
  /** Why the lord cannot be replaced (e.g. the head of the faction is the lord), shown as the tooltip of the disabled 交代 */
  lordFixedReason?: string
  /** Set the knights holding an officer role (the whole list, up to two) */
  onAssignOfficers?: (role: DomesticOfficerRole, knightIds: readonly string[]) => void
  onClose: () => void
  children?: ReactNode
}

/**
 * What the right-hand panel lists: buildings for the empty slot, the relics for the relic frame, the upgrades
 * of a standing building, the knights who could become lord, or those who could hold an officer role
 */
type SidePanel =
  | { kind: 'add' }
  | { kind: 'relic' }
  | { kind: 'upgrade'; building: BuildingView }
  | { kind: 'lord' }
  | { kind: 'officers'; role: DomesticOfficerRole }

const panelKey = (panel: SidePanel) =>
  panel.kind === 'upgrade' ? `upgrade:${panel.building.id}` : panel.kind === 'officers' ? `officers:${panel.role}` : panel.kind

/**
 * Domestic screen: full-screen window with the city's lord (face, and a button to replace them) and its state
 * (stats with their boosts, population, supplies, gold) at the top-left, its building slots (their pictures shown whole)
 * and, past a splitter, the frame of the relic being repaired or produced below, its domestic officers below them, and
 * a panel on the right (350px) of the buildings to add or upgrade to, of the relics to repair or produce, or of the
 * knights to pick as lord or officers; along the bottom, the button back.
 */
export default function DomesticScreen({
  city,
  buildOptions = [],
  relicOptions = [],
  gold,
  populationGrowth,
  stats = city.stats ?? [],
  changes,
  playGrowth,
  onGrowthPlayed,
  onBuild,
  onRelicWork,
  onDemolish,
  onCancelConstruction,
  onPauseConstruction,
  knights = city.knights ?? [],
  officers = {},
  officerEffects,
  budgets,
  budgetPerTurn,
  onChangeBudget,
  onChangeLord,
  lordFixedReason,
  onAssignOfficers,
  onClose,
  children,
}: DomesticScreenProps) {
  const [panel, setPanel] = useState<SidePanel | null>(null)
  const [demolishTarget, setDemolishTarget] = useState<BuildingView | null>(null)
  // A building of the build panel shown in detail (its picture pressed)
  const [detailBuilding, setDetailBuilding] = useState<BuildingView | null>(null)

  const slots = city.buildings?.slots ?? 0
  const built = city.buildings?.built ?? []
  const construction = city.buildings?.construction ?? null
  // Building, repairing and producing share the city's work: a relic's is drawn in the relic frame, never in the slots
  const relicWork = construction && isRelicWork(construction) ? construction : null
  const buildingWork = relicWork ? null : construction
  // An upgrade is built over a standing building and takes no slot of its own
  const upgradingId = buildingWork?.building.upgradeFrom && built.some(building => building.id === buildingWork.building.upgradeFrom)
    ? buildingWork.building.upgradeFrom
    : undefined
  const inSlot = buildingWork && !upgradingId
  const occupiedCount = built.length + (inSlot ? 1 : 0)
  const emptyCount = Math.max(0, slots - occupiedCount)
  const canAdd = !construction && emptyCount > 0
  const cancelRefund = construction ? Math.floor(construction.invested / 2) : 0

  // Locked buildings are never listed, so what the city cannot build yet stays unrevealed
  const visibleOptions = buildOptions.filter(option => !option.locked)
  const addOptions = visibleOptions.filter(option => !option.upgradeFrom)
  const upgradesOf = (buildingId: string) => visibleOptions.filter(option => option.upgradeFrom === buildingId)

  const visibleRelics = relicOptions.filter(option => !option.locked)
  const canStartRelic = !construction && visibleRelics.length > 0
  const showRelicPanel = panel?.kind === 'relic' && canStartRelic
  const upgradeBase = panel?.kind === 'upgrade' && built.some(building => building.id === panel.building.id) ? panel.building : null
  const showBuildPanel = panel?.kind === 'add' ? canAdd : panel?.kind === 'upgrade' && Boolean(upgradeBase) && !construction
  const panelOptions = upgradeBase ? upgradesOf(upgradeBase.id) : addOptions
  const panelTitle = upgradeBase ? `${upgradeBase.name}のアップグレード` : '追加できる施設'

  const togglePanel = (next: SidePanel) => setPanel(current => (current && panelKey(current) === panelKey(next) ? null : next))

  // The lord is matched to their knight by id, or by name when the city gives none
  const lord = city.lord
  const lordKnight = lord && (knights.find(knight => knight.id === lord.id) ?? knights.find(knight => !lord.id && knight.name === lord.name))
  const lordCandidates = knights.filter(knight => knight.id !== lordKnight?.id)
  const lordChangeBlock = lordFixedReason ?? (lordCandidates.length === 0 ? '交代できる騎士がいません' : undefined)
  const showLordPanel = panel?.kind === 'lord'
  const officerSpec = panel?.kind === 'officers' ? OFFICER_ROLES.find(spec => spec.role === panel.role) : undefined
  const roleOf = (knightId: string) => OFFICER_ROLES.find(spec => officers[spec.role]?.includes(knightId))

  const assignOfficer = (role: DomesticOfficerRole, knightId: string, assign: boolean) => {
    const current = officers[role] ?? []
    const next = assign ? [...current.filter(id => id !== knightId), knightId] : current.filter(id => id !== knightId)
    onAssignOfficers?.(role, next.slice(0, OFFICERS_PER_ROLE))
  }

  const renderPanelHeader = (title: string, closeLabel: string, note?: ReactNode) => (
    <header className="norden-domestic-build-header">
      <h3 className="norden-domestic-build-title">
        {title}
        {note && <span className="norden-domestic-build-note">{note}</span>}
      </h3>
      <button
        type="button"
        className="norden-domestic-build-close"
        aria-label={closeLabel}
        onClick={() => setPanel(null)}
      >
        ×
      </button>
    </header>
  )

  // `detail`: the picture opens the building's details (a building's option, not a relic's)
  const renderOption = (option: BuildOptionView, action: string, label: string, onStart: () => void, detail = false) => (
    <li
      key={option.id}
      className={`norden-domestic-build-item ${option.unavailableReason ? 'is-unavailable' : ''}`}
    >
      {detail ? (
        <button type="button" className="norden-domestic-build-image-button" aria-label={`${option.name}の詳細`} onClick={() => setDetailBuilding(option)}>
          <BuildingImage building={option} className="norden-domestic-build-image" />
        </button>
      ) : <BuildingImage building={option} className="norden-domestic-build-image" />}
      <div className="norden-domestic-build-info">
        <div className="norden-domestic-build-heading">
          <strong className="norden-domestic-build-name">{option.name}</strong>
          {option.effects && option.effects.length > 0 && (
            <span className="norden-domestic-build-effects">{option.effects.join('・')}</span>
          )}
        </div>
        {option.description && (
          <p className="norden-domestic-build-desc">{option.description}</p>
        )}
        {option.relicNote && (
          <span className="norden-domestic-build-relic">{option.relicNote}</span>
        )}
        {option.unavailableReason && (
          <span className="norden-domestic-build-reason">{option.unavailableReason}</span>
        )}
      </div>
      {/* The costs and the button below the text, leaving the text the whole width */}
      <div className="norden-domestic-build-footer">
        <div className="norden-domestic-build-costs">
          <span>物資 <b>{option.supplies.toLocaleString()}</b></span>
          <span>金 <b>{option.gold.toLocaleString()}</b></span>
          {option.turns !== undefined && (
            <span>{option.turns === null ? '完成見込みなし' : `約${option.turns}ターン`}</span>
          )}
        </div>
        <Button
          size="small"
          variant="primary"
          disabled={Boolean(option.unavailableReason)}
          title={option.unavailableReason}
          aria-label={label}
          data-sound="develop"
          onClick={() => {
            setPanel(null)
            onStart()
          }}
        >
          {action}
        </Button>
      </div>
    </li>
  )

  const renderConstruction = (current: ConstructionView, upgradedFrom?: BuildingView) => (
    <div className={`norden-domestic-slot is-building ${current.paused ? 'is-paused' : ''}`}>
      <span className="norden-domestic-slot-badge">
        {current.paused ? '中断中' : upgradedFrom ? 'アップグレード中' : `${workLabel(current)}中`}
      </span>
      <BuildingImage building={current.building} className="norden-domestic-slot-image" />
      <div className="norden-domestic-slot-body">
        <span className="norden-domestic-slot-name">{current.building.name}</span>
        {upgradedFrom && <span className="norden-domestic-slot-from">{upgradedFrom.name}から</span>}
        {current.relicNote && <span className="norden-domestic-slot-relic">{current.relicNote}</span>}
        <ConstructionProgress
          invested={current.invested}
          required={current.required}
          turnsLeft={current.paused ? undefined : current.turnsLeft}
        />
        <span className="norden-domestic-slot-note">
          {current.paused
            ? '中断中（生産物資は備蓄へ）'
            : `取消で物資 +${cancelRefund.toLocaleString()} が備蓄へ`}
        </span>
      </div>
      <div className="norden-domestic-slot-actions">
        <Button
          size="small"
          aria-label={`${current.building.name}の${workLabel(current)}を${current.paused ? '再開' : '中断'}`}
          onClick={() => onPauseConstruction?.(!current.paused)}
        >
          {current.paused ? '再開' : '中断'}
        </Button>
        <Button
          size="small"
          aria-label={`${current.building.name}の${workLabel(current)}を取り消す`}
          title={`取り消すと費やした物資の半分（${cancelRefund.toLocaleString()}）が備蓄物資に戻ります${current.kind === 'relicRepair' ? '。遺物は壊れたままボックスに戻ります' : current.relicNote ? '。使っている遺物はボックスに戻ります' : ''}`}
          onClick={() => onCancelConstruction?.()}
        >
          取消
        </Button>
      </div>
    </div>
  )

  return (
    <div className="norden-screen norden-domestic">
      <WindowFrame
        className="norden-window-screen"
        title={`${city.name}の内政`}
        aria-label={`${city.name}の内政`}
        onClose={onClose}
      >
        <div className="norden-domestic-layout">
          <div className="norden-window-screen-layout">
            <div className="norden-domestic-left norden-window-scroll">
              <div className="norden-domestic-status-frame">
                <SectionFrame />
                <div className="norden-domestic-status-row">
                  <section className={`norden-domestic-lord ${showLordPanel ? 'is-selected' : ''}`} aria-label="領主">
                    <span className="norden-domestic-lord-face">
                      <KnightFace
                        knight={lordKnight}
                        fallback={lord?.imageSrc ? <img src={lord.imageSrc} alt="" /> : lord?.image ?? (
                          <span className="norden-knight-initial">{lord?.name.slice(0, 1) ?? '－'}</span>
                        )}
                      />
                    </span>
                    <div className="norden-domestic-lord-info">
                      <span className="norden-domestic-lord-label">領主</span>
                      <strong className="norden-domestic-lord-name">{lord?.name ?? '不在'}</strong>
                      {lordKnight && (
                        <span className="norden-domestic-lord-abilities">
                          {(['politics', 'charm'] as const).map(ability => (
                            <span key={ability}>{ABILITY_LABELS[ability]} <b>{knightAbility(lordKnight, ability) ?? '—'}</b></span>
                          ))}
                        </span>
                      )}
                      <Button
                        size="small"
                        variant="primary"
                        aria-label="領主を交代"
                        aria-pressed={showLordPanel}
                        disabled={Boolean(lordChangeBlock)}
                        title={lordChangeBlock ?? '領地の騎士から新しい領主を選びます'}
                        onClick={() => togglePanel({ kind: 'lord' })}
                      >
                        交代
                      </Button>
                    </div>
                  </section>
                  <DomesticStatus
                    stats={stats}
                    population={city.population}
                    populationGrowth={populationGrowth}
                    tier={city.tier}
                    supplies={city.supplies}
                    troops={city.troops}
                    gold={gold}
                    changes={changes}
                    playGrowth={playGrowth}
                    onGrowthPlayed={onGrowthPlayed}
                  />
                </div>
              </div>

              <section className="norden-window-section" data-testid="domestic-frame" aria-label="都市の施設">
                <SectionFrame />
                <div className="norden-domestic-works">
                  <div className="norden-domestic-works-part">
                    <header className="norden-window-section-header">
                      <h2 className="norden-window-section-title">
                        施設
                        <span className="norden-window-section-count">{built.length} / {slots}</span>
                      </h2>
                    </header>

                    <ul className="norden-domestic-slots" aria-label={`施設スロット ${built.length} / ${slots}`}>
                      {built.slice(0, slots).map(building => {
                        if (buildingWork && building.id === upgradingId) {
                          return (
                            <li key={building.id} className="norden-domestic-slot-item">
                              {renderConstruction(buildingWork, building)}
                            </li>
                          )
                        }
                        const upgrades = upgradesOf(building.id)
                        const isUpgradeSelected = showBuildPanel && upgradeBase?.id === building.id
                        return (
                          <li key={building.id} className="norden-domestic-slot-item">
                            <div className={`norden-domestic-slot is-built ${isUpgradeSelected ? 'is-selected' : ''}`}>
                              <BuildingImage building={building} className="norden-domestic-slot-image" />
                              <div className="norden-domestic-slot-body">
                                <span className="norden-domestic-slot-name">{building.name}</span>
                                {building.effects && building.effects.length > 0 && (
                                  <span className="norden-domestic-slot-effects">{building.effects.join('・')}</span>
                                )}
                              </div>
                              <div className="norden-domestic-slot-actions">
                                {upgrades.length > 0 && (
                                  <Button
                                    size="small"
                                    variant="primary"
                                    aria-label={`${building.name}をアップグレード`}
                                    aria-pressed={isUpgradeSelected}
                                    disabled={Boolean(construction)}
                                    title={construction ? workBusyReason(construction) : `${upgrades.map(option => option.name).join('・')}にアップグレードできます`}
                                    onClick={() => togglePanel({ kind: 'upgrade', building })}
                                  >
                                    アップグレード
                                  </Button>
                                )}
                                <Tooltip content={`${building.name}を取り壊す`}>
                                  <button
                                    type="button"
                                    className="norden-domestic-slot-delete"
                                    aria-label={`${building.name}を削除`}
                                    onClick={() => setDemolishTarget(building)}
                                  >
                                    削除
                                  </button>
                                </Tooltip>
                              </div>
                            </div>
                          </li>
                        )
                      })}

                      {inSlot && built.length < slots && (
                        <li key={`construction-${buildingWork.building.id}`} className="norden-domestic-slot-item">
                          {renderConstruction(buildingWork)}
                        </li>
                      )}

                      {Array.from({ length: emptyCount }, (_, index) => {
                        const isAddableSlot = index === 0 && !construction
                        return (
                          <li key={`empty-${index}`} className="norden-domestic-slot-item">
                            {isAddableSlot ? (
                              <button
                                type="button"
                                className={`norden-domestic-slot is-empty is-addable ${showBuildPanel && !upgradeBase ? 'is-selected' : ''}`}
                                aria-label="施設を追加"
                                aria-pressed={showBuildPanel && !upgradeBase}
                                onClick={() => togglePanel({ kind: 'add' })}
                              >
                                <span className="norden-domestic-slot-plus" aria-hidden="true">+</span>
                                <span className="norden-domestic-slot-add-label">施設を追加</span>
                              </button>
                            ) : (
                              <div className="norden-domestic-slot is-empty" aria-label="空きスロット">
                                <span className="norden-domestic-slot-empty-label">空き</span>
                              </div>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>

                  <div className="norden-domestic-works-splitter" role="separator" aria-orientation="vertical" />

                  <div className="norden-domestic-works-part norden-domestic-relic-frame" role="group" aria-label="遺物の修復枠">
                    <header className="norden-window-section-header">
                      <h2 className="norden-window-section-title">遺物の修復</h2>
                    </header>
                    <div className="norden-domestic-slot-item">
                      {relicWork ? renderConstruction(relicWork) : canStartRelic ? (
                        <button
                          type="button"
                          className={`norden-domestic-slot is-empty is-addable ${showRelicPanel ? 'is-selected' : ''}`}
                          aria-label="遺物を修復・生産"
                          aria-pressed={showRelicPanel}
                          onClick={() => togglePanel({ kind: 'relic' })}
                        >
                          <span className="norden-domestic-slot-plus" aria-hidden="true">+</span>
                          <span className="norden-domestic-slot-add-label">遺物を修復・生産</span>
                        </button>
                      ) : (
                        <div className="norden-domestic-slot is-empty">
                          <span className="norden-domestic-slot-empty-label">
                            {construction ? workBusyReason(construction) : '修復・生産できる遺物はありません'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              <DomesticOfficers
                knights={knights}
                officers={officers}
                effects={officerEffects}
                budgets={budgets}
                budgetPerTurn={budgetPerTurn}
                gold={gold}
                onChangeBudget={onChangeBudget}
                selectedRole={panel?.kind === 'officers' ? panel.role : undefined}
                onSelectRole={role => togglePanel({ kind: 'officers', role })}
                onDismiss={(role, knightId) => assignOfficer(role, knightId, false)}
              />
            </div>

            {showLordPanel && (
              <aside className="norden-window-section norden-domestic-build-panel" aria-label="領主の交代">
                <SectionFrame />
                {renderPanelHeader('領主の交代', '騎士一覧を閉じる')}
                {knights.length === 0 ? (
                  <p className="norden-window-section-empty">領地に騎士がいません。</p>
                ) : (
                  <ul className="norden-domestic-build-list norden-window-scroll norden-domestic-knight-list">
                    {knights.map(knight => {
                      const isLord = knight.id === lordKnight?.id
                      return (
                        <li key={knight.id}>
                          <KnightCard
                            compact
                            current={isLord}
                            className={knight.unavailableReason && !isLord ? 'is-disabled' : ''}
                            knight={{
                              ...knight,
                              stats: (['politics', 'charm'] as const).map(ability => ({
                                label: ABILITY_LABELS[ability],
                                value: knightAbility(knight, ability) ?? '—',
                              })),
                            }}
                            aside={isLord ? <span className="norden-domestic-knight-badge">現領主</span> : (
                              <span className="norden-domestic-knight-pick">
                                {knight.unavailableReason
                                  ? <span>{knight.unavailableReason}</span>
                                  : roleOf(knight.id) && <span>{roleOf(knight.id)!.label}担当官から外れます</span>}
                                <Button
                                  size="small"
                                  variant="primary"
                                  aria-label={`${knight.name}を領主にする`}
                                  disabled={Boolean(knight.unavailableReason)}
                                  onClick={() => {
                                    setPanel(null)
                                    onChangeLord?.(knight.id)
                                  }}
                                >
                                  任命
                                </Button>
                              </span>
                            )}
                          />
                        </li>
                      )
                    })}
                  </ul>
                )}
              </aside>
            )}

            {officerSpec && (() => {
              const assigned = officers[officerSpec.role] ?? []
              const isFull = assigned.length >= OFFICERS_PER_ROLE
              // The ablest first, by the abilities the role weighs
              const candidates = [...knights].sort((a, b) => (roleAptitude(b, officerSpec) ?? -1) - (roleAptitude(a, officerSpec) ?? -1))
              return (
                <aside className="norden-window-section norden-domestic-build-panel" aria-label={`${officerSpec.label}担当官の任命`}>
                  <SectionFrame />
                  {renderPanelHeader(
                    `${officerSpec.label}担当官の任命`,
                    '騎士一覧を閉じる',
                    `${Math.min(assigned.length, OFFICERS_PER_ROLE)} / ${OFFICERS_PER_ROLE}`,
                  )}
                  <p className="norden-domestic-build-desc norden-domestic-panel-desc">
                    {officerSpec.description}（適性は{weightsLabel(officerSpec)}の比。{OFFICERS_PER_ROLE}人までで、2人の適性は合算）
                  </p>
                  {candidates.length === 0 ? (
                    <p className="norden-window-section-empty">領地に騎士がいません。</p>
                  ) : (
                    <ul className="norden-domestic-build-list norden-window-scroll norden-domestic-knight-list">
                      {candidates.map(knight => {
                        const selected = assigned.includes(knight.id)
                        const otherRole = selected ? undefined : roleOf(knight.id)
                        // The lord governs the city and serves as no officer
                        const reason = selected
                          ? undefined
                          : knight.id === lordKnight?.id ? '領主'
                            : otherRole ? `${otherRole.label}担当官`
                              : knight.unavailableReason ?? (isFull ? `${OFFICERS_PER_ROLE}人まで` : undefined)
                        return (
                          <li key={knight.id}>
                            <KnightCard
                              compact
                              knight={{
                                ...knight,
                                stats: [
                                  ...officerSpec.weights.map(([ability]) => ({ label: ABILITY_LABELS[ability], value: knightAbility(knight, ability) ?? '—' })),
                                  { label: '適性', value: roleAptitude(knight, officerSpec) ?? '—' },
                                ],
                              }}
                              selection={{
                                selected,
                                disabled: Boolean(reason),
                                onToggle: () => assignOfficer(officerSpec.role, knight.id, !selected),
                              }}
                              aside={reason && <span className="norden-domestic-knight-reason">{reason}</span>}
                            />
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </aside>
              )
            })()}

            {showBuildPanel && (
              <aside className="norden-window-section norden-domestic-build-panel" aria-label={panelTitle}>
                <SectionFrame />
                {renderPanelHeader(panelTitle, '施設一覧を閉じる')}
                {panelOptions.length === 0 ? (
                  <p className="norden-window-section-empty">{upgradeBase ? 'アップグレード先はありません。' : '追加できる施設はありません。'}</p>
                ) : (
                  <ul className="norden-domestic-build-list norden-window-scroll">
                    {panelOptions.map(option => renderOption(
                      option,
                      upgradeBase ? 'アップグレード' : '建設',
                      upgradeBase ? `${option.name}にアップグレード` : `${option.name}を建設`,
                      () => onBuild?.(option.id),
                      true,
                    ))}
                  </ul>
                )}
              </aside>
            )}

            {showRelicPanel && (
              <aside className="norden-window-section norden-domestic-build-panel" aria-label="修復・生産できる遺物">
                <SectionFrame />
                {renderPanelHeader('修復・生産できる遺物', '遺物一覧を閉じる')}
                <ul className="norden-domestic-build-list norden-window-scroll">
                  {visibleRelics.map(relic => {
                    const action = relic.kind === 'relicRepair' ? '修復' : '生産'
                    return renderOption(relic, action, `${relic.name}を${action}`, () => onRelicWork?.(relic))
                  })}
                </ul>
              </aside>
            )}
          </div>

          <footer className="norden-domestic-footer">
            <Button className="norden-domestic-back" onClick={onClose}>戻る</Button>
          </footer>
        </div>
      </WindowFrame>

      {detailBuilding && <BuildingDetailDialog building={detailBuilding} onClose={() => setDetailBuilding(null)} />}

      {demolishTarget && (
        <ConfirmDialog
          title="施設の取り壊し"
          message={`「${demolishTarget.name}」を取り壊しますか？`}
          confirmLabel="取り壊す"
          cancelLabel="やめる"
          onConfirm={() => {
            const targetId = demolishTarget.id
            setDemolishTarget(null)
            onDemolish?.(targetId)
          }}
          onCancel={() => setDemolishTarget(null)}
        />
      )}

      {children}
    </div>
  )
}
