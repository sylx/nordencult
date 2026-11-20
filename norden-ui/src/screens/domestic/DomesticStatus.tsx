import { useEffect, useId, useRef, useState } from 'react'
import StatBar from '../../components/parts/StatBar'
import Tooltip from '../../components/parts/Tooltip'
import iconAgriculture from '../../assets/ui/icons/icon-agriculture.svg'
import iconCommerce from '../../assets/ui/icons/icon-commerce.webp'
import iconProduction from '../../assets/ui/icons/icon-production.webp'
import iconMorale from '../../assets/ui/icons/icon-military.webp'
import iconRecruit from '../../assets/ui/icons/icon_people.webp'
import type { CityStatView, DomesticChangesView, PopulationGrowthView, StatChangeView } from '../types'

export interface DomesticStatusProps {
  /** 商業・生産・練度・新兵の練度 and the like, with the boosts stacked on their bars */
  stats: readonly CityStatView[]
  population?: number
  /** The population's growth next turn and the turns until the next tier, shown under it */
  populationGrowth?: PopulationGrowthView
  /** The city's tier, used to name its scale when it is the top one (no next tier in populationGrowth) */
  tier?: number
  supplies?: number
  troops?: number
  gold?: number
  /** How the population, supplies and soldiers changed since the last turn (the bars' changes are in `stats`) */
  changes?: DomesticChangesView
  /**
   * Play the changes since the last turn out as the screen opens: the numbers and bars grow (or fall) from where
   * they were to where they are, and their ▲▼ appear. Read once, as the status is first drawn; otherwise the ▲▼ only
   */
  playGrowth?: boolean
  /** The changes were played out (once, as they start) */
  onGrowthPlayed?: () => void
}

const statKinds = { 農業: 'agriculture', 商業: 'commerce', 生産: 'production', 練度: 'morale', 新兵の練度: 'morale' } as const
const statIcons = { agriculture: iconAgriculture, commerce: iconCommerce, production: iconProduction, morale: iconMorale }

/** Pictures for labels sharing a kind with another (新兵の練度 beside 練度) */
const labelIcons: Readonly<Record<string, string>> = { 新兵の練度: iconRecruit }

const statKind = (stat: CityStatView) => stat.kind ?? statKinds[stat.label as keyof typeof statKinds] ?? 'commerce'
const signed = (value: number) => `${value >= 0 ? '+' : ''}${value.toLocaleString()}`

const scaleLabels: Readonly<Record<number, string>> = { 1: '小さな町', 2: '大きな街', 3: '大都市' }

/** The play of the changes: a beat for the window to open, then the numbers moving */
const GROWTH_DELAY = 350
const GROWTH_DURATION = 1200

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Whether the changes play (read as first drawn), and how far: 0 → 1 easing out while they do, 1 throughout when not */
function useGrowthProgress(play: boolean, onPlayed?: () => void): { played: boolean; progress: number } {
  // `play` is read once, as first drawn
  const [asked] = useState(play)
  const [played] = useState(() => asked && !reducedMotion())
  const [progress, setProgress] = useState(played ? 0 : 1)
  const onPlayedRef = useRef(onPlayed)
  useEffect(() => {
    onPlayedRef.current = onPlayed
  })
  useEffect(() => {
    if (asked) onPlayedRef.current?.()
  }, [asked])
  useEffect(() => {
    if (!played) return
    let frame = 0
    let start: number | undefined
    const tick = (now: number) => {
      start ??= now
      const t = Math.min(1, Math.max(0, (now - start - GROWTH_DELAY) / GROWTH_DURATION))
      setProgress(1 - (1 - t) ** 3)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [played])
  return { played, progress }
}

/** Where a number is in the play: from value - delta to value */
const playedValue = (value: number, change: StatChangeView | undefined, progress: number) =>
  change && progress < 1 ? Math.round(value - change.delta * (1 - progress)) : value

const deltaTone = (delta: number) => (delta > 0 ? 'is-up' : 'is-down')

/** ▲8 / ▼3 beside a number that changed since the last turn (nothing for none); popping in as the changes play */
function DeltaMark({ change, played }: { change?: StatChangeView; played: boolean }) {
  if (!change || change.delta === 0) return null
  return (
    <span className={`norden-domestic-delta ${deltaTone(change.delta)} ${played ? 'is-played' : ''}`}
      aria-label={`前ターンから ${signed(change.delta)}`}>
      {change.delta > 0 ? '▲' : '▼'}{Math.abs(change.delta).toLocaleString()}
    </span>
  )
}

/** The change in words, for a screen reader: 前ターンの変化 +8（担当官（金 120） 基礎 +4、…） */
const changeText = (change: StatChangeView) => `前ターンの変化 ${change.delta === 0 ? '±0' : signed(change.delta)}${
  change.parts?.length ? `（${change.parts.map(part => `${part.label} ${part.value}`).join('、')}）` : ''}`

/** The change since the last turn and what made it up, at the end of a tooltip */
function ChangeTip({ change }: { change: StatChangeView }) {
  return (
    <div className="norden-domestic-change-tip">
      <strong>
        前ターンの変化
        <b className={change.delta === 0 ? '' : deltaTone(change.delta)}>{change.delta === 0 ? '±0' : signed(change.delta)}</b>
      </strong>
      {change.parts && change.parts.length > 0 && (
        <ul className="norden-domestic-stat-tip-rows">
          {change.parts.map(part => <li key={part.label}><span>{part.label}</span><b>{part.value}</b></li>)}
        </ul>
      )}
    </div>
  )
}

/** e.g. +280/ターン and 大都市 まで 約12ターン (or 大都市（最大）) */
function growthNotes(growth: PopulationGrowthView, tier?: number): string[] {
  const next = growth.nextTier
  const scale = next ? scaleLabels[next.tier] : tier !== undefined ? scaleLabels[tier] : undefined
  const toNext = scale && (next
    ? `${scale} まで ${next.turns === null ? '伸びなし' : `約${next.turns.toLocaleString()}ターン`}`
    : `${scale}（最大）`)
  return [`${signed(growth.perTurn)}/ターン`, ...(toNext ? [toNext] : [])]
}

/**
 * The city as it stands, at the top of the domestic screen: its stats as bars with the
 * buildings' (and other) boosts stacked on the base, each broken down in a tooltip on hover
 * or click, and its population (with its growth and the turns until the next tier), soldiers, supplies and gold in
 * large figures. What changed since the last turn is marked ▲▼ (broken down in the tooltips), and played out when asked
 */
export default function DomesticStatus({
  stats, population, populationGrowth, tier, supplies, troops, gold, changes = {}, playGrowth = false, onGrowthPlayed,
}: DomesticStatusProps) {
  const id = useId()
  const ref = useRef<HTMLElement>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const { played, progress } = useGrowthProgress(playGrowth, onGrowthPlayed)

  // A pinned tooltip closes on a click elsewhere or Escape
  useEffect(() => {
    if (!pinned) return
    const onPointerDown = (event: PointerEvent) => {
      const item = event.target instanceof Element ? event.target.closest('[data-stat]') : null
      if (!item || !ref.current?.contains(item) || item.getAttribute('data-stat') !== pinned) setPinned(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPinned(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [pinned])

  const figures: { label: string; value?: number; notes?: string[]; title?: string; change?: StatChangeView }[] = [
    {
      label: '人口',
      value: population,
      notes: populationGrowth && growthNotes(populationGrowth, tier),
      title: populationGrowth?.details && ['次のターンの人口の伸び（見込み）', ...populationGrowth.details].join('\n'),
      change: changes.population,
    },
    { label: '兵力', value: troops, change: changes.troops },
    { label: '備蓄物資', value: supplies, change: changes.supplies },
    { label: '金', value: gold },
  ]
  const shown = figures.filter((figure): figure is typeof figure & { value: number } => figure.value !== undefined)

  return (
    <section ref={ref} className="norden-domestic-status" aria-label="都市の現状">
      {stats.length > 0 && (
        <ul className="norden-domestic-stats">
          {stats.map((stat, index) => {
            const boosts = (stat.boosts ?? []).filter(boost => boost.value !== 0)
            const base = stat.base ?? stat.value - boosts.reduce((sum, boost) => sum + boost.value, 0)
            const buildingBoost = boosts.filter(boost => boost.source === 'building').reduce((sum, boost) => sum + boost.value, 0)
            const isPinned = pinned === stat.label
            const tipId = `${id}-tip-${index}`
            const breakdown = <>
              <strong className="norden-domestic-stat-tip-title">
                {stat.label} <b>{stat.value.toLocaleString()}</b>
                <span> / {stat.max.toLocaleString()}</span>
              </strong>
              {stat.boosts && <ul className="norden-domestic-stat-tip-rows">
                <li>
                  <span>基礎</span>
                  <b>{base.toLocaleString()}</b>
                </li>
                {boosts.map(boost => (
                  <li key={boost.label} className={boost.source === 'building' ? 'is-building' : ''}>
                    <span>{boost.label}</span>
                    <b>{signed(boost.value)}</b>
                    {boost.details && boost.details.length > 0 && (
                      <ul className="norden-domestic-stat-tip-details">
                        {boost.details.map(detail => <li key={detail}>{detail}</li>)}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>}
              {stat.boosts && boosts.length === 0 && <p className="norden-domestic-stat-tip-none">ブーストはありません</p>}
              {stat.notes && stat.notes.length > 0 && (
                <ul className="norden-domestic-stat-tip-notes">
                  {stat.notes.map(note => <li key={note}>{note}</li>)}
                </ul>
              )}
              {stat.change && <ChangeTip change={stat.change} />}
            </>
            const shownValue = playedValue(stat.value, stat.change, progress)
            const lit = played && stat.change && stat.change.delta !== 0 ? `is-played ${deltaTone(stat.change.delta)}` : ''
            return (
              <Tooltip key={stat.label} content={breakdown} open={isPinned} delay={0} id={tipId} className="norden-domestic-stat-tip">
                <li data-stat={stat.label} className={`norden-domestic-stat ${lit}`}>
                  <span className="norden-domestic-stat-label">
                    <img src={labelIcons[stat.label] ?? statIcons[statKind(stat)]} alt="" />
                    {stat.label}
                  </span>
                  <button
                    type="button"
                    className="norden-domestic-stat-bar"
                    aria-label={`${stat.label}の内訳`}
                    aria-expanded={isPinned}
                    aria-describedby={isPinned ? tipId : undefined}
                    onClick={() => setPinned(current => (current === stat.label ? null : stat.label))}
                  >
                    <StatBar
                      label={stat.label}
                      value={shownValue}
                      max={stat.max}
                      tone={statKind(stat)}
                      segments={boosts.map(boost => ({ value: boost.value, kind: boost.source === 'building' ? 'building' : 'other' }))}
                    />
                  </button>
                  <span className="norden-domestic-stat-delta"><DeltaMark change={stat.change} played={played} /></span>
                  {/* Stats without boosts (e.g. 練度, which grows by training) leave the column empty */}
                  <span className={`norden-domestic-stat-boost ${buildingBoost ? '' : 'is-none'}`}>
                    {stat.boosts && `施設 ${signed(buildingBoost)}`}
                  </span>
                </li>
              </Tooltip>
            )
          })}
        </ul>
      )}

      {shown.length > 0 && (
        <dl className="norden-domestic-figures">
          {shown.map(figure => (
            <Tooltip key={figure.label} content={(figure.title || figure.change) && <>
              {figure.title && <p className="norden-domestic-figure-tip">{figure.title}</p>}
              {figure.change && <ChangeTip change={figure.change} />}
            </>}>
              <div className={played && figure.change && figure.change.delta !== 0 ? `is-played ${deltaTone(figure.change.delta)}` : ''}
                aria-description={[figure.title, figure.change && changeText(figure.change)].filter(Boolean).join('\n') || undefined}>
                <dt>{figure.label}<DeltaMark change={figure.change} played={played} /></dt>
                <dd>{playedValue(figure.value, figure.change, progress).toLocaleString()}</dd>
                {figure.notes?.map(note => <dd key={note} className="norden-domestic-figure-note">{note}</dd>)}
              </div>
            </Tooltip>
          ))}
        </dl>
      )}
    </section>
  )
}
