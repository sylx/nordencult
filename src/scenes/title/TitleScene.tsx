import { useContext, useState } from 'react'
import { ConfirmDialog } from 'norden-ui'
import { GameSaveWindow } from '../../components/GameSaveWindow'
import { GameSettingsWindow } from '../../components/GameSettingsWindow'
import { GameContext, createInitialState } from '../../game'
import { hasAuto } from '../../save'
import { useSaves } from '../../save/saveContext'
import { useScene } from '../sceneContext'
import logoUrl from '../../assets/logo.webp'
import { TitleFog } from './TitleFog'
import './TitleScene.css'

export default function TitleScene() {
  const { goTo } = useScene()
  const store = useContext(GameContext)
  const { storage, autosave } = useSaves()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  // A game to go on with: the autosave the page opened with, or what was played since
  const [resumable] = useState(() => autosave && hasAuto(storage))
  /** A new game of the same factions in place of this one (the strategy map opens: GameStore.load) */
  const newGame = () => store?.load(createInitialState(store.getState().playerFactions))
  return (
    <main className="title-scene">
      {/* シームレス羊皮紙タイル背景 */}
      <div className="title-scene__bg" aria-hidden="true" />

      {/* ロゴ背後のスポットライト（炎の照り返しのように揺らぐ） */}
      <div className="title-scene__spotlight" aria-hidden="true" />

      {/* 足元を流れる霧（速さの違う 2 層） */}
      <TitleFog />

      {/* タイトル画面コンテンツ */}
      <div className="title-scene__content">
        <h1 className="title-scene__logo-wrap">
          <img src={logoUrl} alt="Nordencult" className="title-scene__logo" />
          {/* ロゴの形で切り抜いた光沢。ときどき斜めのハイライトが走る */}
          <span className="title-scene__logo-shine" aria-hidden="true" />
        </h1>
        <nav className="title-scene__menu" aria-label="タイトルメニュー">
          {resumable && <button type="button" onClick={() => goTo('strategy')}>つづきから</button>}
          <button type="button" onClick={() => (resumable ? setConfirming(true) : newGame())}>はじめから</button>
          <button type="button" onClick={() => setSaveOpen(true)}>ロード</button>
          <button type="button" onClick={() => setSettingsOpen(true)}>設定</button>
        </nav>
      </div>

      {settingsOpen && <GameSettingsWindow onClose={() => setSettingsOpen(false)} />}
      {saveOpen && <GameSaveWindow saveDisabledReason="タイトルではセーブできません" onClose={() => setSaveOpen(false)} />}
      {confirming && (
        <ConfirmDialog title="はじめから" message="最初から始めると、いまの進行（オートセーブ）は失われます。よろしいですか？"
          onConfirm={newGame} onCancel={() => setConfirming(false)} />
      )}
    </main>
  )
}
