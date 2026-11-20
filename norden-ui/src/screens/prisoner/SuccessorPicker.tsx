import { useState } from 'react'
import KnightPicker from '../../components/picker/KnightPicker'
import PickerDialog from '../../components/picker/PickerDialog'
import type { SuccessorCandidateView } from '../types'
import './PrisonerScreen.css'

export interface SuccessorPickerProps {
  /** The faction whose head is to be chosen */
  factionName: string
  /** What its head is called, e.g. 皇帝 */
  rulerLabel?: string
  /** The name of the head before (executed); omitted: not told */
  previous?: string
  /** The knights who may succeed them, with what they were to the head before */
  candidates: readonly SuccessorCandidateView[]
  /** The knight chosen becomes the head */
  onConfirm: (knightId: string) => void
}

/**
 * Choosing the successor of a faction's head (後継者): its knights with their abilities (sorted by a column; 政治 from
 * the highest at first) and what they were to the head before. It cannot be put off: no やめる, and Escape does nothing
 */
export default function SuccessorPicker({ factionName, rulerLabel = '君主', previous, candidates, onConfirm }: SuccessorPickerProps) {
  const [chosen, setChosen] = useState<string | null>(null)
  return (
    <PickerDialog title="後継者" confirmLabel="継がせる" confirmDisabled={chosen === null}
      message={`${previous ? `${previous}亡き後、` : ''}${factionName}の${rulerLabel}を継ぐ騎士を選んでください。`}
      onConfirm={() => { if (chosen !== null) onConfirm(chosen) }}>
      <KnightPicker label="後継者の候補" emptyText="後継者になれる騎士はいません。" initialSort={{ key: 'politics', descending: true }}
        items={candidates.map(({ knight, relation }) => ({
          knight,
          note: relation && <span className="norden-prisoner-relation">{previous ? `${previous}の${relation}` : relation}</span>,
        }))}
        selected={chosen === null ? [] : [chosen]} onChange={ids => setChosen(ids[0] ?? null)} />
    </PickerDialog>
  )
}
