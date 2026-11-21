import { useEffect, useRef, useState } from 'react'
import iconArrowDown from '../../assets/ui/icons/icon-arrow-down.webp'
import iconArrowUp from '../../assets/ui/icons/icon-arrow-up.webp'
import type { StatChangeView } from '../../screens/types'
import './GrowthPlay.css'

/**
 * Playing out how numbers changed since the last turn (前ターンの変化): the numbers grow or fall from where they were
 * to where they are, marked ▲8 / ▼3, those that moved lighting up; and the change broken down for a tooltip.
 * Shared by the domestic screen, the city window and the faction bar
 */

/** A beat for the screen to open, then the numbers moving */
export const GROWTH_DELAY = 350
export const GROWTH_DURATION = 1200

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Plays the changes each time `play` turns true (as first drawn too): `progress` goes 0 → 1 easing out while they play,
 * and is 1 otherwise. `onPlayed` is called as they start (so the host can stop asking), also with motion reduced, when
 * nothing moves
 */
export function useGrowthPlay(play: boolean, onPlayed?: () => void): { playing: boolean; progress: number } {
  const [asked, setAsked] = useState(false)
  const [run, setRun] = useState(0)
  const [progress, setProgress] = useState(1)
  // Started as `play` turns true, before the numbers are drawn where they are
  if (play !== asked) {
    setAsked(play)
    if (play && !reducedMotion()) {
      setRun(count => count + 1)
      setProgress(0)
    }
  }
  const onPlayedRef = useRef(onPlayed)
  useEffect(() => {
    onPlayedRef.current = onPlayed
  })
  useEffect(() => {
    if (asked) onPlayedRef.current?.()
  }, [asked])
  useEffect(() => {
    if (run === 0) return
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
  }, [run])
  return { playing: progress < 1, progress }
}

/** Where a number is in the play: from value - delta to value */
export const playedValue = (value: number, change: StatChangeView | undefined, progress: number) =>
  change && progress < 1 ? Math.round(value - change.delta * (1 - progress)) : value

/** e.g. +8, -5, ±0 */
export const signedChange = (value: number) => (value === 0 ? '±0' : `${value > 0 ? '+' : ''}${value.toLocaleString()}`)

const deltaTone = (delta: number) => (delta > 0 ? 'is-up' : 'is-down')

/** The class lighting up what moved while the changes play ('' when nothing does) */
export const growthGlow = (change: StatChangeView | undefined, playing: boolean) =>
  playing && change && change.delta !== 0 ? `norden-growth-glow ${deltaTone(change.delta)}` : ''

export interface DeltaMarkProps {
  change?: StatChangeView
  /** The changes are playing: it pops in */
  playing: boolean
  /** Shown only while the changes play, fading out at the end (where there is no room to keep it) */
  transient?: boolean
}

/** ▲8 / ▼3 beside a number that changed since the last turn (nothing for none) */
export function DeltaMark({ change, playing, transient = false }: DeltaMarkProps) {
  if (!change || change.delta === 0 || (transient && !playing)) return null
  const up = change.delta > 0
  return (
    <span className={`norden-growth-delta ${deltaTone(change.delta)} ${playing ? (transient ? 'is-passing' : 'is-played') : ''}`}
      aria-label={`前ターンから ${signedChange(change.delta)}`}>
      <img className="norden-growth-delta-icon" src={up ? iconArrowUp : iconArrowDown} alt="" />
      {Math.abs(change.delta).toLocaleString()}
    </span>
  )
}

/** The change in words, for a screen reader: 前ターンの変化 +8（担当官（金 120） 基礎 +4、…） */
export const changeText = (change: StatChangeView) => `前ターンの変化 ${signedChange(change.delta)}${
  change.parts?.length ? `（${change.parts.map(part => `${part.label} ${part.value}`).join('、')}）` : ''}`

/** The change since the last turn and what made it up, at the end of a tooltip */
export function ChangeTip({ change }: { change: StatChangeView }) {
  return (
    <div className="norden-growth-tip">
      <strong>
        前ターンの変化
        <b className={change.delta === 0 ? '' : deltaTone(change.delta)}>{signedChange(change.delta)}</b>
      </strong>
      {change.parts && change.parts.length > 0 && (
        <ul>
          {change.parts.map(part => <li key={part.label}><span>{part.label}</span><b>{part.value}</b></li>)}
        </ul>
      )}
    </div>
  )
}

/**
 * A tooltip's content with the change at the end: `title` alone when nothing changed is known (a string, which the
 * tooltip also gives a screen reader), and `description` for the element to carry when the content is not a string
 */
export function withChangeTip(title: string | undefined, change: StatChangeView | undefined) {
  if (!change) return { content: title, description: undefined }
  return {
    content: <>
      {title && <p className="norden-growth-tip-title">{title}</p>}
      <ChangeTip change={change} />
    </>,
    description: [title, changeText(change)].filter(Boolean).join('\n'),
  }
}
