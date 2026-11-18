import type { FeedbackEntry } from '../../workflow.ts'

// 各組への試聴の感想。ユーザーの発言をそのまま残し、AI の推測を入れない。
export const feedback: FeedbackEntry[] = [
  {
    batchId: 'strategy-screen-carta-hooks-001',
    candidates: [
      'carta-hook-scriptorium',
      'carta-hook-fluen-riverboat',
      'carta-hook-silva-ears-feet',
      'carta-hook-open-purple-tome',
      'carta-hook-cipher-candlelight',
      'carta-hook-polite-reply',
      'carta-hook-sealed-dispatch',
      'carta-hook-hunter-survey',
      'carta-hook-nora-oral-lore',
      'carta-hook-courier-memory',
      'carta-hook-archive-keeper',
      'carta-hook-border-copy',
    ],
    mode: 'hooks',
    preferred: 'carta-hook-hunter-survey',
    keep: '○ 見込みあり: 「開かれた紫の書」「封蝋の密書」「ノーラの口伝」「記憶を運ぶ使者」／「記憶を運ぶ使者」: 個性的でいい感じ',
    change:
      '× 見送り: 「カルタの写本室」「フルーエンの川舟」「シルヴァの耳と足」「暗号解読の夜」「灰座への礼儀正しい返書」「狩人の測量帳」「書庫の鍵番」「国境を動かす写し」／「カルタの写本室」: 気持ち悪い／「シルヴァの耳と足」: 二回目が駄目／「暗号解読の夜」: 魅力がない／「灰座への礼儀正しい返書」: 魅力がない／「狩人の測量帳」: リズムがちょっと気に入らない',
    userWords:
      '派生元: 「狩人の測量帳」 (parentId: carta-hook-hunter-survey)／○ 見込みあり: 「開かれた紫の書」「封蝋の密書」「ノーラの口伝」「記憶を運ぶ使者」／× 見込みあり以外: 「カルタの写本室」「フルーエンの川舟」「シルヴァの耳と足」「暗号解読の夜」「灰座への礼儀正しい返書」「狩人の測量帳」「書庫の鍵番」「国境を動かす写し」／「カルタの写本室」へのメモ: 気持ち悪い／「シルヴァの耳と足」へのメモ: 二回目が駄目／「暗号解読の夜」へのメモ: 魅力がない／「灰座への礼儀正しい返書」へのメモ: 魅力がない／「狩人の測量帳」へのメモ: リズムがちょっと気に入らない／「記憶を運ぶ使者」へのメモ: 個性的でいい感じ',
  },
  {
    batchId: 'strategy-screen-carta-themes-001',
    candidates: [
      'carta-theme-hunter-whole-step',
      'carta-theme-hunter-restate-f',
      'carta-theme-hunter-down-step',
      'carta-theme-hunter-modal-home',
    ],
    mode: 'theme-with-harmony',
    preferred: 'neither',
    change:
      '主題の繰り返しが目立つ。9~12小節のところでガラッと変えるぐらいの思い切りが欲しい／「狩人の測量帳 — 全音上（ホ長調）へ抜ける」: 主題を執拗に繰り返しすぎている／「狩人の測量帳 — 言い直してから短3度上（ヘ長調）へ」: これも主題がしつこい／「狩人の測量帳 — 全音下（ハ長調）の陰りで深める」: 主題の繰り返しすぎと和声の機能不全／「狩人の測量帳 — 主調のまま借用和音で山場を作る」: 主調の高まりは悪くないが、印象に残らない',
    userWords:
      '主題の繰り返しが目立つ。9~12小節のところでガラッと変えるぐらいの思い切りが欲しい／「狩人の測量帳 — 全音上（ホ長調）へ抜ける」へのメモ: 主題を執拗に繰り返しすぎている／「狩人の測量帳 — 言い直してから短3度上（ヘ長調）へ」へのメモ: これも主題がしつこい／「狩人の測量帳 — 全音下（ハ長調）の陰りで深める」へのメモ: 主題の繰り返しすぎと和声の機能不全／「狩人の測量帳 — 主調のまま借用和音で山場を作る」へのメモ: 主調の高まりは悪くないが、印象に残らない',
  },
  {
    batchId: 'strategy-screen-carta-themes-002',
    candidates: [
      'carta-theme2-hunter-e-soar',
      'carta-theme2-hunter-home-lift-f',
      'carta-theme2-hunter-chromatic-turn',
      'carta-theme2-hunter-minor-twist',
    ],
    mode: 'theme-with-harmony',
    preferred: 'carta-theme2-hunter-home-lift-f',
    keep: '「狩人の測量帳 — 主調の高まりから9小節目でヘ長調へ飛ぶ」: 悪くない',
    change: '「狩人の測量帳 — 半音上から9小節目で一気に視界を開く」: 後半イマイチ',
    userWords:
      '派生元: 「狩人の測量帳 — 主調の高まりから9小節目でヘ長調へ飛ぶ」 (parentId: carta-theme2-hunter-home-lift-f)／「狩人の測量帳 — 主調の高まりから9小節目でヘ長調へ飛ぶ」へのメモ: 悪くない／「狩人の測量帳 — 半音上から9小節目で一気に視界を開く」へのメモ: 後半イマイチ',
  },
  {
    batchId: 'strategy-screen-carta-structure-001',
    candidates: [
      'carta-struct-arch-bminor',
      'carta-struct-rondo-g-lydian',
      'carta-struct-gradual-emajor',
    ],
    mode: 'structure',
    preferred: 'carta-struct-arch-bminor',
    keep: '「アーチ型: Intro–A–B（ロ短調の写本室）–A′（D6の山場）–Coda」: ところどころ？になるが、まあ及第点',
    change:
      '「ロンド・旅情型: A–B（ト長調リディア）–C（変イ長調の密書）–A′」: C 展開（変イ長調）が変／「漸層型: Intro–A–B（嬰ハ短調の囁き）–C（ホ長調の大展開）–A′」: 印象に残らず',
    userWords:
      '派生元: 「アーチ型: Intro–A–B（ロ短調の写本室）–A′（D6の山場）–Coda」 (parentId: carta-struct-arch-bminor)／「アーチ型: Intro–A–B（ロ短調の写本室）–A′（D6の山場）–Coda」へのメモ: ところどころ？になるが、まあ及第点／「ロンド・旅情型: A–B（ト長調リディア）–C（変イ長調の密書）–A′」へのメモ: C 展開（変イ長調）が変／「漸層型: Intro–A–B（嬰ハ短調の囁き）–C（ホ長調の大展開）–A′」へのメモ: 印象に残らず',
  },
]
