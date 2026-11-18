import { buildSketch, transposePassage, type Passage } from '../../sketch.ts'
import type { CompositionStudy } from '../../study.ts'
import { hunterSurveyHook } from './hooks-001.ts'

// 戦略画面のBGMその7「カルタ書院」 — 主題の展開 02。
// 派生元: carta-hook-hunter-survey（「狩人の測量帳」、ニ長調・♩=126・4/4）。
// 前回（themes-001）の「主題の繰り返しが目立つ」「9〜12小節でガラッと変えてほしい」「主調の高まりは悪くない」
// という感想を受け、同じ2小節リズム型の反復を避け、9〜12小節でリズム・音域・和声の景色を大きく切り替える。

type Voicing = readonly string[]
const ch = (v: Voicing) => v.join('+')

const comp44 = (v: Voicing) => {
  const c = ch(v)
  return `v58 ${c}:1 r:.5 v48 ${c}:.5 r:.5 v52 ${c}:.5 v46 ${c}:1`
}

const pulse44 = (v: Voicing) => {
  const c = ch(v)
  return `v56 ${c}:.5 v42 ${c}:.5 ${c}:.5 ${c}:.5 v52 ${c}:.5 v42 ${c}:.5 ${c}:.5 ${c}:.5`
}

const stride44 = (v: Voicing) => {
  const c = ch(v)
  return `v58 ${c}:1 v44 ${c}:1 v52 ${c}:1 v44 ${c}:1`
}

const driveBass44 = (root: string, fifth: string) => `${root}:1.5 ${root}:.5 ${fifth}:1 ${root}:1`
const pedalBounce44 = (low: string, high: string) => `${low}:1.5 ${low}:.5 ${low}:1 ${high}:1`
const halfBass44 = (a: string, b: string) => `${a}:2 ${b}:2`
const walkBass44 = (a: string, b: string, c: string, d: string) => `${a}:1 ${b}:1 ${c}:1 ${d}:1`

// ==========================================
// 案1: 5〜8小節は全音上（ホ長調）へ移り、9〜12小節で大きく伸び上がる
// ==========================================

const eMajorSoar: Passage = {
  chords: ['C#m7', 'Amaj7', 'F#m7', 'B7sus4'],
  melody: [
    'v92 E5:2 v86 G#5:1 v84 A5:.5 B5:.5',
    'v96 C#6:3 r:1',
    'v92 B5:1.5 v86 A5:.5 v88 G#5:1 F#5:1',
    'v94 B5:3 r:1',
  ],
  harmony: [
    pulse44(['G#3', 'B3', 'E4']),
    pulse44(['G#3', 'C#4', 'E4']),
    pulse44(['A3', 'C#4', 'E4']),
    stride44(['A3', 'B3', 'E4']),
  ],
  bass: [
    driveBass44('C#2', 'G#2'),
    driveBass44('A1', 'E2'),
    driveBass44('F#2', 'C#3'),
    halfBass44('B1', 'F#2'),
  ],
}

const eMajorToDReturn: Passage = {
  chords: ['Gmaj7', 'A/G', 'F#m7', 'Asus4'],
  melody: [
    'v92 A5:1.5 v86 G5:.5 v88 F#5:1 D5:1',
    'v90 E5:2 v86 A5:2',
    'v88 F#5:1.5 v84 E5:.5 v86 D5:1 C#5:1',
    'v90 E5:3 r:1',
  ],
  harmony: [
    comp44(['F#3', 'B3', 'D4']),
    comp44(['E3', 'A3', 'C#4']),
    comp44(['F#3', 'A3', 'C#4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('G2', 'D3'),
    pedalBounce44('G2', 'D3'),
    driveBass44('F#2', 'C#3'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 案2: 5〜8小節は主調の高まりを描き、9〜12小節でヘ長調へ鮮やかに飛び出す
// ==========================================

const homeArchLift: Passage = {
  chords: ['Bm7', 'Gmaj7', 'Em7', 'Asus4'],
  melody: [
    'v90 F#5:1 v86 G5:1 v92 A5:2',
    'v96 B5:2.5 v88 A5:.5 G5:.5 F#5:.5',
    'v90 G5:1.5 v86 F#5:.5 v88 E5:1 D5:1',
    'v92 E5:3 r:1',
  ],
  harmony: [
    comp44(['F#3', 'A3', 'D4']),
    comp44(['F#3', 'B3', 'D4']),
    comp44(['G3', 'B3', 'D4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('B1', 'F#2'),
    driveBass44('G2', 'D3'),
    driveBass44('E2', 'B2'),
    halfBass44('A1', 'E2'),
  ],
}

const fMajorBurst: Passage = {
  chords: ['Fmaj7', 'Dm7', 'Bbmaj7', 'C7sus4'],
  melody: [
    'v92 A5:1.5 v88 Bb5:.5 v96 C6:2',
    'v92 Bb5:1 v86 A5:.5 G5:.5 v90 F5:2',
    'v90 G5:1.5 v86 A5:.5 v94 Bb5:2',
    'v96 C6:3 r:1',
  ],
  harmony: [
    pulse44(['E3', 'A3', 'C4']),
    pulse44(['F3', 'A3', 'C4']),
    pulse44(['F3', 'A3', 'D4']),
    stride44(['G3', 'Bb3', 'C4']),
  ],
  bass: [
    driveBass44('F2', 'C3'),
    driveBass44('D2', 'A2'),
    driveBass44('Bb1', 'F2'),
    halfBass44('C2', 'G2'),
  ],
}

const fToDReturn: Passage = {
  chords: ['Bbmaj7', 'C/Bb', 'Am7', 'Asus4'],
  melody: [
    'v92 D6:1.5 v88 C6:.5 v90 Bb5:1 A5:1',
    'v92 G5:2 v86 C6:2',
    'v90 A5:1.5 v86 G5:.5 v88 F5:1 E5:1',
    'v90 E5:3 r:1',
  ],
  harmony: [
    comp44(['F3', 'A3', 'D4']),
    comp44(['E3', 'G3', 'C4']),
    comp44(['E3', 'G3', 'C4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('Bb1', 'F2'),
    pedalBounce44('Bb1', 'Bb2'),
    driveBass44('A1', 'E2'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 案3: 5〜8小節で半音上（変ホ長調）へ滑り、9〜12小節で視界を開いて駆け上がる
// ==========================================

const gLiftContrast: Passage = {
  chords: ['Gmaj7', 'A6', 'Bm7', 'F#m7'],
  melody: [
    'v94 B5:2 v88 A5:1 G5:1',
    'v92 F#5:3 v86 D5:1',
    'v90 G5:1.5 v86 F#5:.5 v88 E5:1 v94 B5:1',
    'v92 A5:3 r:1',
  ],
  harmony: [
    pulse44(['F#3', 'B3', 'D4']),
    pulse44(['E3', 'A3', 'C#4']),
    pulse44(['F#3', 'A3', 'D4']),
    stride44(['F#3', 'A3', 'C#4']),
  ],
  bass: [
    driveBass44('G2', 'D3'),
    driveBass44('A2', 'E3'),
    driveBass44('B1', 'F#2'),
    halfBass44('F#2', 'C#3'),
  ],
}

const gLiftReturn: Passage = {
  chords: ['Em7', 'A7sus4', 'Dadd9', 'Asus4'],
  melody: [
    'v90 G5:1.5 v86 F#5:.5 v88 E5:1 D5:1',
    'v92 E5:2 v88 A5:2',
    'v90 F#5:1.5 v86 E5:.5 v88 D5:1 E5:1',
    'v92 E5:3 r:1',
  ],
  harmony: [
    comp44(['G3', 'B3', 'D4']),
    comp44(['G3', 'A3', 'D4']),
    comp44(['F#3', 'A3', 'E4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('E2', 'B2'),
    halfBass44('A1', 'E2'),
    walkBass44('D2', 'F#2', 'A2', 'F#2'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 案4: 5〜8小節でロ短調へ影を落とし、9〜12小節でホ長調へ解放する
// ==========================================

const bMinorShadow: Passage = {
  chords: ['Bm9', 'Gmaj7', 'Em7', 'F#sus4'],
  melody: [
    'v88 D5:1 v84 E5:1 v86 F#5:.5 G5:.5 v90 A5:1',
    'v92 F#5:3 r:1',
    'v88 G5:1 v84 F#5:1 v86 E5:.5 D5:.5 v88 E5:1',
    'v90 F#5:3 r:1',
  ],
  harmony: [
    comp44(['D3', 'F#3', 'C#4']),
    comp44(['D3', 'G3', 'B3']),
    comp44(['E3', 'G3', 'B3']),
    stride44(['E3', 'F#3', 'B3']),
  ],
  bass: [
    driveBass44('B1', 'F#2'),
    driveBass44('G2', 'D3'),
    driveBass44('E2', 'B2'),
    halfBass44('F#1', 'C#2'),
  ],
}

const eMajorRelease: Passage = {
  chords: ['Emaj7', 'B/D#', 'C#m7', 'Aadd9'],
  melody: [
    'v92 G#5:2 v96 B5:1 v90 G#5:1',
    'v92 F#5:3 v86 E5:1',
    'v90 E5:1.5 v86 F#5:.5 v88 G#5:1 v94 B5:1',
    'v92 A5:3 r:1',
  ],
  harmony: [
    pulse44(['G#3', 'B3', 'D#4']),
    pulse44(['F#3', 'B3', 'D#4']),
    pulse44(['G#3', 'B3', 'E4']),
    stride44(['E3', 'A3', 'B3']),
  ],
  bass: [
    driveBass44('E2', 'B2'),
    driveBass44('D#2', 'B2'),
    driveBass44('C#2', 'G#2'),
    halfBass44('A1', 'E2'),
  ],
}

const eReleaseReturn: Passage = {
  chords: ['F#m7', 'B7/D#', 'Em7', 'Asus4'],
  melody: [
    'v90 A5:1.5 v86 G#5:.5 v88 F#5:1 E5:1',
    'v90 F#5:2 v86 B5:2',
    'v88 G5:1.5 v84 F#5:.5 v86 E5:1 D5:1',
    'v90 E5:3 r:1',
  ],
  harmony: [
    comp44(['A3', 'C#4', 'E4']),
    comp44(['A3', 'B3', 'D#4']),
    comp44(['G3', 'B3', 'D4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('F#2', 'C#3'),
    driveBass44('D#2', 'B2'),
    driveBass44('E2', 'B2'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 4案の CompositionStudy 配列（すべて 16小節）
// ==========================================

export const hunterSurveyDevelopments02: CompositionStudy[] = [
  buildSketch({
    id: 'carta-theme2-hunter-e-soar',
    title: '狩人の測量帳 — ホ長調へ移り、9小節目で大きく伸び上がる',
    description:
      'ニ長調 · ♩=126 · 4/4。5〜8小節を全音上（ホ長調）へ移したあと、9〜12小節でリズムを長い伸ばしと上行に変えて C#6 へ大きく歌い上げ、Gmaj7→F#m7→Em7→Asus4 で戻る',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'フック', intention: '選ばれたフック「狩人の測量帳」をそのまま置く', passage: hunterSurveyHook },
      { label: '平行移動（全音上）', intention: '5〜8小節をホ長調へ移して視点を変える', passage: transposePassage(hunterSurveyHook, 2) },
      { label: '9〜12小節の開放', intention: '反復を断ち切り、ロングトーンと上行で C#6 の山場を作る', passage: eMajorSoar },
      { label: '主調への帰着', intention: 'Gmaj7→A/G→F#m7→Asus4 と機能的にニ長調へ戻る', passage: eMajorToDReturn },
    ],
  }),
  buildSketch({
    id: 'carta-theme2-hunter-home-lift-f',
    title: '狩人の測量帳 — 主調の高まりから9小節目でヘ長調へ飛ぶ',
    description:
      'ニ長調 · ♩=126 · 4/4。5〜8小節は主調のまま Bm7→Gmaj7 で B5 へ伸び上がり、9〜12小節で一気にヘ長調（Fmaj7→Dm7→Bbmaj7→C7sus4）へ飛び出して歌い、Am7→Asus4 で戻る',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'フック', intention: '選ばれたフック「狩人の測量帳」をそのまま置く', passage: hunterSurveyHook },
      { label: '主調の高まり', intention: '反復を避けた上行アーチで B5 まで高める', passage: homeArchLift },
      { label: '9〜12小節の転調', intention: 'ヘ長調へ鮮やかに飛び出し、C6 を頂点に大きく歌う', passage: fMajorBurst },
      { label: '主調への帰着', intention: 'Bbmaj7→C/Bb→Am7→Asus4 で無理なくニ長調へ返す', passage: fToDReturn },
    ],
  }),
  buildSketch({
    id: 'carta-theme2-hunter-chromatic-turn',
    title: '狩人の測量帳 — 半音上から9小節目で一気に視界を開く',
    description:
      'ニ長調 · ♩=126 · 4/4。5〜8小節で半音上（変ホ長調）の不思議な陰りを挟み、9〜12小節でニ長調の IV（Gmaj7→A6→Bm7→F#m7）へ一気に駆け上がって解放する',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'フック', intention: '選ばれたフック「狩人の測量帳」をそのまま置く', passage: hunterSurveyHook },
      { label: '平行移動（半音上）', intention: '5〜8小節を変ホ長調へ移し、測量帳の謎めきを強める', passage: transposePassage(hunterSurveyHook, 1) },
      { label: '9〜12小節の解放', intention: 'Gmaj7→A6→Bm7 でリズムと伴奏を一新して視界を開く', passage: gLiftContrast },
      { label: '主調への帰着', intention: 'Em7→A7sus4→Dadd9→Asus4 と王道の解決で閉じる', passage: gLiftReturn },
    ],
  }),
  buildSketch({
    id: 'carta-theme2-hunter-minor-twist',
    title: '狩人の測量帳 — ロ短調の影から9小節目でホ長調へ開く',
    description:
      'ニ長調 · ♩=126 · 4/4。5〜8小節で平行短調のロ短調（Bm9→Gmaj7→Em7→F#sus4）へ静かに潜り、9〜12小節でホ長調（Emaj7→B/D#→C#m7→Aadd9）へ劇的に開放してから戻る',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'フック', intention: '選ばれたフック「狩人の測量帳」をそのまま置く', passage: hunterSurveyHook },
      { label: 'ロ短調の陰り', intention: '上行形の動機で静かに問いかけ、9小節目の転換に備える', passage: bMinorShadow },
      { label: '9〜12小節の解放', intention: 'ホ長調へ一気に開き、2拍・3拍の長音で伸びやかに歌う', passage: eMajorRelease },
      { label: '主調への帰着', intention: 'F#m7→B7/D#→Em7→Asus4 でニ長調の半終止へ戻す', passage: eReleaseReturn },
    ],
  }),
]
