import { useState, type CSSProperties } from 'react'
import Button from '../parts/Button'
import ConfirmDialog from './ConfirmDialog'
import SettingsWindow from './SettingsWindow'
import './SaveLoadWindow.css'

/** A save slot as the window lists it */
export interface SaveSlotView {
  id: string
  /** e.g. スロット 1 */
  label: string
  /** What the slot holds; omitted: empty */
  save?: {
    /** The player's faction(s), e.g. カルタ書院 */
    title: string
    /** e.g. 灰歴312年4月 */
    dateLabel: string
    /** e.g. 都市 5 */
    detail?: string
    /** When it was saved, e.g. 2026/11/15 14:02 */
    savedAt: string
  }
  /** Why the slot cannot be loaded (a broken save, one of another version); it can still be overwritten or deleted */
  problem?: string
}

export interface SaveLoadWindowProps {
  title?: string
  slots: readonly SaveSlotView[]
  /** Why the game cannot be saved now (e.g. not the player's turn); the セーブ button is disabled with it as its tooltip */
  saveDisabledReason?: string
  /** How much of the room for saves is taken (0..1), shown as a percentage */
  usage?: number
  /** Something to tell under the list (e.g. that a save failed) */
  notice?: string
  onSave: (slotId: string) => void
  onLoad: (slotId: string) => void
  onDelete: (slotId: string) => void
  /** Writes the game as it is now out as a file; omitted: no button */
  onExport?: () => void
  /** Loads the game from a file the player picks, after asking (called right in the click, so a file picker can open); omitted: no button */
  onImport?: () => void
  onClose: () => void
  className?: string
  style?: CSSProperties
}

type Pending = { action: 'save' | 'load' | 'delete'; slot: SaveSlotView } | { action: 'import' }

/**
 * The save & load menu: a modal window (SettingsWindow's frame) listing the slots. One is picked, then saved to,
 * loaded or deleted with the buttons under the list; overwriting, loading and deleting ask first.
 * The game can also be written out as a file and loaded from one (onExport, onImport).
 * The first slot in use is picked at first, or the first slot with none in use
 */
export default function SaveLoadWindow({
  title = 'セーブ＆ロード', slots, saveDisabledReason, usage, notice, onSave, onLoad, onDelete, onExport, onImport, onClose, className = '', style,
}: SaveLoadWindowProps) {
  const [picked, setPicked] = useState(() => (slots.find(slot => slot.save || slot.problem) ?? slots[0])?.id ?? null)
  const [pending, setPending] = useState<Pending | null>(null)
  const slot = slots.find(s => s.id === picked) ?? null
  const used = Boolean(slot && (slot.save || slot.problem))

  const run = (asked: Pending) => {
    setPending(null)
    if (asked.action === 'import') onImport?.()
    else if (asked.action === 'save') onSave(asked.slot.id)
    else if (asked.action === 'load') onLoad(asked.slot.id)
    else onDelete(asked.slot.id)
  }
  const ask = (action: 'save' | 'load' | 'delete') => {
    if (!slot) return
    // An empty slot is saved to at once
    if (action === 'save' && !used) run({ action, slot })
    else setPending({ action, slot })
  }

  const footer = (
    <div className="norden-save-footer">
      <span className="norden-save-usage">{usage !== undefined && `使用量 ${Math.round(usage * 100)}%`}</span>
      {(onExport || onImport) && (
        <span className="norden-save-files">
          {onExport && <Button size="small" onClick={onExport}>ファイルに書き出す</Button>}
          {onImport && <Button size="small" onClick={() => setPending({ action: 'import' })}>ファイルから読み込む</Button>}
        </span>
      )}
      <span className="norden-save-spacer" />
      <Button size="small" disabled={!slot || !used} onClick={() => ask('delete')}>消す</Button>
      <Button size="small" disabled={!slot || Boolean(saveDisabledReason)} title={saveDisabledReason} onClick={() => ask('save')}>セーブ</Button>
      <Button size="small" variant="primary" disabled={!slot?.save || Boolean(slot.problem)} title={slot?.problem} onClick={() => ask('load')}>ロード</Button>
    </div>
  )

  return (
    <>
      {/* While it asks, Escape (which this window takes first) cancels the question */}
      <SettingsWindow title={title} onClose={pending ? () => setPending(null) : onClose} footer={footer} className={`norden-save-window ${className}`} style={style}>
        <ul className="norden-save-slots" aria-label="セーブのスロット">
          {slots.map(s => (
            <li key={s.id}>
              <button type="button" className={`norden-save-slot ${s.id === picked ? 'is-picked' : ''} ${s.save || s.problem ? '' : 'is-empty'}`}
                aria-pressed={s.id === picked} onClick={() => setPicked(s.id)}
                onDoubleClick={() => { if (s.save && !s.problem) setPending({ action: 'load', slot: s }) }}>
                <span className="norden-save-slot-label">{s.label}</span>
                {s.save ? (
                  <>
                    <span className="norden-save-slot-title">{s.save.title}</span>
                    <span className="norden-save-slot-date">{s.save.dateLabel}</span>
                    <span className="norden-save-slot-detail">{s.save.detail}</span>
                    <span className="norden-save-slot-saved">{s.save.savedAt}</span>
                  </>
                ) : !s.problem && <span className="norden-save-slot-none">空き</span>}
                {s.problem && <span className="norden-save-slot-problem">{s.problem}</span>}
              </button>
            </li>
          ))}
        </ul>
        {notice && <p className="norden-save-notice" role="status">{notice}</p>}
      </SettingsWindow>
      {pending && (
        <div className="norden-save-confirm">
        <ConfirmDialog
          title={pending.action === 'import' ? 'ファイルから読み込む' : pending.action === 'save' ? '上書き' : pending.action === 'load' ? 'ロード' : '消す'}
          message={pending.action === 'import' ? 'ファイルを選んでロードします。いまの進行は失われます。よろしいですか？'
            : pending.action === 'save' ? `${pending.slot.label} に上書きします。よろしいですか？`
              : pending.action === 'load' ? `${pending.slot.label} をロードします。いまの進行は失われます。よろしいですか？`
                : `${pending.slot.label} のセーブを消します。よろしいですか？`}
          onConfirm={() => run(pending)} onCancel={() => setPending(null)} />
        </div>
      )}
    </>
  )
}
