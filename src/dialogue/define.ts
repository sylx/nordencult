import { defineScene, type InputOf, type InputSpec, type Scene, type SceneRun, type ScriptShape, type Situations } from 'norden-dialogue'
import type { GameState } from '../game'

/** A dialogue scene of the game, as norden-dialogue's over the game state */
export type GameScene<S extends ScriptShape, I extends InputSpec> = Scene<S, GameState, I>

/**
 * A dialogue scene of the game: its script (the JSON imported), the input of its flow, the flow, and the input the
 * editor and the debug console try it with when none is given (null: it cannot happen in that state), and the
 * situations it happens in (each a state and an input made from the state given), which the editor draws the paths of
 * and plays from: between them they should reach every block
 */
export const gameScene = <S extends ScriptShape, I extends InputSpec>(
  script: S, input: I, run: SceneRun<S, GameState, I>, sample?: (state: GameState) => InputOf<I> | null, situations?: Situations<GameState, I>,
): GameScene<S, I> => defineScene(script, input, run, sample, situations)
