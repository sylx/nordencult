import { useState, type ReactNode } from 'react'
import Button from '../../components/parts/Button'
import Card from '../../components/parts/Card'
import { KnightStats } from '../../components/parts/KnightCard'
import SectionFrame from '../../components/parts/SectionFrame'
import KnightPicker from '../../components/picker/KnightPicker'
import PickerDialog from '../../components/picker/PickerDialog'
import ConfirmDialog from '../../components/window/ConfirmDialog'
import WindowFrame from '../../components/window/WindowFrame'
import { KnightFace, knightAbilityStats } from '../domestic/DomesticOfficers'
import type { PersuaderView, PrisonerActionView, PrisonerView } from '../types'
import '../screens.css'
import './PrisonerScreen.css'

export interface PrisonerScreenProps {
  /** The name of the city it is opened on: its prisoners are shown */
  cityName: string
  prisoners: readonly PrisonerView[]
  /** The knights of the city who may persuade a prisoner (説得役), those who cannot with why */
  persuaders: (prisonerId: string) => readonly PersuaderView[]
  /** Orders a release, carried out as the progress phase starts */
  onRelease: (prisonerId: string) => void
  /** Orders a persuasion by the knight chosen, carried out as the progress phase starts */
  onPersuade: (prisonerId: string, persuaderId: string) => void
  /** Orders an execution, carried out as the progress phase starts (invoked after the confirmation dialog is accepted) */
  onExecute: (prisonerId: string) => void
  /** Takes back the release, the persuasion or the execution ordered for them */
  onCancelOrder: (prisonerId: string) => void
  onClose: () => void
  children?: ReactNode
}

const ACTION_LABELS: Readonly<Record<PrisonerActionView, string>> = { release: '解放', persuade: '登用', execute: '処断' }
const ACTIONS: readonly PrisonerActionView[] = ['release', 'persuade', 'execute']

function orderLabel(order: NonNullable<PrisonerView['order']>) {
  return order.kind === 'persuade' ? `登用（予約: 説得役 ${order.persuader}）` : `${ACTION_LABELS[order.kind]}（予約）`
}

/**
 * A prisoner on a large parchment card: their figure, name and abilities, personality, the faction they served (or
 * 滅亡) and how long they have been held; at the bottom what was ordered for them (with 取り消す), or 解放・登用・処断
 * (those that cannot be done greyed out, with why)
 */
function PrisonerCard({ prisoner, onAction, onCancel }: {
  prisoner: PrisonerView
  onAction: (action: PrisonerActionView) => void
  onCancel: () => void
}) {
  const { knight, formerFaction, fallen, rulerTitle, months, personality = [], order, unavailable = {} } = prisoner
  const figure = knight.imageSrc ? <img src={knight.imageSrc} alt="" /> : knight.image
  const reasons = ACTIONS.flatMap(action => (unavailable[action] ? [[action, unavailable[action]] as const] : []))
  return (
    <Card as="article" className={`norden-prisoner-card ${order ? 'is-ordered' : ''}`} aria-label={knight.name}>
      {figure
        ? <div className="norden-prisoner-figure" role="img" aria-label={`${knight.name}の立ち絵`}>{figure}</div>
        : <span className="norden-knight-face norden-prisoner-face"><KnightFace knight={knight} /></span>}
      <div className="norden-prisoner-body">
        <header className="norden-prisoner-heading">
          <h3 className="norden-prisoner-name">{knight.name}</h3>
          {rulerTitle && <span className="norden-prisoner-title">{rulerTitle}</span>}
          <p className="norden-prisoner-months" aria-label={`捕縛から${months}ヶ月目`}>捕縛から<b>{months}</b>ヶ月目</p>
        </header>
        <dl className="norden-prisoner-facts">
          <div>
            <dt>元の勢力</dt>
            <dd>
              {formerFaction?.emblem && <img className="norden-prisoner-emblem" src={formerFaction.emblem} alt="" />}
              {formerFaction?.name ?? '勢力なし'}
              {fallen && <span className="norden-prisoner-fallen">滅亡</span>}
            </dd>
          </div>
          <div>
            <dt>性格</dt>
            <dd>{personality.length > 0
              ? <ul className="norden-prisoner-personality">{personality.map(word => <li key={word}>{word}</li>)}</ul>
              : '—'}</dd>
          </div>
        </dl>
        <KnightStats stats={knightAbilityStats(knight)} />
        <div className="norden-prisoner-actions">
          {order
            ? <>
              <p className="norden-prisoner-order" role="status">{orderLabel(order)}</p>
              <Button size="small" aria-label={`${knight.name}の${ACTION_LABELS[order.kind]}を取り消す`} onClick={onCancel}>取り消す</Button>
            </>
            : ACTIONS.map(action => (
              <Button key={action} size="small" variant={action === 'execute' ? 'normal' : 'primary'} className={`is-${action}`}
                disabled={Boolean(unavailable[action])} title={unavailable[action]} aria-label={`${knight.name}を${ACTION_LABELS[action]}`}
                onClick={() => onAction(action)}>{ACTION_LABELS[action]}</Button>
            ))}
        </div>
        {!order && reasons.length > 0 && (
          <ul className="norden-prisoner-reasons" role="note">
            {reasons.map(([action, reason]) => <li key={action}>{ACTION_LABELS[action]}: {reason}</li>)}
          </ul>
        )}
      </div>
    </Card>
  )
}

/** The confirmation of an execution: it is carried out as the progress phase starts and cannot be undone then, and what it brings about */
function executionMessage({ knight, executionWarnings = [] }: PrisonerView) {
  return <>
    <p className="norden-prisoner-confirm-text">{knight.name}を処断しますか？進行フェーズの始めに処断します（それまでは取り消せます）。処断した騎士は二度と戻りません。</p>
    {executionWarnings.length > 0 && (
      <ul className="norden-prisoner-warnings">{executionWarnings.map(line => <li key={line}>{line}</li>)}</ul>
    )}
  </>
}

/**
 * The prisoner screen (軍事＞捕虜): the prisoners held in the city, each on a large card (there are rarely more than one
 * or two: they are stacked and scroll, without a list to search or sort). Each can be released (解放) or persuaded
 * (登用: a knight of the city is chosen to persuade them; what makes it likely is not told), or executed (処断: after a
 * confirmation saying what it brings about), each ordered for the progress phase and taken back until the turn ends
 */
export default function PrisonerScreen({ cityName, prisoners, persuaders, onRelease, onPersuade, onExecute, onCancelOrder, onClose, children }: PrisonerScreenProps) {
  /** The prisoner a persuader is being chosen for, and the knight chosen */
  const [persuading, setPersuading] = useState<{ prisoner: PrisonerView; persuader: string | null } | null>(null)
  const [executing, setExecuting] = useState<PrisonerView | null>(null)
  const act = (prisoner: PrisonerView, action: PrisonerActionView) => {
    if (action === 'release') onRelease(prisoner.knight.id)
    else if (action === 'persuade') setPersuading({ prisoner, persuader: null })
    else setExecuting(prisoner)
  }
  const candidates = persuading ? persuaders(persuading.prisoner.knight.id) : []

  return (
    <div className="norden-screen norden-prisoner">
      <WindowFrame className="norden-window-screen" title="捕虜" aria-label="捕虜" onClose={onClose}>
        <div className="norden-prisoner-layout">
          <header className="norden-prisoner-status">
            <span className="norden-prisoner-city"><b>{cityName}</b>の捕虜</span>
            <span className="norden-prisoner-count">{prisoners.length}人</span>
          </header>
          <section className="norden-window-section norden-prisoner-section" aria-label="捕虜の一覧">
            <SectionFrame />
            <div className="norden-window-scroll norden-prisoner-scroll">
              {prisoners.length === 0
                ? <p className="norden-window-section-empty">この都市に捕虜はいません。</p>
                : <div className="norden-prisoner-cards">
                  {prisoners.map(prisoner => (
                    <PrisonerCard key={prisoner.knight.id} prisoner={prisoner} onAction={action => act(prisoner, action)}
                      onCancel={() => onCancelOrder(prisoner.knight.id)} />
                  ))}
                </div>}
            </div>
          </section>
          <footer className="norden-prisoner-footer">
            <Button onClick={onClose}>戻る</Button>
          </footer>
        </div>
      </WindowFrame>
      {persuading && (
        <PickerDialog title="説得役" message={`${persuading.prisoner.knight.name}を説得する騎士を選んでください。`}
          confirmDisabled={persuading.persuader === null}
          onConfirm={() => {
            if (persuading.persuader === null) return
            onPersuade(persuading.prisoner.knight.id, persuading.persuader)
            setPersuading(null)
          }}
          onCancel={() => setPersuading(null)}>
          <KnightPicker label="説得役" emptyText={`${cityName}に説得できる騎士はいません。`} initialSort={{ key: 'charm', descending: true }}
            items={candidates.map(({ knight, relation, unavailableReason }) => ({
              knight,
              note: relation && <span className="norden-prisoner-relation">{persuading.prisoner.knight.name}の{relation}</span>,
              disabledReason: unavailableReason,
            }))}
            selected={persuading.persuader === null ? [] : [persuading.persuader]}
            onChange={ids => setPersuading({ ...persuading, persuader: ids[0] ?? null })} />
        </PickerDialog>
      )}
      {executing && (
        <ConfirmDialog title="処断" message={executionMessage(executing)} confirmLabel="処断する" cancelLabel="やめる"
          onConfirm={() => {
            onExecute(executing.knight.id)
            setExecuting(null)
          }}
          onCancel={() => setExecuting(null)} />
      )}
      {children}
    </div>
  )
}
