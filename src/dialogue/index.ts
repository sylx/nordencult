import { runScene, type AnyScene, type DialogueProviders, type InputOf, type RunOptions } from 'norden-dialogue'
import type { GameState } from '../game'
import { DIALOGUE_AUDIO } from './audio'
import { CAST } from './cast'
import { executePrisonerScene } from './executePrisoner'
import { hireMercenaryScene } from './hireMercenary'
import { PANELS } from './panels'
import { persuadePrisonerScene } from './persuadePrisoner'
import { releasePrisonerScene } from './releasePrisoner'
import { travelingMerchantScene } from './travelingMerchant'

/**
 * The dialogue scenes (src/dialogue/<id>.json: the script, <id>.ts: the flow). The game, the editor (norden-dialogue)
 * and the debug console find them here
 */
export const SCENES = {
  hireMercenary: hireMercenaryScene,
  travelingMerchant: travelingMerchantScene,
  releasePrisoner: releasePrisonerScene,
  persuadePrisoner: persuadePrisonerScene,
  executePrisoner: executePrisonerScene,
} satisfies Record<string, AnyScene<GameState>>

export type DialogueId = keyof typeof SCENES

/** What a scene's flow is given */
export type DialogueInput<K extends DialogueId> = InputOf<(typeof SCENES)[K]['input']>

export const isDialogueId = (id: string): id is DialogueId => Object.hasOwn(SCENES, id)

/** The characters, cities, backgrounds, sounds and panels of the game, for the dialogue */
export const DIALOGUE_PROVIDERS: DialogueProviders = { ...CAST, ...DIALOGUE_AUDIO, ...PANELS }

/** Plays a scene (runScene) and gives the state it ends with */
export const runDialogue = <K extends DialogueId>(id: K, input: DialogueInput<K>, options: RunOptions<GameState>): Promise<GameState> =>
  runScene(SCENES[id] as AnyScene<GameState>, input, options)
