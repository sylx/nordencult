import { buildSketch, type Passage } from '../../sketch.ts'
import type { CompositionStudy } from '../../study.ts'
import { hunterSurveyDevelopments02 } from './themes-002.ts'

// 戦略画面のBGMその7「カルタ書院」 — 構成案 01。
// 派生元: carta-theme2-hunter-home-lift-f（「狩人の測量帳 — 主調の高まりから9小節目でヘ長調へ飛ぶ」）。
// 主題と同じ簡潔な編成（ピアノ旋律・ピアノ和声・アコースティックベース）で、
// 形式（部分の並びと長さ）、対比部の調・和声・リズム、山場の位置が大きく異なる 3 案を構成する。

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

const tresillo44 = (v: Voicing) => `v58 ${ch(v)}:1.5 v48 ${ch(v)}:1.5 v54 ${ch(v)}:1`

const cycle44 = (v: Voicing) =>
  `v52 ${v[0]}:.5 v44 ${v[1]}:.5 ${v[2]}:.5 v48 ${v[0]}:.5 v44 ${v[1]}:.5 ${v[2]}:.5 v48 ${v[0]}:.5 v44 ${v[1]}:.5`

const offbeat44 = (v: Voicing) => {
  const c = ch(v)
  return `r:.5 v52 ${c}:.5 r:.5 v46 ${c}:.5 r:.5 v52 ${c}:.5 r:.5 v46 ${c}:.5`
}

const driveBass44 = (root: string, fifth: string) => `${root}:1.5 ${root}:.5 ${fifth}:1 ${root}:1`
const pedalBounce44 = (low: string, high: string) => `${low}:1.5 ${low}:.5 ${low}:1 ${high}:1`
const halfBass44 = (a: string, b: string) => `${a}:2 ${b}:2`
const tresilloBass44 = (a: string, b: string, c: string) => `${a}:1.5 ${b}:1.5 ${c}:1`

// 選ばれた主題（16小節）をそのまま Passage として取り出す
const selectedThemeSection = hunterSurveyDevelopments02[1].song.sections[0]
const themePassage: Passage = {
  chords: selectedThemeSection.chords,
  melody: selectedThemeSection.parts.melody,
  harmony: selectedThemeSection.parts.harmony,
  bass: selectedThemeSection.parts.bass,
}

// ==========================================
// 案1: Intro–A–B（ロ短調の写本室）–A′（D6 の山場）–Coda（34小節）
// ==========================================

const archIntro: Passage = {
  chords: ['Dadd9', 'C6/D'],
  melody: [
    'r:4',
    'r:2 v84 A4:1 D5:1',
  ],
  harmony: [
    tresillo44(['F#3', 'A3', 'E4']),
    tresillo44(['E3', 'G3', 'C4']),
  ],
  bass: [
    pedalBounce44('D2', 'D3'),
    pedalBounce44('D2', 'A2'),
  ],
}

const archBBMinor: Passage = {
  chords: ['Bm(add9)', 'Gmaj7', 'Em9', 'F#sus4', 'Bm(add9)', 'Aadd9', 'Gmaj7', 'F#sus4'],
  melody: [
    'v86 F#4:2 v84 A4:1.5 B4:.5',
    'v90 D5:2 v86 C#5:2',
    'v88 B4:2 v84 G4:1.5 A4:.5',
    'v90 B4:2 v86 C#5:2',
    'v88 D5:2 v84 F#5:1.5 E5:.5',
    'v92 C#5:2 v86 A4:2',
    'v88 B4:1.5 C#5:.5 D5:1 E5:1',
    'v90 D5:2 v86 C#5:2',
  ],
  harmony: [
    cycle44(['D3', 'F#3', 'C#4']),
    cycle44(['D3', 'G3', 'B3']),
    cycle44(['E3', 'G3', 'F#4']),
    cycle44(['E3', 'F#3', 'B3']),
    cycle44(['D3', 'F#3', 'C#4']),
    cycle44(['E3', 'A3', 'B3']),
    cycle44(['D3', 'G3', 'B3']),
    cycle44(['E3', 'F#3', 'B3']),
  ],
  bass: [
    halfBass44('B1', 'F#2'),
    halfBass44('G2', 'D3'),
    halfBass44('E2', 'B2'),
    halfBass44('F#1', 'C#2'),
    halfBass44('B1', 'F#2'),
    halfBass44('A1', 'E2'),
    halfBass44('G2', 'D3'),
    halfBass44('F#1', 'C#2'),
  ],
}

const archAPrimeClimax: Passage = {
  chords: ['Dadd9', 'Bm7', 'Gmaj7', 'A6', 'Bm7', 'Asus4'],
  melody: [
    'v92 A5:1 v86 F#5:1 v88 G5:.5 A5:.5 v94 B5:1',
    'v94 A5:2 v88 F#5:1 G5:1',
    'v92 B5:1 v86 C#6:.5 D6:.5 v96 D6:1.5 v90 B5:.5',
    'v94 C#6:2 v88 A5:1 B5:1',
    'v92 A5:1 v86 G5:.5 F#5:.5 v90 E5:1 D5:1',
    'v92 E5:3 r:1',
  ],
  harmony: [
    pulse44(['F#3', 'A3', 'E4']),
    pulse44(['F#3', 'A3', 'D4']),
    pulse44(['F#3', 'B3', 'D4']),
    pulse44(['E3', 'A3', 'C#4']),
    pulse44(['F#3', 'A3', 'D4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('D2', 'A2'),
    driveBass44('B1', 'F#2'),
    driveBass44('G2', 'D3'),
    driveBass44('A2', 'E3'),
    driveBass44('B1', 'F#2'),
    halfBass44('A1', 'E2'),
  ],
}

const archCoda: Passage = {
  chords: ['Bbmaj7', 'Asus4'],
  melody: [
    'v88 F5:2 v84 D5:1 C5:1',
    'v86 E5:3 r:1',
  ],
  harmony: [
    tresillo44(['F3', 'A3', 'D4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    halfBass44('Bb1', 'F2'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 案2: A–B（ト長調リディアの川辺）–C（変イ長調の密書）–A′（帰還）（32小節）
// ==========================================

const rondoBGLydian: Passage = {
  chords: ['Gmaj7', 'A/G', 'F#m7', 'Bm7', 'Em9', 'Asus4'],
  melody: [
    'v90 B4:1.5 C#5:.5 v92 D5:1 E5:1',
    'v94 F#5:2 v88 C#5:2',
    'v90 D5:1.5 E5:.5 v92 F#5:1 A5:1',
    'v94 F#5:2 v88 D5:2',
    'v90 E5:1.5 F#5:.5 v92 G5:1 B5:1',
    'v92 A5:3 r:1',
  ],
  harmony: [
    tresillo44(['F#3', 'B3', 'D4']),
    tresillo44(['E3', 'A3', 'C#4']),
    tresillo44(['F#3', 'A3', 'C#4']),
    tresillo44(['F#3', 'A3', 'D4']),
    tresillo44(['G3', 'B3', 'F#4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    tresilloBass44('G2', 'G2', 'D3'),
    tresilloBass44('G2', 'G2', 'E3'),
    tresilloBass44('F#2', 'F#2', 'C#3'),
    tresilloBass44('B1', 'B1', 'F#2'),
    tresilloBass44('E2', 'E2', 'B2'),
    halfBass44('A1', 'E2'),
  ],
}

const rondoCAbMajor: Passage = {
  chords: ['Abadd9/Bb', 'Abmaj7/Eb', 'Bbm7', 'Dbmaj7', 'Ebm7', 'Asus4'],
  melody: [
    'v90 C5:1 v86 Eb5:.5 F5:.5 v94 Bb5:2',
    'v92 G5:2 v86 Eb5:2',
    'v90 F5:1 v86 Ab5:.5 Bb5:.5 v94 C6:2',
    'v96 Db6:2 v90 Ab5:2',
    'v92 Bb5:1.5 Ab5:.5 v88 Gb5:1 F5:1',
    'v90 E5:3 r:1',
  ],
  harmony: [
    pulse44(['Eb3', 'Ab3', 'Bb3']),
    pulse44(['Eb3', 'G3', 'C4']),
    pulse44(['F3', 'Ab3', 'Db4']),
    pulse44(['F3', 'Ab3', 'C4']),
    pulse44(['Gb3', 'Bb3', 'Db4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('Bb2', 'F2'),
    driveBass44('Eb2', 'Bb2'),
    driveBass44('Bb1', 'F2'),
    driveBass44('Db2', 'Ab2'),
    driveBass44('Eb2', 'Bb2'),
    halfBass44('A1', 'E2'),
  ],
}

const rondoAPrimeClose: Passage = {
  chords: ['Dadd9', 'C6/D', 'Gmaj7', 'Asus4'],
  melody: [
    'v90 F#5:1 v86 D5:1 v84 E5:.5 F#5:.5 v88 A5:1',
    'v92 G5:2 v86 E5:2',
    'v88 F#5:1.5 E5:.5 v86 D5:1 B4:1',
    'v90 E5:3 r:1',
  ],
  harmony: [
    comp44(['F#3', 'A3', 'E4']),
    comp44(['E3', 'G3', 'C4']),
    comp44(['F#3', 'B3', 'D4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('D2', 'A2'),
    pedalBounce44('D2', 'D3'),
    driveBass44('G2', 'D3'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 案3: Intro（4小節）–A–B（嬰ハ短調の囁き）–C（ホ長調の大展開）–A′（静かな帰着）（36小節）
// ==========================================

const gradualIntro: Passage = {
  chords: ['Dadd9', 'Bbmaj7', 'C6/D', 'Asus4'],
  melody: [
    'v84 A4:3 v80 F#4:1',
    'v86 F4:3 v82 D4:1',
    'v84 E4:4',
    'r:2 v84 A4:1 D5:1',
  ],
  harmony: [
    cycle44(['F#3', 'A3', 'E4']),
    cycle44(['F3', 'A3', 'D4']),
    cycle44(['E3', 'G3', 'C4']),
    cycle44(['E3', 'A3', 'D4']),
  ],
  bass: [
    halfBass44('D2', 'A2'),
    halfBass44('Bb1', 'F2'),
    halfBass44('D2', 'A2'),
    halfBass44('A1', 'E2'),
  ],
}

const gradualBCSharpMinor: Passage = {
  chords: ['C#m(add9)', 'Amaj7', 'F#m7', 'G#sus4'],
  melody: [
    'v86 G#4:1 v84 B4:1 C#5:1 D#5:1',
    'v90 E5:2.5 v86 C#5:.5 B4:1',
    'v88 A4:1 v84 B4:1 C#5:1 E5:1',
    'v90 D#5:2 v86 G#4:2',
  ],
  harmony: [
    offbeat44(['G#3', 'C#4', 'D#4']),
    offbeat44(['G#3', 'C#4', 'E4']),
    offbeat44(['A3', 'C#4', 'E4']),
    offbeat44(['G#3', 'C#4', 'D#4']),
  ],
  bass: [
    driveBass44('C#2', 'G#2'),
    driveBass44('A1', 'E2'),
    driveBass44('F#2', 'C#3'),
    halfBass44('G#1', 'D#2'),
  ],
}

const gradualCEMajorClimax: Passage = {
  chords: ['Emaj7', 'B/D#', 'C#m7', 'Aadd9', 'F#m7', 'B7', 'Gmaj7', 'Asus4'],
  melody: [
    'v92 G#5:2 v96 B5:1 v90 G#5:1',
    'v92 F#5:3 v86 E5:1',
    'v90 E5:1.5 F#5:.5 v94 G#5:1 B5:1',
    'v96 C#6:2 v90 A5:2',
    'v92 A5:1.5 G#5:.5 v90 F#5:1 E5:1',
    'v92 F#5:2 v88 B5:2',
    'v92 B5:1.5 A5:.5 v88 G5:1 F#5:1',
    'v90 E5:3 r:1',
  ],
  harmony: [
    pulse44(['G#3', 'B3', 'D#4']),
    pulse44(['F#3', 'B3', 'D#4']),
    pulse44(['G#3', 'B3', 'E4']),
    pulse44(['E3', 'A3', 'B3']),
    pulse44(['A3', 'C#4', 'E4']),
    pulse44(['A3', 'B3', 'D#4']),
    pulse44(['F#3', 'B3', 'D4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('E2', 'B2'),
    driveBass44('D#2', 'B2'),
    driveBass44('C#2', 'G#2'),
    driveBass44('A1', 'E2'),
    driveBass44('F#2', 'C#3'),
    driveBass44('B1', 'F#2'),
    driveBass44('G2', 'D3'),
    halfBass44('A1', 'E2'),
  ],
}

const gradualAPrimeClose: Passage = {
  chords: ['Dadd9', 'Gmaj7/D', 'Bbmaj7', 'Asus4'],
  melody: [
    'v88 A5:1 v84 F#5:1 E5:.5 D5:.5 v86 E5:1',
    'v88 G5:2 v84 D5:2',
    'v86 F5:1.5 E5:.5 v84 D5:1 C5:1',
    'v88 E5:3 r:1',
  ],
  harmony: [
    stride44(['F#3', 'A3', 'E4']),
    stride44(['F#3', 'B3', 'D4']),
    stride44(['F3', 'A3', 'D4']),
    stride44(['E3', 'A3', 'D4']),
  ],
  bass: [
    pedalBounce44('D2', 'D3'),
    pedalBounce44('D2', 'D3'),
    driveBass44('Bb1', 'F2'),
    halfBass44('A1', 'E2'),
  ],
}

// ==========================================
// 3案の構成案（すべて 24小節以上・1ループ完結）
// ==========================================

export const cartaStructureCandidates: CompositionStudy[] = [
  buildSketch({
    id: 'carta-struct-arch-bminor',
    title: 'アーチ型: Intro–A–B（ロ短調の写本室）–A′（D6の山場）–Coda',
    description:
      'ニ長調 · ♩=126 · 4/4 · 34小節。短い前奏から主題を提示し、Bではロ短調の3音周期アルペジオで写本室の思索を描き、A′でD6の頂点へ登って短いCodaで還る',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'Intro', intention: 'Dadd9→C6/D の呼びかけで測量帳を開く', passage: archIntro },
      { label: 'A 主題', intention: '選ばれた主題「狩人の測量帳」をそのまま提示', passage: themePassage },
      { label: 'B 対比（ロ短調）', intention: '3音周期アルペジオの上で静かな書院の思索を歌う', passage: archBBMinor },
      { label: 'A′ 山場', intention: '主調に戻り、D6 の最高音へ駆け上がる', passage: archAPrimeClimax },
      { label: 'Coda', intention: 'Bbmaj7 の陰りを一瞬振り返り、Asus4 で頭へ繋ぐ', passage: archCoda },
    ],
    moments: [
      { bar: 19, beat: 0, pitches: ['B1', 'D3', 'F#4'], intention: 'B 部分のロ短調への転換と3音周期アルペジオ' },
      { bar: 29, beat: 2, pitches: ['D3', 'B3', 'D6'], intention: 'A′ の最高音 D6 の山場' },
    ],
  }),
  buildSketch({
    id: 'carta-struct-rondo-g-lydian',
    title: 'ロンド・旅情型: A–B（ト長調リディア）–C（変イ長調の密書）–A′',
    description:
      'ニ長調 · ♩=126 · 4/4 · 32小節。主題のあとBでト長調リディアの川辺を軽快に進み、Cで変イ長調（Abadd9/Bb）の密書へ大胆に飛んで山場を作り、A′で戻る',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'A 主題', intention: '選ばれた主題「狩人の測量帳」をそのまま提示', passage: themePassage },
      { label: 'B 対比（ト長調リディア）', intention: '3+3+2 の弾む和声でフルーエンの川辺を行く', passage: rondoBGLydian },
      { label: 'C 展開（変イ長調）', intention: 'Abadd9/Bb→Dbmaj7 で遠隔調へ飛び、中盤の謎めいた山場を描く', passage: rondoCAbMajor },
      { label: 'A′ 帰還', intention: '主題の動機を穏やかに結び直し、頭へ還る', passage: rondoAPrimeClose },
    ],
    moments: [
      { bar: 17, beat: 0, pitches: ['G2', 'B4', 'F#3'], intention: 'B 部分のト長調リディア（3+3+2）への展開' },
      { bar: 23, beat: 0, pitches: ['Bb2', 'C5', 'Eb3'], intention: 'C 部分の変イ長調（Abadd9/Bb）への遠隔転調' },
    ],
  }),
  buildSketch({
    id: 'carta-struct-gradual-emajor',
    title: '漸層型: Intro–A–B（嬰ハ短調の囁き）–C（ホ長調の大展開）–A′',
    description:
      'ニ長調 · ♩=126 · 4/4 · 36小節。4小節の前奏から主題に入り、Bの嬰ハ短調で息を潜めたあと、Cのホ長調（Emaj7→C#m7）で大きく視界を開いて山場を迎え、A′で静かに着地する',
    tempo: 126,
    meter: [4, 4],
    passages: [
      { label: 'Intro', intention: '3音周期アルペジオに乗せた4小節の静かな序奏', passage: gradualIntro },
      { label: 'A 主題', intention: '選ばれた主題「狩人の測量帳」をそのまま提示', passage: themePassage },
      { label: 'B 対比（嬰ハ短調）', intention: '裏拍刻みで情報戦の緊張をひそやかに描く', passage: gradualBCSharpMinor },
      { label: 'C 大展開（ホ長調）', intention: 'Emaj7 から C#6 へ一気に開き、終盤の山場を作る', passage: gradualCEMajorClimax },
      { label: 'A′ 帰着', intention: '主調の和声の中で主題の余韻を静かに閉じる', passage: gradualAPrimeClose },
    ],
    moments: [
      { bar: 21, beat: 0.5, pitches: ['C#2', 'G#3', 'D#4'], intention: 'B 部分の嬰ハ短調・裏拍刻みへの転換' },
      { bar: 25, beat: 0, pitches: ['E2', 'G#5', 'D#4'], intention: 'C 部分のホ長調（Emaj7）への解放' },
    ],
  }),
]
