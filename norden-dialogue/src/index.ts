// ゲーム本体（nordencult）から使う公開 API。ソースのまま使う（ルートの vite.config.ts の alias）

// 台本の型と検査
export type {
  BackgroundFx, BlockName, Choice, ChoiceName, Command, CommandKind, Lines, OptionKey, ParamName, ParamType, PortraitFx, Position, Script, ScriptShape, Tones, Vars,
} from './script'
export { COMMAND_KINDS, PARAM_TYPES, POSITIONS, commandKind, pagesOf } from './script'
export { scriptErrors, validateScript } from './validate'
export type { ScriptCatalog, ScriptProblem } from './validate'
export { formatScript } from './format'
export { placeholders, expandText } from './text'

// シーンの実行
export { ScriptError, applyLayers, defineScene, isAborted, layerCombinations, layerPicks, playBlock, runScene } from './scene'
export type { AnyScene, InputOf, InputSpec, PlayOptions, PlayedLine, RunOptions, Layer, LayerOption, LayerPicks, Layers, Scene, SceneContext, SceneRun, Situation, Situations } from './scene'

// 経路（状況ごとに流れを走らせて、通り得るブロックと選択を並べる）
export { explorePaths, seededRandom } from './explore'
export type { Exploration, PathNode } from './explore'

// 確認（文言ごとの承認・差し戻し。親の src/dialogue/review/<id>.json）
export { TEXT_VARIANT, cellState, charVariant, formatReview, lineKey, optionKey, reviewCells, toneVariant, withReview } from './review'
export type { Review, ReviewCell, ReviewEntry, ReviewState } from './review'

// 画面
export { DialogueAborted, DialoguePlayer, TIMING } from './player'
export type { CharacterInfo, ChoiceOption, DialogueProviders, PanelContext, PanelView, PlayerView, Rect, ScenePlayer, Step } from './player'
export { DialogueView } from './view/DialogueView'
export { CharacterFace } from './view/CharacterFace'
export { ScriptedPlayer } from './testing'
export type { DialogueViewProps } from './view/DialogueView'
