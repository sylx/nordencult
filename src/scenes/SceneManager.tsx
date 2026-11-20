import { Component, Suspense, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react'
import { playBgm } from '../audio/bgm'
import { SCENE_BGM } from '../audio/sceneBgm'
import { GameSaveWindow } from '../components/GameSaveWindow'
import { DebugConsole } from '../debug/DebugConsole'
import { GameContext, createInitialState } from '../game'
import { autosaveOffSearch } from '../save'
import { DialogueLayer } from './DialogueLayer'
import { SCENES } from './registry'
import { SceneContext } from './sceneContext'
import type { GoTo, SceneEntry, SceneNavigator } from './types'
import './SceneManager.css'

interface Props {
  initial: SceneEntry
}

const STRATEGY: SceneEntry = { id: 'strategy', params: undefined }

/**
 * Shows one scene at a time. Leaving a scene unmounts it, which disposes what it holds (e.g. the WebGL map).
 * When another game is loaded into the store (GameStore.load: a save, a new game) the strategy map starts over,
 * as do the dialogues: what the scenes held of the game before no longer goes with it
 */
export function SceneManager({ initial }: Props) {
  const store = useContext(GameContext)
  if (!store) throw new Error('<SceneManager> must be used inside <GameContext>')
  const epoch = useSyncExternalStore(store.subscribe, store.getEpoch)
  const [current, setCurrent] = useState<SceneEntry>(initial)
  const [shown, setShown] = useState(epoch)
  if (shown !== epoch) {
    setShown(epoch)
    setCurrent(STRATEGY)
  }
  const navigator = useMemo<SceneNavigator>(() => {
    const goTo: GoTo = (id, ...params) => setCurrent({ id, params: params[0] } as SceneEntry)
    return { current, goTo }
  }, [current])
  // The registry pairs each id with its own props type; TypeScript cannot follow that through the union
  const Scene = SCENES[current.id] as ComponentType<{ params: SceneEntry['params'] }>

  useEffect(() => {
    const song = SCENE_BGM[current.id]
    if (song !== undefined) playBgm(song)
  }, [current.id])

  return (
    <SceneContext value={navigator}>
      <Suspense fallback={<div className="scene-loading">読み込み中…</div>}>
        <div className="scene" key={`${current.id}:${epoch}`} data-scene={current.id}>
          <SceneBoundary onNewGame={() => store.load(createInitialState(store.getState().playerFactions))}>
            <Scene params={current.params} />
          </SceneBoundary>
        </div>
      </Suspense>
      <DialogueLayer key={epoch} />
      <DebugConsole />
    </SceneContext>
  )
}

interface BoundaryProps {
  children: ReactNode
  onNewGame: () => void
}

/**
 * A scene that cannot be drawn (a state it does not expect, as a save gone wrong might hold) does not take the game
 * down: the player can load a save or start a new game, either of which starts the scene over (its key changes)
 */
class SceneBoundary extends Component<BoundaryProps, { failed: boolean; loading: boolean; message: string | null }> {
  state = { failed: false, loading: false, message: null as string | null }

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, message: error instanceof Error ? error.message : String(error) }
  }

  componentDidCatch(error: unknown) {
    console.error('シーンを表示できません', error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="scene-error">
        <p>画面を表示できませんでした。セーブをロードするか、最初から始めてください。</p>
        {this.state.message && <p className="scene-error__detail">{this.state.message}</p>}
        <div className="scene-error__actions">
          <button type="button" onClick={() => this.setState({ loading: true })}>ロード</button>
          <button type="button" onClick={this.props.onNewGame}>はじめから</button>
          {/* Reloads the page as a new game that neither reads nor writes the autosave (?autosave=off) */}
          <button type="button" onClick={() => { window.location.search = autosaveOffSearch(window.location.search) }}>オートセーブなしで始める</button>
        </div>
        {this.state.loading && <GameSaveWindow saveDisabledReason="この画面ではセーブできません" onClose={() => this.setState({ loading: false })} />}
      </div>
    )
  }
}
