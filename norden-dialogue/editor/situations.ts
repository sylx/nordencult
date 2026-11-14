import type { Situation } from 'norden-dialogue'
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

/** 状況の始まり（その状況が無いか、初期状態からは作れなければ null） */
export const startOf = (scene: AnyScene<GameState> | undefined, situation: string): Start | null =>
  situationsOf(scene)[situation]?.setup(BASE_STATE) ?? null
