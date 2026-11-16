import { useEffect, useState } from 'react'
import { AlertDialog, ConfirmDialog } from 'norden-ui'
import { GameContext, createGameStore } from './game'
import { browserStorage, startAutosave, startSession } from './save'
import { SaveContext } from './save/saveContext'
import { SceneManager } from './scenes/SceneManager'
import { isSceneId } from './scenes/registry'
import type { SceneEntry } from './scenes/types'

/** ?scene=title opens that scene directly (scenes that take no parameters) */
function initialScene(): SceneEntry {
  const id = new URLSearchParams(window.location.search).get('scene')
  if (isSceneId(id) && (id === 'title' || id === 'strategy')) return { id, params: undefined }
  return { id: 'strategy', params: undefined }
}

/** This tab, told from the others writing the same autosave */
const newTabId = () => globalThis.crypto?.randomUUID?.() ?? `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`

function readGame() {
  const storage = browserStorage()
  const { state, autosave, notice } = startSession(window.location.search, storage)
  return { store: createGameStore(state), saves: { storage, autosave }, notice, tab: newTabId() }
}

let opened: ReturnType<typeof readGame> | undefined
/**
 * The game as the page opens: the autosave gone on with, or a new game (startSession), and where its saves are kept.
 * Read once for the page (StrictMode runs a state's initializer twice, and reading sets a broken autosave aside)
 */
const openGame = () => (opened ??= readGame())

export default function App() {
  // Above the scenes: the game goes on while they come and go
  const [{ store, saves, notice: startNotice, tab }] = useState(openGame)
  const [notice, setNotice] = useState<string | null>(startNotice ?? null)
  // Another tab went on with the game: this one no longer saves
  const [taken, setTaken] = useState(false)

  useEffect(() => {
    if (!saves.autosave) return
    return startAutosave(store, saves.storage, { tab, events: window, onProblem: setNotice, onTaken: () => setTaken(true) })
  }, [store, saves, tab])

  return (
    <GameContext value={store}>
      <SaveContext value={saves}>
        <SceneManager initial={initialScene()} />
        {(notice || taken) && (
          <div className="app-notice">
            {taken ? (
              <ConfirmDialog title="オートセーブ" message="別のタブでゲームが進みました。このタブは保存しません。読み込み直すと、進んだ状態から続けられます。"
                confirmLabel="読み込み直す" cancelLabel="このまま続ける" onConfirm={() => window.location.reload()} onCancel={() => setTaken(false)} />
            ) : (
              <AlertDialog title="セーブ" message={notice} onClose={() => setNotice(null)} />
            )}
          </div>
        )}
      </SaveContext>
    </GameContext>
  )
}
