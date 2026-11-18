import { buildSketch, transposePassage, type Passage } from '../../sketch.ts'
import type { CompositionStudy } from '../../study.ts'
import { hunterSurveyHook } from './hooks-001.ts'

// 戦略画面のBGMその7「カルタ書院」 — 主題の展開 01。
// 派生元: carta-hook-hunter-survey（「狩人の測量帳」、ニ長調・♩=126・4/4）。
// COMPOSING.md「展開の型」に従い、冒頭4小節は hunterSurveyHook をそのまま置き、
// 同じリズム型（♩ ♩ ♪♪ ♩ | 𝅗𝅥. 𝄽）を保ったまま、
// 言い直し・平行移動（transposePassage）・移動先への滞在・主調への帰着を4通りで比較する。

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

const driveBass44 = (root: string, fifth: string) => `${root}:1.5 ${root}:.5 ${fifth}:1 ${root}:1`
const pedalBounce44 = (low: string, high: string) => `${low}:1.5 ${low}:.5 ${low}:1 ${high}:1`
const halfBass44 = (a: string, b: string) => `${a}:2 ${b}:2`

// ==========================================
// 案1: 5小節目から全音上（ホ長調）へ平行移動し、8小節留まってから主調へ戻る
// ==========================================

const wholeStepStay: Passage = {
  chords: ['Eadd9', 'C#m7', 'Amaj7', 'Bsus4'],
  melody: [
    'v90 B5:1 v86 G#5:1 v84 F#5:.5 E5:.5 v88 G#5:1',
    'v94 A5:3 r:1',
    'v90 B5:1 v86 G#5:1 v84 F#5:.5 G#5:.5 v92 A5:1',
    'v96 B5:3 r:1',
  ],
  harmony: [
    comp44(['G#3', 'B3', 'F#4']),
    comp44(['G#3', 'B3', 'E4']),
    comp44(['G#3', 'C#4', 'E4']),
    comp44(['F#3', 'B3', 'E4']),
  ],
  bass: [
    driveBass44('E2', 'B2'),
    driveBass44('C#2', 'G#2'),
    driveBass44('A1', 'E2'),
    halfBass44('B1', 'F#2'),
  ],
}

const wholeStepReturn: Passage = {
  chords: ['Gmaj7', 'F#m7', 'Em7', 'Asus4'],
  melody: [
    'v90 B5:1 v86 G5:1 v84 F#5:.5 E5:.5 v88 D5:1',
    'v92 F#5:3 r:1',
    'v88 G5:1 v84 E5:1 v82 D5:.5 C#5:.5 v86 D5:1',
    'v90 E5:3 r:1',
  ],
  harmony: [
    comp44(['F#3', 'B3', 'D4']),
    comp44(['F#3', 'A3', 'C#4']),
    comp44(['G3', 'B3', 'D4']),
    comp44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('G2', 'D3'),
    driveBass44('F#2', 'C#3'),
    driveBass44('E2', 'B2'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 案2: 主調で言い直してから、9小節目から短3度上（ヘ長調）へ平行移動する
// ==========================================

const restateInD: Passage = {
  chords: ['Bm7', 'Aadd9/C#', 'Gmaj7', 'Aadd9'],
  melody: [
    'v90 A5:1 v86 F#5:1 v84 E5:.5 F#5:.5 v88 G5:1',
    'v92 A5:3 r:1',
    'v90 B5:1 v86 G5:1 v84 F#5:.5 E5:.5 v88 D5:1',
    'v92 E5:3 r:1',
  ],
  harmony: [
    pulse44(['F#3', 'A3', 'D4']),
    pulse44(['E3', 'A3', 'B3']),
    pulse44(['F#3', 'B3', 'D4']),
    pulse44(['E3', 'A3', 'B3']),
  ],
  bass: [
    driveBass44('B1', 'F#2'),
    driveBass44('C#2', 'A2'),
    driveBass44('G2', 'D3'),
    halfBass44('A1', 'E2'),
  ],
}

const minorThirdReturn: Passage = {
  chords: ['Bbmaj7', 'Cadd9', 'Em7', 'Asus4'],
  melody: [
    'v92 A5:1 v86 F5:1 v84 E5:.5 D5:.5 v88 F5:1',
    'v94 G5:3 r:1',
    'v90 G5:1 v86 E5:1 v84 D5:.5 C#5:.5 v88 D5:1',
    'v90 E5:3 r:1',
  ],
  harmony: [
    comp44(['F3', 'A3', 'D4']),
    comp44(['G3', 'C4', 'D4']),
    comp44(['G3', 'B3', 'D4']),
    comp44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('Bb1', 'F2'),
    driveBass44('C2', 'G2'),
    driveBass44('E2', 'B2'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 案3: 5小節目から全音下（ハ長調）へ平行移動し、8小節留まってから戻る
// ==========================================

const wholeStepDownStay: Passage = {
  chords: ['Cmaj7', 'Am9', 'Fmaj7', 'Gsus4'],
  melody: [
    'v90 G5:1 v86 E5:1 v84 D5:.5 C5:.5 v88 E5:1',
    'v92 G5:3 r:1',
    'v90 A5:1 v86 F5:1 v84 E5:.5 D5:.5 v88 C5:1',
    'v92 D5:3 r:1',
  ],
  harmony: [
    comp44(['E3', 'G3', 'B3']),
    comp44(['E3', 'G3', 'B3']),
    comp44(['E3', 'A3', 'C4']),
    comp44(['D3', 'G3', 'C4']),
  ],
  bass: [
    driveBass44('C2', 'G2'),
    driveBass44('A1', 'E2'),
    driveBass44('F2', 'C3'),
    halfBass44('G1', 'D2'),
  ],
}

const wholeStepDownReturn: Passage = {
  chords: ['Fmaj7', 'G6', 'Em7', 'Asus4'],
  melody: [
    'v90 A5:1 v86 F5:1 v84 E5:.5 D5:.5 v88 F5:1',
    'v94 G5:3 r:1',
    'v90 G5:1 v86 E5:1 v84 D5:.5 C#5:.5 v88 D5:1',
    'v92 E5:3 r:1',
  ],
  harmony: [
    pulse44(['E3', 'A3', 'C4']),
    pulse44(['E3', 'G3', 'B3']),
    pulse44(['G3', 'B3', 'D4']),
    pulse44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('F2', 'C3'),
    driveBass44('G2', 'D3'),
    driveBass44('E2', 'B2'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 案4: 平行移動せず、主調のまま言い直しと借用和音の変化で山場を作る
// ==========================================

const homeModalLift: Passage = {
  chords: ['Bm7', 'Gmaj7', 'Em9', 'Asus4'],
  melody: [
    'v90 A5:1 v86 F#5:1 v84 E5:.5 D5:.5 v88 F#5:1',
    'v94 B5:3 r:1',
    'v90 A5:1 v86 G5:1 v84 F#5:.5 E5:.5 v88 F#5:1',
    'v92 E5:3 r:1',
  ],
  harmony: [
    comp44(['F#3', 'A3', 'D4']),
    comp44(['F#3', 'B3', 'D4']),
    comp44(['G3', 'B3', 'F#4']),
    comp44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('B1', 'F#2'),
    driveBass44('G2', 'D3'),
    driveBass44('E2', 'B2'),
    halfBass44('A1', 'E2'),
  ],
}

const homeModalShadow: Passage = {
  chords: ['Bbmaj7', 'C6/D', 'Gmaj7', 'Dadd9'],
  melody: [
    'v92 A5:1 v86 F5:1 v84 D5:.5 C5:.5 v88 F5:1',
    'v94 G5:3 r:1',
    'v90 F#5:1 v86 D5:1 v84 E5:.5 F#5:.5 v88 E5:1',
    'v92 D5:3 r:1',
  ],
  harmony: [
    pulse44(['F3', 'A3', 'D4']),
    pulse44(['E3', 'G3', 'C4']),
    pulse44(['F#3', 'B3', 'D4']),
    pulse44(['F#3', 'A3', 'E4']),
  ],
  bass: [
    driveBass44('Bb1', 'F2'),
    pedalBounce44('D2', 'D3'),
    driveBass44('G2', 'D3'),
    halfBass44('D2', 'A2'),
  ],
}

const homeModalClose: Passage = {
  chords: ['Gmaj7', 'F#m7', 'Em7', 'Asus4'],
  melody: [
    'v90 B5:1 v86 G5:1 v84 F#5:.5 E5:.5 v88 D5:1',
    'v92 E5:3 r:1',
    'v88 G5:1 v84 E5:1 v82 D5:.5 C#5:.5 v86 D5:1',
    'v90 E5:3 r:1',
  ],
  harmony: [
    comp44(['F#3', 'B3', 'D4']),
    comp44(['F#3', 'A3', 'C#4']),
    comp44(['G3', 'B3', 'D4']),
    comp44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('G2', 'D3'),
    driveBass44('F#2', 'C#3'),
    driveBass44('E2', 'B2'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 4案の CompositionStudy 配列（すべて 16小節）
// ==========================================

export const hunterSurveyDevelopments: CompositionStudy[] = [
  buildSketch({
    id: 'carta-theme-hunter-whole-step',
    title: '狩人の測量帳 — 全音上（ホ長調）へ抜ける',
    description:
      'ニ長調 · ♩=126 · 4/4。5小節目で全音上（ホ長調）へ平行移動し、8小節留まって頂点 B5 を描いたのち、Gmaj7→F#m7→Em7→Asus4 で主調へ戻る',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'フック', intention: '選ばれたフック「狩人の測量帳」をそのまま置く', passage: hunterSurveyHook },
      { label: '平行移動（全音上）', intention: '5小節目からホ長調へ旋律と和声ごと移す', passage: transposePassage(hunterSurveyHook, 2) },
      { label: '移動先に留まる', intention: 'ホ長調に留まり、到達音を B5 へ上げて山場を作る', passage: wholeStepStay },
      { label: '主調への帰着', intention: 'IVmaj7 から順次下行し、Asus4 の半終止で頭へ戻る', passage: wholeStepReturn },
    ],
  }),
  buildSketch({
    id: 'carta-theme-hunter-restate-f',
    title: '狩人の測量帳 — 言い直してから短3度上（ヘ長調）へ',
    description:
      'ニ長調 · ♩=126 · 4/4。5〜8小節は主調のまま言い直して上へ開き、9小節目から短3度上（ヘ長調）へ平行移動して Bbmaj7→Cadd9 から戻る',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'フック', intention: '選ばれたフック「狩人の測量帳」をそのまま置く', passage: hunterSurveyHook },
      { label: '言い直し', intention: '主調のまま Bm7→Aadd9/C#→Gmaj7→Aadd9 へ言い直す', passage: restateInD },
      { label: '平行移動（短3度上）', intention: '9小節目からヘ長調へ移し、後半の色彩を変える', passage: transposePassage(hunterSurveyHook, 3) },
      { label: '帰着', intention: 'ヘ長調の Bbmaj7→Cadd9 を経て主調の Asus4 へ戻る', passage: minorThirdReturn },
    ],
  }),
  buildSketch({
    id: 'carta-theme-hunter-down-step',
    title: '狩人の測量帳 — 全音下（ハ長調）の陰りで深める',
    description:
      'ニ長調 · ♩=126 · 4/4。5小節目から全音下（ハ長調）へ平行移動し、8小節間落ち着いた探索を続けたあと Fmaj7→G6→Em7→Asus4 で戻る',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'フック', intention: '選ばれたフック「狩人の測量帳」をそのまま置く', passage: hunterSurveyHook },
      { label: '平行移動（全音下）', intention: '5小節目からハ長調へ移し、測量帳の奥行きを広げる', passage: transposePassage(hunterSurveyHook, -2) },
      { label: '移動先に留まる', intention: 'ハ長調に留まって Cmaj7→Am9→Fmaj7→Gsus4 と歩む', passage: wholeStepDownStay },
      { label: '主調への帰着', intention: 'Fmaj7→G6 から主調の Em7→Asus4 へ滑らかに戻る', passage: wholeStepDownReturn },
    ],
  }),
  buildSketch({
    id: 'carta-theme-hunter-modal-home',
    title: '狩人の測量帳 — 主調のまま借用和音で山場を作る',
    description:
      'ニ長調 · ♩=126 · 4/4。平行移動を使わず、主調の中で Bm7→Gmaj7→Em9 の高み B5 と Bbmaj7→C6/D の陰りを対比させて帰着する',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'フック', intention: '選ばれたフック「狩人の測量帳」をそのまま置く', passage: hunterSurveyHook },
      { label: '主調での高まり', intention: 'Bm7→Gmaj7 で頂点 B5 へ伸び、Em9→Asus4 で受ける', passage: homeModalLift },
      { label: '陰りの対比', intention: 'フックの Bbmaj7→C6/D を引き継いで Gmaj7→Dadd9 へ返す', passage: homeModalShadow },
      { label: '帰着', intention: 'Gmaj7→F#m7→Em7→Asus4 で頭へ自然につながる半終止', passage: homeModalClose },
    ],
  }),
]
