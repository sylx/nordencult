import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import WindowFrame from '../../components/window/WindowFrame'
import KnightCard from '../../components/parts/KnightCard'
import ChoiceGroup from '../../components/parts/ChoiceGroup'
import QuantityInput from '../../components/parts/QuantityInput'
import FactionMark from '../../components/parts/FactionMark'
import Button from '../../components/parts/Button'
import SectionFrame from '../../components/parts/SectionFrame'
import StatBar from '../../components/parts/StatBar'
import type { CityView, KnightView, UnitTypeView } from '../types'
import '../screens.css'
import './InvasionScreen.css'

/** One unit of the army: the knight leading it (null: led indirectly by the commander), its unit type and soldiers */
export interface InvasionAssignment {
  knightId: string | null
  unitType: string
  soldiers: number
}

/** The army: the knight who leads it and its units, the commander's first */
export interface InvasionDraft {
  commander: string | null
  units: readonly InvasionAssignment[]
}

/** invasion: an army setting out from `from` to invade `to`; defense: the army defending `to` against the invaders from `from` */
export type InvasionScreenMode = 'invasion' | 'defense'

export interface InvasionScreenProps {
  /** Omitted: invasion */
  mode?: InvasionScreenMode
  from: CityView
  to: CityView
  /** Knights defending the target */
  defenders?: number
  /** Knights in the starting city (defense: in `to`). Those with `unavailableReason` are shown but cannot be picked */
  knights: readonly KnightView[]
  unitTypes: readonly UnitTypeView[]
  /** Unit types of the units the commander leads indirectly when knights run short. Omitted: none can be formed */
  indirectUnitTypes?: readonly string[]
  /** Most units of an army, the indirect ones included */
  maxUnits?: number
  /** Soldiers available in the starting city (defense: in `to`), shared by the whole army */
  soldierPool: number
  /** Most soldiers of each unit, the indirect ones included. Omitted: soldierPool */
  maxSoldiers?: number
  /** Morale of the starting city's soldiers (0..100), which every unit has. Omitted: not shown */
  morale?: number
  /**
   * Supplies available in the starting city, which the army takes as it sets out (`armySupplies`): what it needs and
   * what the city keeps are shown, and an army needing more is not confirmed. Omitted: supplies are not shown (defense)
   */
  supplyPool?: number
  /** The host's supplies the army takes (e.g. by unit type; a mercenary's none). Omitted: none */
  armySupplies?: (units: readonly InvasionAssignment[]) => number
  /** The host's basic attack and defense of a unit led by its knight (or indirectly by `commander`). Omitted: not shown */
  unitPower?: (unit: InvasionAssignment, commander: string) => { attack: number; defense: number }
  /** Soldiers step of the sliders */
  soldierStep?: number
  /** The host's rules. Return why the army cannot be ordered, or null */
  validate?: (draft: InvasionDraft) => string | null
  onConfirm: (draft: InvasionDraft) => void
  /** やめる, or the window's close control. Omitted: neither (the army must be formed) */
  onCancel?: () => void
  confirmLabel?: string
  children?: ReactNode
}

const MODE_LABELS: Readonly<Record<InvasionScreenMode, {
  title: (to: string) => string; knights: string; leads: string; confirm: string; stays: (city: string) => string
}>> = {
  invasion: { title: to => `${to}への侵攻`, knights: '出撃する騎士', leads: 'この侵攻', confirm: '予約', stays: city => `${city}に残る兵` },
  defense: { title: to => `${to}の防衛`, knights: '防衛する騎士', leads: 'この防衛', confirm: '防衛する', stays: city => `${city}で控える兵` },
}

/** A unit and its React key (the knight's id, or a serial for the indirect ones) */
type Slot = InvasionAssignment & { key: string }

const total = (units: readonly InvasionAssignment[]) => units.reduce((sum, item) => sum + item.soldiers, 0)

/** The pool shared out evenly in steps, cap at most in each unit; the steps left over go to the first units */
function evenShares(count: number, pool: number, cap: number, step: number): number[] {
  const steps = Math.min(Math.floor(pool / step), Math.floor(cap / step) * count)
  const base = Math.floor(steps / count)
  return Array.from({ length: count }, (_, index) => (base + (index < steps % count ? 1 : 0)) * step)
}

/**
 * A unit of soldiers of its own: a mercenary's company, or a summoned unit (its HP). Its unit type and soldiers are fixed,
 * not taken from the pool, and it cannot lead the army. undefined: anyone else
 */
function ownUnit(knight: KnightView | undefined): { soldiers: number; max: number; morale?: number; label: string } | undefined {
  if (knight?.mercenary) {
    return { soldiers: knight.mercenary.soldiers, max: knight.mercenary.maxSoldiers, morale: knight.mercenary.morale, label: '傭兵' }
  }
  if (knight?.summon) return { soldiers: knight.summon.hp, max: knight.summon.maxHp, morale: knight.summon.morale, label: '召喚ユニット' }
  return undefined
}

/** The problem of the army that the screen itself knows about */
function draftProblem(units: readonly InvasionAssignment[]) {
  if (units.length === 0) return '軍団長を選んでください'
  if (units.some(item => item.soldiers <= 0)) return '兵数が0の部隊があります'
  return null
}

/**
 * Invasion screen, one window of three sections side by side: the knights to pick, the army being formed and the picture of its units.
 * Pick the commander first, then the other knights, and each unit's type and soldiers.
 * The commander can be changed to another knight of the army, except when a knight who must lead (commandRank) is in it.
 * While there is room, the commander can also lead units without a knight (indirectUnitTypes).
 * A mercenary (KnightView.mercenary) or a summoned unit (KnightView.summon, its HP) joins with their own soldiers and
 * unit type, which the screen does not change and does not count against the soldier pool, and cannot be the commander.
 * Any unit can be taken off, the commander's too (the next knight who can lead takes over, or the army is gone).
 * With supplyPool, the supplies the army takes (armySupplies) are shown with those the city keeps.
 */
export default function InvasionScreen({
  from, to, defenders, knights, unitTypes, indirectUnitTypes, maxUnits = 6, soldierPool, maxSoldiers = soldierPool, morale, supplyPool, armySupplies,
  unitPower, soldierStep = 10, validate,
  onConfirm, onCancel, confirmLabel, children, mode = 'invasion',
}: InvasionScreenProps) {
  const labels = MODE_LABELS[mode]
  const [units, setUnits] = useState<readonly Slot[]>([])
  const serial = useRef(0)
  const knightMap = new Map(knights.map(knight => [knight.id, knight]))
  const rankOf = (id: string | null) => (id === null ? 0 : knightMap.get(id)?.commandRank ?? 0)
  const ownOf = (id: string | null) => (id === null ? undefined : ownUnit(knightMap.get(id)))
  /** The soldiers the army takes from the pool: a mercenary's and a summoned unit's are their own */
  const fromPool = (list: readonly InvasionAssignment[]) => total(list.filter(item => !ownOf(item.knightId)))
  const unitTypesOf = (knight: KnightView) =>
    knight.unitTypes ? unitTypes.filter(type => knight.unitTypes!.includes(type.id)) : unitTypes
  const indirectChoices = indirectUnitTypes ? unitTypes.filter(type => indirectUnitTypes.includes(type.id)) : []

  // The commander's unit comes first; there is none without knights
  const commander = units[0] ? knightMap.get(units[0].knightId ?? '') : undefined
  const used = fromPool(units)
  const remaining = Math.max(0, soldierPool - used)
  const full = units.length >= maxUnits
  const draft: InvasionDraft = { commander: commander?.id ?? null, units: units.map(({ key: _, ...unit }) => unit) }
  // Supplies the army takes, and those the city keeps (negative: short)
  const supplies = supplyPool === undefined ? undefined : armySupplies?.(draft.units) ?? 0
  const suppliesKept = supplyPool === undefined || supplies === undefined ? undefined : supplyPool - supplies
  const supplyProblem = suppliesKept !== undefined && suppliesKept < 0 ? `物資が${(-suppliesKept).toLocaleString()}足りません` : null
  const problem = draftProblem(units) ?? supplyProblem ?? validate?.(draft) ?? null

  /** Puts the commander first (a knight of a higher rank takes over) */
  const arrange = (next: readonly Slot[]): readonly Slot[] => {
    const canLead = (item: Slot) => item.knightId !== null && !ownOf(item.knightId)
    const led = next.filter(canLead)
    if (led.length === 0) return []
    const top = led.reduce((best, item) => (rankOf(item.knightId) > rankOf(best.knightId) ? item : best))
    const current = canLead(next[0]!) && rankOf(next[0]!.knightId) >= rankOf(top.knightId) ? next[0]! : top
    return [current, ...next.filter(item => item !== current)]
  }
  const update = (change: (current: readonly Slot[]) => readonly Slot[]) => setUnits(current => arrange(change(current)))

  const add = (knight: KnightView) => update(current => {
    const choices = unitTypesOf(knight)
    const unitType = knight.defaultUnitType && choices.some(type => type.id === knight.defaultUnitType)
      ? knight.defaultUnitType : choices[0]?.id ?? ''
    const soldiers = ownUnit(knight)?.soldiers ?? Math.min(maxSoldiers, Math.max(0, soldierPool - fromPool(current)))
    return [...current, { key: knight.id, knightId: knight.id, unitType, soldiers }]
  })
  const addIndirect = () => update(current => {
    const soldiers = Math.min(maxSoldiers, Math.max(0, soldierPool - fromPool(current)))
    return [...current, { key: `indirect-${serial.current++}`, knightId: null, unitType: indirectChoices[0]?.id ?? '', soldiers }]
  })
  const remove = (key: string) => update(current => current.filter(item => item.key !== key))
  const lead = (key: string) => update(current => [...current.filter(item => item.key === key), ...current.filter(item => item.key !== key)])
  const change = (key: string, patch: Partial<InvasionAssignment>) =>
    update(current => current.map(item => (item.key === key ? { ...item, ...patch } : item)))
  const shareEvenly = () => update(current => {
    const sharing = current.filter(item => !ownOf(item.knightId))
    const shares = evenShares(sharing.length, soldierPool, maxSoldiers, soldierStep)
    return current.map(item => (sharing.includes(item) ? { ...item, soldiers: shares[sharing.indexOf(item)]! } : item))
  })

  const fullReason = `${maxUnits}部隊までです`
  // Only a knight of the commander's rank can take over from them
  const leadReason = commander?.commandRank ? `${commander.name}が出撃するため軍団長は変えられません` : undefined
  // Names of the units: the knight's, or 間接指揮部隊1, 2… in order
  const names = new Map<string, string>()
  let indirectNumber = 0
  for (const item of units) {
    names.set(item.key, item.knightId === null ? `間接指揮部隊${++indirectNumber}` : knightMap.get(item.knightId)?.name ?? item.knightId)
  }

  const pickAction = (knight: KnightView) => {
    const unit = units.find(item => item.knightId === knight.id)
    if (unit) {
      return <>
        <span className="norden-invasion-role">{unit === units[0] ? '軍団長' : '編成中'}</span>
        <Button size="small" aria-label={`${knight.name}を外す`} onClick={() => remove(unit.key)}>外す</Button>
      </>
    }
    if (knight.unavailableReason) return null
    const own = ownUnit(knight)
    if (!commander && own) {
      return <Button size="small" aria-label={`${knight.name}を軍団長にする`} disabled title={`${own.label}は軍団長になれません`}>軍団長にする</Button>
    }
    if (!commander) {
      return <Button size="small" aria-label={`${knight.name}を軍団長にする`} onClick={() => add(knight)}>軍団長にする</Button>
    }
    return <Button size="small" aria-label={`${knight.name}を加える`} disabled={full} title={full ? fullReason : undefined}
      onClick={() => add(knight)}>加える</Button>
  }

  return (
    <div className="norden-screen norden-invasion">
      <WindowFrame className="norden-window-screen norden-invasion-window" title={labels.title(to.name)} onClose={onCancel}>
        <div className="norden-invasion-layout">
          <div className="norden-window-screen-layout">
            <section className="norden-window-section norden-invasion-knights" aria-label={labels.knights}>
              <SectionFrame />
              <header className="norden-window-section-header">
                <h2 className="norden-window-section-title">{labels.knights}</h2>
              </header>
              <p className="norden-invasion-route">
                <span><FactionMark faction={from.faction} emblemOnly /> {from.name}</span>
                <span className="norden-invasion-arrow" aria-label="から">→</span>
                <span><FactionMark faction={to.faction} emblemOnly /> {to.name}</span>
              </p>
              {defenders !== undefined && (
                <p className="norden-invasion-defenders">守備の騎士: {defenders > 0 ? `${defenders}人` : 'なし'}</p>
              )}
              <h3 className="norden-invasion-heading">{commander ? '騎士を加える' : 'まず軍団長を選ぶ'}</h3>
              {knights.length === 0
                ? <p className="norden-window-section-empty">出撃できる騎士がいません。</p>
                : (
                  <ul className="norden-invasion-list norden-window-scroll" aria-label={labels.knights}>
                    {knights.map(knight => (
                      <li key={knight.id}>
                        <KnightCard knight={knight} compact current={units.some(item => item.knightId === knight.id)}
                          className={knight.unavailableReason ? 'is-disabled' : ''}
                          aside={<span className="norden-invasion-pick">
                            <span>{knight.unavailableReason ?? ''}</span>
                            {pickAction(knight)}
                          </span>} />
                      </li>
                    ))}
                  </ul>
                )}
            </section>

            <section className="norden-window-section norden-invasion-army" aria-label="軍団編成">
              <SectionFrame />
              <header className="norden-window-section-header">
                <h2 className="norden-window-section-title">軍団編成</h2>
                {commander && <span className="norden-invasion-army-tools">
                  <span className="norden-window-section-count">部隊 {units.length} / {maxUnits}</span>
                  <Button size="small" onClick={shareEvenly}>兵を均等に分ける</Button>
                </span>}
              </header>
              <div className="norden-invasion-stock">
                {/* The soldiers' city: the starting one (defense: the one defended) */}
                <p className={`norden-invasion-stays ${remaining === 0 ? 'is-empty' : ''}`}>
                  <span className="norden-invasion-stays-label">{labels.stays((mode === 'defense' ? to : from).name)}</span>
                  <b>{remaining.toLocaleString()}</b>
                  <span className="norden-invasion-stays-of">/ {soldierPool.toLocaleString()}</span>
                </p>
                {supplyPool !== undefined && suppliesKept !== undefined && (
                  <p className={`norden-invasion-stays ${suppliesKept <= 0 ? 'is-empty' : ''}`} aria-label={`${from.name}に残る物資`}>
                    <span className="norden-invasion-stays-label">{from.name}に残る物資</span>
                    <b>{suppliesKept < 0 ? `不足 ${(-suppliesKept).toLocaleString()}` : suppliesKept.toLocaleString()}</b>
                    <span className="norden-invasion-stays-of">/ {supplyPool.toLocaleString()}</span>
                  </p>
                )}
              </div>
              {!commander
                ? <p className="norden-window-section-empty norden-invasion-empty">左の一覧から軍団長を選んでください。<br />軍団長が{labels.leads}を率います。</p>
                : <div className="norden-invasion-units norden-window-scroll">
                  {units.map(item => {
                    if (item.knightId === null) {
                      const name = names.get(item.key)!
                      return (
                        <section key={item.key} className="norden-invasion-unit is-indirect" aria-label={name}>
                          <header className="norden-invasion-indirect">
                            <b>{name}</b>
                            <span>軍団長 {commander.name} が率いる</span>
                            <Button size="small" aria-label={`${name}を外す`} onClick={() => remove(item.key)}>外す</Button>
                          </header>
                          <ChoiceGroup label={`${name}の兵科`} value={item.unitType}
                            options={indirectChoices.map(type => ({ value: type.id, label: type.name, icon: type.icon, title: type.description }))}
                            onChange={unitType => change(item.key, { unitType })} />
                          <QuantityInput label={`${name}隊の兵数`} unit="人" step={soldierStep} value={item.soldiers}
                            max={Math.min(maxSoldiers, item.soldiers + remaining)}
                            onChange={soldiers => change(item.key, { soldiers })} />
                        </section>
                      )
                    }
                    const knight = knightMap.get(item.knightId)
                    if (!knight) return null
                    const isCommander = knight === commander
                    const own = ownUnit(knight)
                    return (
                      <section key={item.key} className={`norden-invasion-unit ${isCommander ? 'is-commander' : ''}`} aria-label={`${knight.name}の部隊`}>
                        <KnightCard knight={{ ...knight, subtitle: undefined, stats: undefined }} compact className="norden-invasion-unit-card"
                          aside={isCommander
                            ? <span className="norden-invasion-pick">
                              <span className="norden-invasion-role is-commander">軍団長</span>
                              <Button size="small" aria-label={`${knight.name}の部隊を外す`} onClick={() => remove(item.key)}>外す</Button>
                            </span>
                            : <span className="norden-invasion-pick">
                              {!own && <Button size="small" aria-label={`${knight.name}を軍団長にする`} disabled={Boolean(leadReason)} title={leadReason}
                                onClick={() => lead(item.key)}>軍団長にする</Button>}
                              <Button size="small" aria-label={`${knight.name}の部隊を外す`} onClick={() => remove(item.key)}>外す</Button>
                            </span>} />
                        {own
                          // Their own unit type and soldiers, shown as a unit's are but fixed
                          ? <>
                            <p className="norden-invasion-mercenary" aria-label={`${knight.name}の部隊の内容`}>
                              {unitTypes.find(type => type.id === item.unitType)?.name ?? item.unitType}
                              <small>{own.label}の兵科と{knight.summon ? 'HP' : '兵数'}は変えられません</small>
                            </p>
                            <QuantityInput label={`${knight.name}隊の${knight.summon ? 'HP' : '兵数'}`} unit={knight.summon ? 'HP' : '人'}
                              value={item.soldiers} max={Math.max(item.soldiers, own.max)} disabled onChange={() => {}} />
                          </>
                          : <>
                            <ChoiceGroup label={`${knight.name}の兵科`} value={item.unitType}
                              options={unitTypesOf(knight).map(type => ({ value: type.id, label: type.name, icon: type.icon, title: type.description }))}
                              onChange={unitType => change(item.key, { unitType })} />
                            <QuantityInput label={`${knight.name}隊の兵数`} unit="人" step={soldierStep} value={item.soldiers}
                              max={Math.min(maxSoldiers, item.soldiers + remaining)}
                              onChange={soldiers => change(item.key, { soldiers })} />
                          </>}
                      </section>
                    )
                  })}
                  {indirectChoices.length > 0 && (
                    <Button className="norden-invasion-add-indirect" size="small" disabled={full} title={full ? fullReason : undefined} onClick={addIndirect}>
                      ＋ 間接指揮部隊（{indirectChoices.map(type => type.name).join('・')}）
                    </Button>
                  )}
                </div>}
            </section>

            <section className="norden-window-section norden-invasion-formation-section" aria-label="編成した部隊">
              <SectionFrame />
              <header className="norden-window-section-header">
                <h2 className="norden-window-section-title">編成した部隊</h2>
              </header>
              <ol className="norden-invasion-formation norden-window-scroll" aria-label="編成した部隊">
                {Array.from({ length: maxUnits }, (_, index) => {
                  const item = units[index]
                  if (!item) return <li key={`empty-${index}`} className="norden-invasion-slot is-empty">空き</li>
                  const name = names.get(item.key)!
                  const type = unitTypes.find(unitType => unitType.id === item.unitType)
                  const unitMorale = ownOf(item.knightId)?.morale ?? morale
                  // An indirect unit shows the face of the commander who leads it
                  const leader = item.knightId === null ? commander : knightMap.get(item.knightId)
                  const power = unitPower && commander
                    ? unitPower({ knightId: item.knightId, unitType: item.unitType, soldiers: item.soldiers }, commander.id) : undefined
                  return (
                    <li key={item.key} aria-label={name}
                      className={`norden-invasion-slot ${index === 0 ? 'is-commander' : ''} ${item.knightId === null ? 'is-indirect' : ''}`}>
                      <span className="norden-invasion-slot-art">
                        {type?.image ? <img src={type.image} alt="" /> : type?.icon ?? type?.name.slice(0, 1)}
                        {leader && (
                          <span className="norden-invasion-slot-face">
                            {leader.portraitSrc ? <img src={leader.portraitSrc} alt="" /> : leader.portrait ?? leader.name.slice(0, 1)}
                          </span>
                        )}
                      </span>
                      <span className="norden-invasion-slot-info">
                        <span className="norden-invasion-slot-name">
                          <b>{type?.name ?? item.unitType}</b>
                          {index === 0 && <span className="norden-invasion-role is-commander">軍団長</span>}
                        </span>
                        <span className="norden-invasion-slot-leader">{item.knightId === null ? `間接指揮（${commander?.name}）` : name}</span>
                        <span className="norden-invasion-slot-gauge">
                          <span>兵数</span>
                          <StatBar label={`${name}隊の兵数`} value={item.soldiers}
                            max={maxSoldiers} tone="production" />
                        </span>
                        {unitMorale !== undefined && (
                          <span className="norden-invasion-slot-gauge">
                            <span>士気</span><StatBar label={`${name}の士気`} value={unitMorale} max={100} tone="morale" />
                          </span>
                        )}
                      </span>
                      {power && (
                        <dl className="norden-invasion-slot-power">
                          <div><dt>攻撃</dt><dd>{power.attack}</dd></div>
                          <div><dt>防御</dt><dd>{power.defense}</dd></div>
                        </dl>
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
          </div>

          <footer className="norden-invasion-summary">
            <span className="norden-invasion-total">
              兵数 <b>{used.toLocaleString()}</b> / {soldierPool.toLocaleString()}
            </span>
            {supplyPool !== undefined && supplies !== undefined && (
              <span className={`norden-invasion-total ${supplies > supplyPool ? 'is-short' : ''}`} aria-label="必要な物資">
                必要な物資 <b>{supplies.toLocaleString()}</b> / {supplyPool.toLocaleString()}
              </span>
            )}
            <span className="norden-invasion-problem" role="status">{problem ?? ''}</span>
            {onCancel && <Button variant="quiet" onClick={onCancel}>やめる</Button>}
            <Button variant="primary" disabled={problem !== null} title={problem ?? undefined} onClick={() => onConfirm(draft)}>
              {confirmLabel ?? labels.confirm}
            </Button>
          </footer>
        </div>
      </WindowFrame>
      {children}
    </div>
  )
}
