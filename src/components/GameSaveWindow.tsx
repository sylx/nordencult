import { useContext, useState } from 'react'
import { SaveLoadWindow, type SaveSlotView } from 'norden-ui'
import { factionName } from '../data/faction'
import { dateOf, GameContext } from '../game'
import {
  browserFiles, deleteSave, exportSave, listSaves, loadSave, MANUAL_SLOTS, readSave, SAVE_CAPACITY, saveFileName, savesSize, writeSave, type SaveEntry,
} from '../save'
import { useSaves } from '../save/saveContext'

export interface GameSaveWindowProps {
  onClose: () => void
  /** Why the game cannot be saved now (not the player's turn, the title); loading and deleting still work */
  saveDisabledReason?: string
}

const savedAtLabel = (iso: string) =>
  new Date(iso).toLocaleString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })

function slotView(slot: string, index: number, entry: SaveEntry | undefined): SaveSlotView {
  const label = `スロット ${index + 1}`
  if (!entry) return { id: slot, label }
  const { meta } = entry
  if (!meta) return { id: slot, label, problem: entry.problem ?? 'セーブを読めません' }
  const { year, month } = dateOf(meta.turn)
  const cities = meta.playerFactions.reduce((sum, id) => sum + (meta.cities[id] ?? 0), 0)
  return {
    id: slot, label, problem: entry.problem,
    save: {
      title: meta.playerFactions.map((id) => factionName(id)).join('・') || '（プレイヤーなし）',
      dateLabel: `灰歴${year}年${month}月`, detail: `都市 ${cities}`, savedAt: savedAtLabel(meta.savedAt),
    },
  }
}

/**
 * The save & load menu of the strategy map and the title (over their scene, which is position: relative): the
 * player's slots in the storage. Loading puts the save in place of the game (GameStore.load), which takes the
 * scenes back to the strategy map. The game as it is now can be written out as a file (whoever's turn it is: a state
 * a bug shows in can be kept), and a file loaded as a slot is
 */
export function GameSaveWindow({ onClose, saveDisabledReason }: GameSaveWindowProps) {
  const store = useContext(GameContext)
  const { storage } = useSaves()
  const [entries, setEntries] = useState(() => listSaves(storage))
  const [notice, setNotice] = useState<string>()
  if (!store) throw new Error('GameSaveWindow must be used inside <GameContext>')
  const refresh = (problem?: string) => {
    setEntries(listSaves(storage))
    setNotice(problem)
  }
  const bySlot = new Map(entries.map((entry) => [entry.slot, entry]))
  return (
    <SaveLoadWindow
      slots={MANUAL_SLOTS.map((slot, index) => slotView(slot, index, bySlot.get(slot)))}
      saveDisabledReason={saveDisabledReason} usage={savesSize(storage) / SAVE_CAPACITY} notice={notice}
      onSave={(slot) => {
        const result = writeSave(storage, slot, store.getState())
        refresh(result.ok ? undefined : result.problem)
      }}
      onLoad={(slot) => {
        const result = readSave(storage, slot)
        if (!result.ok) return refresh(result.problem)
        onClose()
        store.load(result.value.state)
      }}
      onDelete={(slot) => {
        deleteSave(storage, slot)
        refresh()
      }}
      onExport={() => {
        const state = store.getState()
        browserFiles.write(saveFileName(state), exportSave(state))
      }}
      onImport={() => {
        void browserFiles.pick().then((text) => {
          if (text === null) return
          const result = loadSave(text)
          if (!result.ok) return refresh(`ファイルを読み込めません。${result.problem}`)
          onClose()
          store.load(result.value.state)
        })
      }}
      onClose={onClose} />
  )
}
