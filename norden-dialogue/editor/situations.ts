import { layerCombinations, layerPicks, type LayerPicks, type Situation } from 'norden-dialogue'
import { SCENES, createInitialState, isDialogueId, type AnyScene, type GameState } from './game'

/** 状況を作るもとの状態: ゲームの初期状態 */
export const BASE_STATE: GameState = createInitialState()

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySituation = Situation<GameState, any>

/** 状況の始まり: 状態と流れの入力 */
export interface Start {
  state: GameState
  input: Record<string, string | number>
}

export const sceneOf = (id: string): AnyScene<GameState> | undefined => (isDialogueId(id) ? SCENES[id] : undefined)

/** シーンの状況（id → 状況）。宣言が無ければ、`sample` の入力で初期状態から始める「既定」だけ */
export function situationsOf(scene: AnyScene<GameState> | undefined): Record<string, AnySituation> {
  if (!scene) return {}
  if (scene.situations && Object.keys(scene.situations).length > 0) return scene.situations
  return {
    default: {
      label: '既定',
      setup: (state) => {
        const input = scene.sample ? scene.sample(state) : {}
        return input ? { state, input } : null
      },
    },
  }
}

/** シーンの重ねの軸（id → 軸）。無ければ空 */
export const layersOf = (scene: AnyScene<GameState> | undefined) => scene?.layers ?? {}

/** 経路のキー: 状況と、軸ごとに選んだ選択肢 */
export const comboKey = (scene: AnyScene<GameState> | undefined, situation: string, picks: LayerPicks) =>
  JSON.stringify([situation, scene ? layerPicks(scene, picks) : {}])

/** 状況と重ねのすべての組み合わせ */
export const combosOf = (scene: AnyScene<GameState> | undefined): { situation: string; picks: LayerPicks }[] =>
  Object.keys(situationsOf(scene)).flatMap((situation) => (scene ? layerCombinations(scene) : [{}]).map((picks) => ({ situation, picks })))

/** 状況の始まり（その状況が無いか、初期状態からは作れなければ null）。重ねはまだ重ねない（流れの入力に合わせて、再生のときに重ねる） */
export const startOf = (scene: AnyScene<GameState> | undefined, situation: string): Start | null =>
  situationsOf(scene)[situation]?.setup(BASE_STATE) ?? null
