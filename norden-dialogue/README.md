# norden-dialogue

nordencult の会話システム。騎士の立ち絵・顔付きのセリフ・背景・BGM・効果音で、簡易なノベルゲームのような場面を見せる。

- `src/` — 再生の仕組み。ゲーム本体（nordencult）がソースのまま使う（ルートの `vite.config.ts` の alias `norden-dialogue`）。ゲームの状態は知らない（状態の型は型引数）。騎士・都市・背景・音はゲームが渡す（`DialogueProviders`）
- エディタ（`editor/`）— 親（nordencult）の `src/dialogue/` の台本を一覧・プレビュー・編集する。単体では動かない（親の `src/dialogue/`・`src/data/`・`src/assets/`・`src/audio/` を読む）

シーンそのもの（台本と流れ）はゲームのデータなので、親の `src/dialogue/<id>.json`・`<id>.ts` に置く。設計の経緯は親の `docs/milestones/m006.md`。

## 使い方

```sh
npm install
npm run dev        # エディタ（http://localhost:5176）
npm run typecheck  # src・editor と、エディタが読む親のソース
npm test           # 台本の検査・書式・シーンの実行
```

## 台本と流れ

1 シーンにつき、台本（JSON）と流れ（TypeScript）の 2 つで書く。台本には分岐を入れず、流れはゲームの規則の関数をそのまま呼ぶ。

### 台本（`src/dialogue/<id>.json`）

```json
{
  "$schema": "../../norden-dialogue/script.schema.json",
  "title": "傭兵を雇う",
  "params": { "merc": "character", "price": "number" },
  "blocks": {
    "greet": [
      { "bg": "tavern", "fx": "fade" },
      { "show": "$merc", "at": "right" },
      { "say": "$merc", "text": "{merc.name}だ。{price}金貨で雇われよう。",
        "tones": {
          "wild_berserker": ["{merc.name}様だ。", "てめぇ、金はあるんだろうな？"],
          "cool_female": "……{merc.name}だ。"
        } }
    ],
    "accept": [
      { "se": "coins" },
      { "say": "$merc", "text": "契約成立だ。" }
    ]
  },
  "choices": {
    "hire": { "options": { "yes": "契約する（{price}金貨）", "no": "やめておく" } }
  }
}
```

- `params`: 流れから渡す変数（`ctx.bind`）。型は `character`（騎士 ID）・`city`（都市 ID）・`number`・`string`
- `blocks`: ブロック名 → 命令の列。流れが `ctx.play('greet')` で再生する。背景・立ち絵・BGM はシーンの中ならブロックをまたいで残る
- `choices`: 選択肢の名前 → 選択肢のキーと文言。流れが `ctx.choose('hire')` で選ばせ、選んだキー（`'yes'`）が返る
- テキストの中: `{price}`（変数。数は `1,000` のように）、`{merc.name}`・`{merc}`（騎士・都市の名前）、`\n`（改行）

命令（1 つのオブジェクトに 1 つ。先頭のキーで種類が決まる）:

| 命令 | 書き方 | 内容 |
| --- | --- | --- |
| `say` | `{ "say": "$merc" \| "001", "text": "…" \| ["…"], "name"?: "…", "tones"?: { "<口調>": "…" \| ["…"] }, "characters"?: { "<騎士 ID>": "…" \| ["…"] } }` | 顔付きのセリフ。`name` で名前だけ差し替える（顔は出たまま） |
| `name` | `{ "name": "村人", "text": "…" }` | 顔の無い話し手 |
| `narrate` | `{ "narrate": "…" }` | 地の文 |
| `show` | `{ "show": "$merc", "at": "left" \| "center" \| "right", "fx"?: "fade" \| "slide" \| "none" }` | 立ち絵を出す（既定は fade） |
| `hide` | `{ "hide": "$merc" \| "all", "fx"?: … }` | 立ち絵を消す |
| `move` | `{ "move": "$merc", "at": "center" }` | 立ち絵を動かす |
| `bg` | `{ "bg": "tavern" \| null, "fx"?: "fade" \| "cut" }` | 背景（親の `src/assets/bg/<名前>.webp`。無ければ名前から決まる色の仮のグラデーション）。`null` で黒 |
| `fade` | `{ "fade": "out" \| "in", "color"?: "black" \| "white", "ms"?: 600 }` | 画面全体の暗転・明転 |
| `dim` | `{ "dim": 0.4, "ms"?: 400 }` | 背景だけを暗くする（立ち絵・資料はそのまま）。0（暗くしない）〜 1（真っ黒）。背景を替えても残り、`0` で戻す |
| `shake` | `{ "shake": "small" \| "large" }` | 画面を揺らす |
| `flash` | `{ "flash": "white" \| "red" }` | 一瞬光らせる |
| `wait` | `{ "wait": 500 }` | 待つ（ミリ秒） |
| `bgm` | `{ "bgm": "曲 id" \| null }` | 曲を変える（norden-synth の曲 id）。`null` でフェードアウト |
| `se` | `{ "se": "coins" }` | 効果音（親の `src/assets/se/` の名前） |
| `panel` | `{ "panel": "mercenary" \| null, "at"?: "left" \| "center" \| "right" }` | ゲームの資料（傭兵のプロフィールなど）をカットの上に出す（既定は left）。`null` で消す。描くのはゲームの `DialogueProviders.panel` で、出したときの変数とシーンの状態を受け取る |

- 話し手は騎士 ID か変数で書き、JSON に名前は書かない（エディタは名前と顔で出す）。話している騎士の立ち絵は明るく、ほかは暗くなる
- 文言を配列にすると 1 要素が 1 ページ。`[]` なら何も言わない
- **口調別のセリフ**: `say` の `tones` に 口調 → 文言 を書くと、その行の話し手の騎士の口調（`voiceTone`）で差し替える。話し手に口調が無いか、`tones` にその口調が無ければ `text`。差し替えるのは文言だけで、演出（背景・立ち絵・音）は口調で変えない。演出まで変えるときは、流れで `ctx.toneOf('merc')` を見て別のブロックを再生する
- **騎士専用のセリフ**: `say` の `characters` に 騎士 ID → 文言 を書くと、その行の話し手がその騎士のときに差し替える（`tones` より先。エディタで選び直した口調にも左右されない）。キーは騎士 ID だけで、変数は書けない
- 書式: 命令は 1 行に 1 つ、`tones`・`characters` を持つ `say` だけは口調・騎士ごとに 1 行（`formatScript`。`tones`・`characters` の順で命令の終わりに置く）。エディタの保存も手で直すときもこの書式にする（親の `npm test` が確かめる）

### 流れ（`src/dialogue/<id>.ts`）

```ts
import { hireMercenary, hireProblem } from '../game'
import { gameScene } from './define'
import script from './hireMercenary.json'

export const hireMercenaryScene = gameScene(script, { city: 'city', merc: 'character' }, async (ctx, { city, merc }) => {
  ctx.bind({ merc, price: 1000 })
  await ctx.play('greet')
  const pick = await ctx.choose('hire', { disabled: { yes: hireProblem(ctx.state, city, merc) } })
  if (pick === 'yes') {
    ctx.update((s) => hireMercenary(s, city, merc))
    await ctx.play('accept')
  }
}, (state) => /* デバッグコンソールで入力を省いたときの値 */ null, {
  // 状況（id → 名前と、渡された状態からその状況の状態と入力を作る関数。作れなければ null）
  hire: { label: '雇える', setup: (state) => ({ state: richer(state), input: { city: 'P012', merc: '042' } }) },
  poor: { label: '金が足りない', setup: (state) => ({ state: broke(state), input: { city: 'P012', merc: '042' } }) },
})
```

- `gameScene` は親の `src/dialogue/define.ts`（norden-dialogue の `defineScene` を、状態の型をゲームの `GameState` に決めて包んだもの）。2 つ目の引数が流れの入力の宣言で、エディタの通し再生とデバッグコンソールはこれを見て値を選ばせる
- `ctx.play` のブロック名、`ctx.choose` の選択肢の名前と戻り値、`ctx.bind` の変数名、`ctx.toneOf` の変数名には台本から型が付き、書き間違いは型検査で落ちる
- `ctx.state` はシーン用の写しで、`ctx.update` で変える。シーンが終わったときに一度にゲームへ反映する。流れの中で投げられたもの（`GameRuleError` など）はシーンを打ち切り、何も反映しない
- `ctx.choose(…, { disabled: { yes: '理由' } })` で押せない選択肢と理由を渡す（`null`・`undefined` は押せる）
- 乱数は `ctx.random()`（ゲームでは `Math.random`、エディタでは種を決めた乱数）。シーンの中で `Math.random` は使わない
- **状況**（5 つ目の引数）: 流れの分岐を通る場面を、名前を付けて宣言する（「雇える」「金が足りない」「断られる」）。エディタは状況ごとに経路を出し、通し再生の始まりにする。分岐を足したら、そこを通る状況も足す
- **重ね**（6 つ目の引数）: 状況とは別の軸で分かれる場面（「経緯」: 初めて・前に全滅させた…）を、軸 → 選択肢で宣言する。選択肢の `apply(state, input)` が状況の状態に、流れの入力に合わせて重ねる（エディタで入力の騎士を替えても、その騎士に重なる）。最初の選択肢が既定。エディタは状況と軸ごとの選択肢を掛け合わせて経路を出し、通し再生する
- すべての状況とすべての重ねの組み合わせを合わせてすべてのブロックを通ること（ゲームの初期状態から作れること）を、親の `npm test` が確かめる
- 新しいシーンは、親の `src/dialogue/index.ts` の `SCENES` に足す

## API（`src/index.ts`）

| もの | 内容 |
| --- | --- |
| `validateScript(json, catalog?)` | 台本の検査（知らない命令・欠けた項目・宣言していない変数・使っていない宣言は警告）。`catalog` を渡すと騎士 ID・曲・効果音・口調（エラー）と背景（警告）も照合する |
| `script.schema.json` | 手で書いた JSON Schema（VSCode の補完と検査）。口調の id は知らない（ゲームのテストで照合する） |
| `defineScene(script, input, run, sample?, situations?, layers?)`・`SceneContext` | シーンの定義 |
| `applyLayers(scene, state, input, picks?)`・`layerPicks`・`layerCombinations` | 重ね: 軸ごとに選んだ選択肢を状態に重ねる・選び方（無い軸は最初の選択肢）・すべての組み合わせ |
| `runScene(scene, input, { state, player, random?, replay?, onChoose?, onPlay?, onLine?, tones? })` | シーンを流し、最後の状態を返す。`replay` の選択の履歴までは演出を飛ばして流し直す。`tones` は変数の騎士の口調の代わり（エディタ）。`onPlay` はブロックの再生ごと、`onLine` は文言を出すごと（ブロック・何番目のセリフか・どの文言か） |
| `explorePaths(scene, input, { state, providers, seeds?, limit? })` | 流れを、選択肢を総当たりし乱数の種を替えて実際に走らせ、通ったブロックと選択の木（`PathNode`）と通ったブロックの集合を返す |
| `reviewCells(script)`・`cellState(review, key, text)`・`withReview`・`formatReview` | 確認の記録。確認する文言（セリフの共通・口調別・騎士別、地の文、選択肢）の一覧、文言の今の状態（`ok`・`ng`・`fixed`）、記録の書き換えと書式 |
| `playBlock(script, block, vars, { player, tones? })` | 1 ブロックだけ再生する（エディタのプレビュー） |
| `DialoguePlayer`・`DialogueView` | 画面の状態と、それを描く React の部品（暗い幕・カットの中の背景と立ち絵・メッセージウィンドウ・選択肢・暗転・揺れ・光）。クリック・Enter・Space で文字送り（表示の途中なら全文を出す）、数字キーで選択。`modal`（既定）なら会話中のキーをすべて受ける |
| `DialogueProviders` | ゲームが渡すもの: 騎士（名前・口調・シート画像・セル・顔）・都市・背景の URL・BGM・効果音 |
| `ScriptedPlayer` | テスト用のプレイヤー（命令を記録し、選択肢は決めた順に選ぶ） |
| `formatScript(script)` | 決まった書式の JSON |

画面はイベント通知（norden-ui の `EventScreen`）と同じ組み方で、親の要素を暗い幕で覆い、中央にカット（背景と立ち絵。1680×720 の比で、真鍮の枠 `ImageFrame`）、その下にメッセージウィンドウ（名札付きの枠 `ThinFrameWithTitle`。名前は名札、顔は左、選択肢はセリフの下の `Button`）を置く。大きさは親の要素で決まる（コンテナの単位）。背景の画像もカットと同じ 1680×720 で作る。

## 確認の記録（`src/dialogue/review/<id>.json`）

セリフは LLM が書き、人はエディタで読んで、駄目なものだけ差し戻す（何も付けなければ良いものとして扱う）。差し戻しは台本とは別のファイルに、文言 1 つにつき 1 行で置く。

```json
{
  "greet/1/tone:wild_berserker": { "text": ["{company}の{merc.name}様だ。", "で、俺様に何の用だ？"], "comment": "偉そうすぎる" },
  "offer/0/tone:cool_female": { "text": "……", "comment": "値段を言っていない" }
}
```

- キー: セリフは `<ブロック>/<そのブロックで何番目のセリフか（0 から。say・name・narrate だけを数える）>/<文言>`。文言は `text`（共通）・`tone:<口調>`・`char:<騎士 ID>`。選択肢は `choice:<名前>/<キー>`
- 記録のある文言が差し戻し。`comment` は理由、`text` は差し戻したときの文言で、台本の文言がこれと同じ間は「差し戻し」、違えば「書き直し済み」として扱う
- 差し戻しを直すとき: `comment` を読んで台本の文言を書き直す。記録は消さない（エディタに「書き直し済み」と前の理由が出て、人が見て「OK」を押すと消える。もう一度 ✗ なら新しい文言で差し戻しになる）
- 台本に無くなった文言の記録は、エディタが次に書くときに落とす。書式は `formatReview`（親の `npm test` が確かめる）

## エディタ

- 左: シーンの一覧（エラーの数。直して保存していないものに ●）
- 中央の上: 経路。状況（と、重ねがあれば軸ごとの選択肢）を選ぶと、その組み合わせで流れを実際に走らせて通ったブロックと選択を木で出す（読むだけ）。押せない選択肢は理由と一緒に、乱数や状態で分かれるところはそう書いて出す。ブロック名を押すと台本のそのブロックへ飛ぶ。どの組み合わせからも通らないブロックは警告する
- 差し戻し: 文言ごとの ✗ で差し戻し、理由を書く（もう一度押すと取り消す）。押したときに `src/dialogue/review/<id>.json` に書く（台本の保存とは別）。差し戻しの後で書き直された文言には「↻ 書き直し済み」と前の理由が出て、「OK」で消す。シーンの一覧・経路のブロック・ブロックの見出しに、差し戻し（✗）と書き直し済み（↻）の数
- 中央: 台本。ブロックごとに命令を 1 行ずつ並べ、話し手は顔と名前で出す（`$merc` はプレビューの変数に選んだ騎士の顔）。検査のエラー・警告を命令の下に出す。`tones` を持つ行に「◆ 口調別」、`characters` を持つ行に「◆ 騎士別」、題の下にシーンで書き分けた口調の一覧
- 直せるもの: 題・セリフの文言（空行でページを分ける）・口調別の文言（口調の追加・削除）・話し手（騎士の名前から選ぶ）・名前だけの話し手の名前・地の文・選択肢の文言。命令やブロックの追加・削除・並べ替えは JSON を直接直す
- 保存（Ctrl+S）: dev サーバーのプラグイン（`PUT /api/dialogue/<id>`。`editor/server/dialoguePlugin.ts`）が決まった書式で書く。差分は直した行だけ。書いたファイルは HMR でエディタにも開いているゲームにも反映される。VSCode で JSON を直してもそのまま反映される（直している途中なら「ファイルが外で変わりました」と出る）
- 右: プレビュー
  - ブロックの再生: 変数に仮の値を選んで（騎士は一覧から、数は入力）、ブロックの ▶ で再生する。騎士の変数ごとに口調を選び直せる（騎士の口調より優先。「口調なし」で共通の文言）
  - いまの文言: 再生中に出ているセリフがどの文言か（ブロックと口調）を出し、その場で ✗ を付けられる
  - 書き直しを順に再生（書き直し済みがあるとき）: その文言のあるブロックを、その文言が出る口調・騎士で順に再生する（ブロックごと。流れは通さない）
  - 通し再生: 流れごと、選んだ状況の状態（ゲームの初期状態 `createInitialState()` から状況の `setup` が作ったもの）に、選んだ重ねをいまの入力に合わせて重ねて再生する。入力の既定は状況のもの。選択肢は手で選び、終わると状態の変化（金・物資・兵・フラグ・騎士の所属・傭兵の契約）を出す。選択の履歴の「ここから選び直す」で、そこまでを同じ乱数の種で流し直す
  - 背景の画像が無ければ、仮のグラデーションに背景の名前を重ねて出す
