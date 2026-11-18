import type { CompositionProject } from '../../workflow.ts'
import { feedback } from './feedback.ts'
import { firstHooks } from './hooks-001.ts'
import { hunterSurveyDevelopments } from './themes-001.ts'
import { hunterSurveyDevelopments02 } from './themes-002.ts'
import { cartaStructureCandidates } from './structure-001.ts'
import { cartaArchOrchestrations } from './orchestration-001.ts'

export const strategyScreenCarta: CompositionProject = {
  id: 'strategy-screen-carta',
  title: '戦略画面のBGMその7「カルタ書院」',
  adoptedSongId: 'sylva-survey',
  // 画面で入力された値をそのまま書く。
  brief: {
    purpose:
      'ファンタジーSLGの戦略画面のBGMです。春はそれぞれの勢力のテーマが流れるようにしたいので、そのうちカルタ書院のテーマになります。',
    image:
      'カルタ書院についてはnorden-data/docs/design/factions.mdを参照してください\nnorden-synth/src/songs/source_midi/srb\n内のmidiファイルや、analysis内のデータを元にして、\nコード感や調を再現して、不思議なテイストのあるリズミカルなテーマ曲にしてください。',
    avoid: '戦闘画面ほどの緊張感はいらない\nゆっくりすぎるテンポ',
    references: [],
  },
  // 新しい組は末尾に追加する。既存の組・候補は上書きしない。
  batches: [
    {
      id: 'strategy-screen-carta-hooks-001',
      title: 'フック集 01 — 不思議でリズミカルなカルタ書院の十二の冒頭',
      stage: 'hooks',
      candidates: firstHooks,
    },
    {
      id: 'strategy-screen-carta-themes-001',
      title: '狩人の測量帳 — 主題の展開 01',
      stage: 'themes',
      parentId: 'carta-hook-hunter-survey',
      candidates: hunterSurveyDevelopments,
    },
    {
      id: 'strategy-screen-carta-themes-002',
      title: '狩人の測量帳 — 主題の展開 02（9〜12小節の大胆な転換）',
      stage: 'themes',
      parentId: 'carta-hook-hunter-survey',
      candidates: hunterSurveyDevelopments02,
    },
    {
      id: 'strategy-screen-carta-structure-001',
      title: '狩人の測量帳 — フル尺の構成案 01',
      stage: 'structure',
      parentId: 'carta-theme2-hunter-home-lift-f',
      candidates: cartaStructureCandidates,
    },
    {
      id: 'strategy-screen-carta-orchestration-001',
      title: 'アーチ型: Intro–A–B（ロ短調の写本室）–A′（D6の山場）–Coda — 編曲 01',
      stage: 'orchestration',
      parentId: 'carta-struct-arch-bminor',
      candidates: cartaArchOrchestrations,
    },
  ],
  feedback,
}
