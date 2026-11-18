import { buildSketch, type Passage } from '../../sketch.ts'
import type { CompositionStudy } from '../../study.ts'

// 戦略画面のBGMその7「カルタ書院」 — フック集 01。
// カルタ書院（「知識は剣より強い」、フルーエンの河川交易とシルヴァの森林の耳と足、
// 写本・解読・情報戦）と、src/songs/source_midi/srb の和声・調性
// （add9, aug, sus2, sus4, maj7, bII, bIII, bVI, bVII, #IV, 保続低音・分数和音）を元に、
// 不思議なテイストのあるリズミカルなフックを 12 案作った。
//
// COMPOSING.md「フックの書き方」に従い、旋律のリズム型と輪郭を先に決めてから和声を付け、
// 2回目は同じリズム型で音高だけを変える。伸ばす音は拍頭に置き、和音の構成音か長7度・9度にする。

type Voicing = readonly string[]
const ch = (v: Voicing) => v.join('+')

// ---------- 伴奏の型 ----------

/** 4/4: 8分音符の和音刻み。1拍目と3拍目に軽いアクセント。 */
const pulse44 = (v: Voicing) => {
  const c = ch(v)
  return `v56 ${c}:.5 v42 ${c}:.5 ${c}:.5 ${c}:.5 v52 ${c}:.5 v42 ${c}:.5 ${c}:.5 ${c}:.5`
}

/** 4/4: 裏拍だけの軽い刻み。 */
const offbeat44 = (v: Voicing) => {
  const c = ch(v)
  return `r:.5 v52 ${c}:.5 r:.5 v46 ${c}:.5 r:.5 v52 ${c}:.5 r:.5 v46 ${c}:.5`
}

/** 4/4: 1拍目の和音と、2拍裏・4拍目の応答。 */
const comp44 = (v: Voicing) => {
  const c = ch(v)
  return `v58 ${c}:1 r:.5 v48 ${c}:.5 r:.5 v52 ${c}:.5 v46 ${c}:1`
}

/** 4/4: 3+3+2 の和音刻み。 */
const tresillo44 = (v: Voicing) => `v58 ${ch(v)}:1.5 v48 ${ch(v)}:1.5 v54 ${ch(v)}:1`

/** 4/4: 3声を8分で順に回すアルペジオ。3音周期が4拍子とずれて不思議な推進力を生む。 */
const cycle44 = (v: Voicing) =>
  `v54 ${v[0]}:.5 v44 ${v[1]}:.5 ${v[2]}:.5 v50 ${v[0]}:.5 v44 ${v[1]}:.5 ${v[2]}:.5 v50 ${v[0]}:.5 v44 ${v[1]}:.5`

/** 4/4: 4分音符ごとの堅実な刻み（2・4拍を少し軽く）。 */
const stride44 = (v: Voicing) => {
  const c = ch(v)
  return `v56 ${c}:1 v44 ${c}:1 v52 ${c}:1 v44 ${c}:1`
}

/** 3/4: 1拍目＋2拍裏・3拍目の軽やかな刻み。 */
const chime34 = (v: Voicing) => {
  const c = ch(v)
  return `v58 ${c}:1 r:.5 v46 ${c}:.5 v52 ${c}:1`
}

/** 3/4: 8分音符6つの軽快な刻み。 */
const pulse34 = (v: Voicing) => {
  const c = ch(v)
  return `v56 ${c}:.5 v42 ${c}:.5 v48 ${c}:.5 v42 ${c}:.5 v48 ${c}:.5 v42 ${c}:.5`
}

/** 6/8: 3+3 の流れる分散和音（合計3拍）。 */
const arp68 = (a: string, b: string, c: string) =>
  `v54 ${a}:.5 v44 ${b}:.5 ${c}:.5 v50 ${a}:.5 v44 ${b}:.5 ${c}:.5`

/** 12/8: 4つの付点4分拍を流れる分散和音（合計6拍）。 */
const flow128 = (a: string, b: string, c: string) =>
  `v54 ${a}:.5 v44 ${b}:.5 ${c}:.5 v48 ${b}:.5 v52 ${a}:.5 v44 ${b}:.5 ${c}:.5 v48 ${b}:.5 v52 ${a}:.5 v44 ${b}:.5 ${c}:.5 v48 ${b}:.5`

/** 5/4: 3+2 の和音刻み（合計5拍）。 */
const clave54 = (v: Voicing) => {
  const c = ch(v)
  return `v58 ${c}:1.5 v46 ${c}:1.5 v54 ${c}:1 v46 ${c}:1`
}

// ---------- 低音の型 ----------

const driveBass44 = (root: string, fifth: string) => `${root}:1.5 ${root}:.5 ${fifth}:1 ${root}:1`
const pedalBounce44 = (low: string, high: string) => `${low}:1.5 ${low}:.5 ${low}:1 ${high}:1`
const halfBass44 = (a: string, b: string) => `${a}:2 ${b}:2`
const tresilloBass44 = (a: string, b: string, c: string) => `${a}:1.5 ${b}:1.5 ${c}:1`
const bass34 = (low: string, fifth: string) => `${low}:2 ${fifth}:1`
const pedal34 = (low: string, high: string) => `${low}:1.5 ${high}:.5 ${low}:1`
const bass68 = (low: string, fifth: string) => `${low}:1.5 ${fifth}:1.5`
const bass128 = (a: string, b: string) => `${a}:3 ${b}:3`
const bass54 = (low: string, fifth: string) => `${low}:3 ${fifth}:2`

// ==========================================
// 12案の Passage 定義（すべて 4小節）
// ==========================================

// ---------- 01 カルタの写本室 ----------
// 拍子: 4/4, ♩=116, ニ短調。
// リズム型: ♩ ♪♪ ♩. ♪ | 𝅗𝅥. 𝄽 （2小節×2）。
// 和声: srb-03 の Fadd9→Faug→Dmadd9/F→F を再現し、3度保続 F2 の上で C→C#→D→C と半音階的に膨らむ不思議な響き。
export const cartaScriptoriumHook: Passage = {
  chords: ['Fadd9', 'Faug', 'Dmadd9/F', 'F'],
  melody: [
    'v86 G4:1 v84 A4:.5 C5:.5 v90 F5:1.5 v86 E5:.5',
    'v92 C#5:3 r:1',
    'v86 G4:1 v84 A4:.5 C5:.5 v90 F5:1.5 v86 E5:.5',
    'v94 D5:3 r:1',
  ],
  harmony: [
    offbeat44(['A3', 'C4', 'G4']),
    offbeat44(['A3', 'C#4', 'F4']),
    offbeat44(['A3', 'D4', 'E4']),
    offbeat44(['A3', 'C4', 'F4']),
  ],
  bass: [
    pedalBounce44('F2', 'F3'),
    pedalBounce44('F2', 'F3'),
    pedalBounce44('F2', 'F3'),
    halfBass44('F2', 'C3'),
  ],
}

// ---------- 02 フルーエンの川舟 ----------
// 拍子: 6/8, ♩=144（付点4分=96）, イ短調 / ドリア。
// リズム型: 𝄽 ♪♪ ♩ ♪ | ♩. ♩. （2小節×2）。弱起気味の2音から拍頭の長音へ着地する川面の揺れ。
// 和声: srb-04 / srb-09 の Amadd9/B→Cadd9→Esus2→Cmaj7。
export const fluenRiverboatHook: Passage = {
  chords: ['Amadd9/B', 'Cadd9', 'Esus2', 'Cmaj7'],
  melody: [
    'r:.5 v84 E5:.5 F#5:.5 v92 G5:1 v86 D5:.5',
    'v90 E5:1.5 v88 B4:1.5',
    'r:.5 v84 E5:.5 F#5:.5 v92 G5:1 v86 A5:.5',
    'v94 B5:1.5 v88 G5:1.5',
  ],
  harmony: [
    arp68('C4', 'E4', 'B4'),
    arp68('E4', 'G4', 'D5'),
    arp68('B3', 'E4', 'F#4'),
    arp68('E4', 'G4', 'B4'),
  ],
  bass: [
    bass68('B2', 'E2'),
    bass68('C2', 'G2'),
    bass68('E2', 'B2'),
    bass68('C2', 'G2'),
  ],
}

// ---------- 03 シルヴァの耳と足 ----------
// 拍子: 4/4, ♩=124, ヘ短調。
// リズム型: ♪ ♩ ♪ ♩. ♪ | 𝅗𝅥 𝅗𝅥 （2小節×2）。森を行く狩人の軽やかな一歩から、2小節目に2拍ずつ止まる。
// 和声: srb-10 の Fm7→Ebadd9/F→Dbmaj7/F→Ebadd9/G。F 保続低音の上で bVII と bVI が漂う。
export const silvaEarsAndFeetHook: Passage = {
  chords: ['Fm7', 'Ebadd9/F', 'Dbmaj7/F', 'Ebadd9/G'],
  melody: [
    'v86 C5:.5 v90 Eb5:1 v86 C5:.5 v92 Bb4:1.5 v86 C5:.5',
    'v94 G4:2 v88 Bb4:2',
    'v86 C5:.5 v90 F5:1 v86 Eb5:.5 v92 Db5:1.5 v86 Eb5:.5',
    'v94 G5:2 v88 F5:2',
  ],
  harmony: [
    tresillo44(['Eb3', 'Ab3', 'C4']),
    tresillo44(['F3', 'G3', 'Bb3']),
    tresillo44(['F3', 'Ab3', 'C4']),
    tresillo44(['F3', 'G3', 'Bb3']),
  ],
  bass: [
    tresilloBass44('F2', 'F2', 'C3'),
    pedalBounce44('F2', 'F3'),
    tresilloBass44('F2', 'F2', 'C3'),
    halfBass44('G2', 'Bb2'),
  ],
}

// ---------- 04 開かれた紫の書 ----------
// 拍子: 3/4, ♩=128, 変イ長調。
// リズム型: ♩ ♪♪ ♩ | 𝅗𝅥. （2小節×2）。3/4 の軽快なステップから次の小節頭で3拍伸ばす。
// 和声: srb-05 の Abadd9/Bb→Abmaj7/Eb→Bbm7→Dbmaj7。II 音の低音 Bb から始まる浮遊感。
export const openPurpleTomeHook: Passage = {
  chords: ['Abadd9/Bb', 'Abmaj7/Eb', 'Bbm7', 'Dbmaj7'],
  melody: [
    'v88 C5:1 v84 Eb5:.5 F5:.5 v90 Bb5:1',
    'v92 G5:3',
    'v88 C5:1 v84 Eb5:.5 F5:.5 v90 Ab5:1',
    'v94 C6:3',
  ],
  harmony: [
    chime34(['Eb3', 'Ab3', 'Bb3']),
    chime34(['Eb3', 'G3', 'C4']),
    chime34(['F3', 'Ab3', 'Db4']),
    chime34(['F3', 'Ab3', 'C4']),
  ],
  bass: [
    bass34('Bb2', 'F2'),
    bass34('Eb2', 'Bb2'),
    bass34('Bb1', 'F2'),
    bass34('Db2', 'Ab2'),
  ],
}

// ---------- 05 暗号解読の夜 ----------
// 拍子: 4/4, ♩=112, 嬰ヘ長調（bVI・bIII の万華鏡借用）。
// リズム型: 𝄽 ♩ ♪♪ ♩. ♪ | 𝅗𝅥. 𝄽 （2小節×2）。1拍休みから入り、3音周期のアルペジオの上で歌う。
// 和声: srb-11 の F#add9→Dmaj7/F#→Aadd9/E→C#sus4。
export const cipherByCandlelightHook: Passage = {
  chords: ['F#add9', 'Dmaj7/F#', 'Aadd9/E', 'C#sus4'],
  melody: [
    'r:1 v86 C#5:.5 v84 Bb4:.5 G#4:.5 v90 F#4:1 v86 A4:.5',
    'v92 C#5:3 r:1',
    'r:1 v86 E5:.5 v84 C#5:.5 B4:.5 v90 A4:1 v86 B4:.5',
    'v94 F#5:3 r:1',
  ],
  harmony: [
    cycle44(['G#3', 'Bb3', 'C#4']),
    cycle44(['A3', 'C#4', 'F#4']),
    cycle44(['A3', 'B3', 'E4']),
    cycle44(['G#3', 'C#4', 'F#4']),
  ],
  bass: [
    halfBass44('F#2', 'C#3'),
    pedalBounce44('F#2', 'F#3'),
    halfBass44('E2', 'B2'),
    halfBass44('C#2', 'G#2'),
  ],
}

// ---------- 06 灰座への礼儀正しい返書 ----------
// 拍子: 4/4, ♩=118, ハ短調。
// リズム型: ♩. ♪ ♩ ♩ | 𝅗𝅥 ♩ 𝄽 （2小節×2）。5度跳躍から順次下行し、2回目は最高音を上げて半終止。
// 和声: srb-12 の Cm(add9)→Fsus4/C→Abadd9/C→Gsus4。保続低音 C の上でドリアとエオリアが交差する。
export const politeReplyHook: Passage = {
  chords: ['Cm(add9)', 'Fsus4/C', 'Abadd9/C', 'Gsus4'],
  melody: [
    'v90 G4:1.5 v84 D5:.5 v88 C5:1 Bb4:1',
    'v92 C5:2 v86 G4:1 r:1',
    'v90 G4:1.5 v84 Eb5:.5 v88 D5:1 C5:1',
    'v94 D5:2 v86 C5:1 r:1',
  ],
  harmony: [
    stride44(['Eb3', 'G3', 'D4']),
    stride44(['F3', 'Bb3', 'C4']),
    stride44(['Eb3', 'Ab3', 'Bb3']),
    stride44(['D3', 'G3', 'C4']),
  ],
  bass: [
    halfBass44('C2', 'G2'),
    halfBass44('C2', 'F2'),
    halfBass44('C2', 'Ab2'),
    halfBass44('G2', 'D2'),
  ],
}

// ---------- 07 封蝋の密書 ----------
// 拍子: 12/8, ♩=132（付点4分=88）, ホ短調。
// リズム型: 𝄽 ♪♪ ♩. ♩. | 𝅗𝅥. 𝅗𝅥. （2小節×2、1小節=6拍）。流れる12/8の中で9度・長7度に留まる。
// 和声: srb-09 の Em(add9)→Dadd9/F#→Cmaj7→Bsus4。
export const sealedDispatchHook: Passage = {
  chords: ['Em(add9)', 'Dadd9/F#', 'Cmaj7', 'Bsus4'],
  melody: [
    'r:1.5 v84 B4:.5 E5:.5 F#5:.5 v92 G5:1.5 v88 E5:1.5',
    'v94 F#5:3 v88 D5:3',
    'r:1.5 v84 B4:.5 E5:.5 G5:.5 v92 B5:1.5 v88 G5:1.5',
    'v94 F#5:3 v88 E5:3',
  ],
  harmony: [
    flow128('G3', 'B3', 'F#4'),
    flow128('A3', 'D4', 'E4'),
    flow128('G3', 'B3', 'E4'),
    flow128('F#3', 'B3', 'E4'),
  ],
  bass: [
    bass128('E2', 'B2'),
    bass128('F#2', 'D3'),
    bass128('C2', 'G2'),
    bass128('B1', 'F#2'),
  ],
}

// ---------- 08 狩人の測量帳 ----------
// 拍子: 4/4, ♩=126, ニ長調（bVII・bVI 借用）。
// リズム型: ♩ ♩ ♪♪ ♩ | 𝅗𝅥. 𝄽 （2小節×2）。明るい D から急に C6/D と Bbmaj7 が差す白昼夢のような質感。
// 和声: srb-06 / srb-01 由来の Dadd9→C6/D→Bbmaj7→Asus4。
export const hunterSurveyHook: Passage = {
  chords: ['Dadd9', 'C6/D', 'Bbmaj7', 'Asus4'],
  melody: [
    'v90 A5:1 v86 F#5:1 v84 E5:.5 D5:.5 v88 E5:1',
    'v92 G5:3 r:1',
    'v90 A5:1 v86 F5:1 v84 D5:.5 C5:.5 v88 D5:1',
    'v94 E5:3 r:1',
  ],
  harmony: [
    comp44(['F#3', 'A3', 'E4']),
    comp44(['E3', 'G3', 'C4']),
    comp44(['F3', 'A3', 'D4']),
    comp44(['E3', 'A3', 'D4']),
  ],
  bass: [
    driveBass44('D2', 'A2'),
    pedalBounce44('D2', 'D3'),
    driveBass44('Bb1', 'F2'),
    halfBass44('A1', 'E2'),
  ],
}

// ---------- 09 ノーラの口伝 ----------
// 拍子: 3/4, ♩=120, ハ長調（リディア II と bVII の揺れ）。
// リズム型: ♪ ♪ ♩. ♪ | 𝅗𝅥. （2小節×2）。1小節を軽やかに駆け上がり、2小節目で9度・長7度に止まる。
// 和声: srb-08 の Cmaj7→D6/C→Bbmaj7→G9sus4。
export const noraOralLoreHook: Passage = {
  chords: ['Cmaj7', 'D6/C', 'Bbmaj7', 'G9sus4'],
  melody: [
    'v86 G4:.5 A4:.5 v92 B4:1.5 v86 D5:.5',
    'v94 B4:3',
    'v86 F4:.5 G4:.5 v92 A4:1.5 v86 C5:.5',
    'v94 A4:3',
  ],
  harmony: [
    pulse34(['E3', 'G3', 'B3']),
    pulse34(['F#3', 'A3', 'B3']),
    pulse34(['F3', 'A3', 'D4']),
    pulse34(['F3', 'A3', 'C4']),
  ],
  bass: [
    pedal34('C2', 'C3'),
    pedal34('C2', 'G2'),
    pedal34('Bb1', 'F2'),
    bass34('G1', 'D2'),
  ],
}

// ---------- 10 記憶を運ぶ使者 ----------
// 拍子: 4/4, ♩=128, イ長調（bIII の挟み込み）。
// リズム型: ♩ ♪♪ ♩ ♩ | 𝅗𝅥 𝅗𝅥 （2小節×2）。跳躍上行から順次下行で着地する旅の足取り。
// 和声: srb-01 / srb-17 の Aadd9→C6/G→Dadd9/F#→Esus4。低音が A→G→F#→E と滑らかに降りる。
export const courierMemoryHook: Passage = {
  chords: ['Aadd9', 'C6/G', 'Dadd9/F#', 'Esus4'],
  melody: [
    'v90 E5:1 v84 A5:.5 G#5:.5 v88 E5:1 B4:1',
    'v92 C5:2 v88 A4:2',
    'v90 E5:1 v84 A5:.5 G5:.5 v88 F#5:1 D5:1',
    'v92 E5:2 v88 B4:2',
  ],
  harmony: [
    pulse44(['C#4', 'E4', 'B4']),
    pulse44(['E4', 'G4', 'A4']),
    pulse44(['D4', 'F#4', 'A4']),
    pulse44(['E4', 'A4', 'B4']),
  ],
  bass: [
    driveBass44('A2', 'E3'),
    driveBass44('G2', 'D3'),
    driveBass44('F#2', 'C#3'),
    halfBass44('E2', 'B2'),
  ],
}

// ---------- 11 書庫の鍵番 ----------
// 拍子: 5/4, ♩=124, ロ短調。
// リズム型: ♩ ♩ ♪♪ 𝅗𝅥 | 𝅗𝅥. 𝅗𝅥 （2小節×2、1小節=5拍）。3+2 の非対称な歩みが書庫の謎めいた知的さを生む。
// 和声: srb-09 / srb-14 の Bm(add9)→Gmaj7/B→Em9→F#sus4。
export const archiveKeeperHook: Passage = {
  chords: ['Bm(add9)', 'Gmaj7/B', 'Em9', 'F#sus4'],
  melody: [
    'v88 F#4:1 B4:1 v84 C#5:.5 D5:.5 v92 F#5:2',
    'v90 D5:3 v86 B4:2',
    'v88 G4:1 B4:1 v84 E5:.5 F#5:.5 v92 G5:2',
    'v94 F#5:3 v88 C#5:2',
  ],
  harmony: [
    clave54(['D3', 'F#3', 'C#4']),
    clave54(['D3', 'G3', 'B3']),
    clave54(['E3', 'G3', 'F#4']),
    clave54(['E3', 'F#3', 'B3']),
  ],
  bass: [
    bass54('B1', 'F#2'),
    bass54('B1', 'G2'),
    bass54('E2', 'B2'),
    bass54('F#1', 'C#2'),
  ],
}

// ---------- 12 国境を動かす写し ----------
// 拍子: 4/4, ♩=120, ト短調（ナポリの bIIM7 借用）。
// リズム型: 𝄽 ♪♪ ♩ ♩. ♪ | 𝅗𝅥. 𝄽 （2小節×2）。弱起気味の2音から拍頭に乗り、4拍裏の歩みから次の小節頭へ伸びる。
// 和声: srb-03 / srb-16 の Gm(add9)→EbM7/G→Abmaj7(#11)→D7sus4。Abmaj7(#11) の不思議な陰りが光る。
export const borderCopyHook: Passage = {
  chords: ['Gm(add9)', 'EbM7/G', 'Abmaj7(#11)', 'D7sus4'],
  melody: [
    'r:.5 v84 D5:.5 G5:.5 v90 A5:.5 v88 Bb5:1.5 v84 A5:.5',
    'v92 G5:3 r:1',
    'r:.5 v84 D5:.5 G5:.5 v90 Ab5:.5 v88 C6:1.5 v84 Bb5:.5',
    'v94 A5:3 r:1',
  ],
  harmony: [
    offbeat44(['Bb3', 'D4', 'A4']),
    offbeat44(['Bb3', 'Eb4', 'G4']),
    offbeat44(['C4', 'D4', 'G4']),
    offbeat44(['C4', 'D4', 'G4']),
  ],
  bass: [
    pedalBounce44('G2', 'G3'),
    pedalBounce44('G2', 'Eb3'),
    driveBass44('Ab2', 'Eb3'),
    halfBass44('D2', 'A2'),
  ],
}

// ==========================================
// 12案の CompositionStudy 配列
// ==========================================

export const firstHooks: CompositionStudy[] = [
  buildSketch({
    id: 'carta-hook-scriptorium',
    title: 'カルタの写本室',
    description:
      'ニ短調 · ♩=116 · 4/4。srb-03 の Fadd9→Faug→Dmadd9/F→F を再現し、3度保続 F の上で C→C#→D と半音階的に膨らむ不思議な響き',
    tempo: 116,
    meter: [4, 4],
    passages: [
      {
        label: 'フック',
        intention: '拍頭で C#5 と D5 に交互に着地し、写本の静かな謎めきを描く',
        passage: cartaScriptoriumHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-fluen-riverboat',
    title: 'フルーエンの川舟',
    description:
      'イ短調 / ドリア · ♩=144（付点4分=96）· 6/8。srb-04 / srb-09 の Amadd9/B→Cadd9→Esus2→Cmaj7 に乗せた軽やかな川面の揺れ',
    tempo: 144,
    meter: [6, 8],
    passages: [
      {
        label: 'フック',
        intention: '弱起気味の2音から長音へ着地し、2回目は B5（maj7）へ開く',
        passage: fluenRiverboatHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-silva-ears-feet',
    title: 'シルヴァの耳と足',
    description:
      'ヘ短調 · ♩=124 · 4/4。srb-10 の Fm7→Ebadd9/F→Dbmaj7/F→Ebadd9/G。3+3+2 の弾む和声と F 保続低音の上で軽やかに進む',
    tempo: 124,
    meter: [4, 4],
    passages: [
      {
        label: 'フック',
        intention: '軽快な踏み出しから2拍ずつ止まり、2回目は G5 へ到達する',
        passage: silvaEarsAndFeetHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-open-purple-tome',
    title: '開かれた紫の書',
    description:
      '変イ長調 · ♩=128 · 3/4。srb-05 の Abadd9/Bb→Abmaj7/Eb→Bbm7→Dbmaj7。II 音の低音 Bb から始まる澄んだ浮遊感',
    tempo: 128,
    meter: [3, 4],
    passages: [
      {
        label: 'フック',
        intention: '3/4 の軽やかな歩みから2小節目の長音へ伸び、2回目は C6 へ開く',
        passage: openPurpleTomeHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-cipher-candlelight',
    title: '暗号解読の夜',
    description:
      '嬰ヘ長調 · ♩=112 · 4/4。srb-11 の F#add9→Dmaj7/F#→Aadd9/E→C#sus4。3音周期アルペジオが4拍子とずれる知的な謎解き',
    tempo: 112,
    meter: [4, 4],
    passages: [
      {
        label: 'フック',
        intention: '1拍休みから下って跳ね上がり、借用和音 bVI・bIII の万華鏡を渡る',
        passage: cipherByCandlelightHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-polite-reply',
    title: '灰座への礼儀正しい返書',
    description:
      'ハ短調 · ♩=118 · 4/4。srb-12 の Cm(add9)→Fsus4/C→Abadd9/C→Gsus4。保続低音 C の上でドリアとエオリアが交差する',
    tempo: 118,
    meter: [4, 4],
    passages: [
      {
        label: 'フック',
        intention: '5度跳躍から順次下行し、2回目は Eb5 まで上がって D5 で半終止',
        passage: politeReplyHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-sealed-dispatch',
    title: '封蝋の密書',
    description:
      'ホ短調 · ♩=132（付点4分=88）· 12/8。srb-09 の Em(add9)→Dadd9/F#→Cmaj7→Bsus4。流れる12/8の中で9度・長7度に留まる',
    tempo: 132,
    meter: [12, 8],
    passages: [
      {
        label: 'フック',
        intention: '弱起の3音から大きな弧を描き、2回目は長7度 B5 へ上り詰める',
        passage: sealedDispatchHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-hunter-survey',
    title: '狩人の測量帳',
    description:
      'ニ長調 · ♩=126 · 4/4。srb-06 / srb-01 由来の Dadd9→C6/D→Bbmaj7→Asus4。明るい長調に bVII・bVI が差す不思議な旅情',
    tempo: 126,
    meter: [4, 4],
    passages: [
      {
        label: 'フック',
        intention: '長調の下行から G5 に着地し、2回目は Bbmaj7 上の F5 へ陰る',
        passage: hunterSurveyHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-nora-oral-lore',
    title: 'ノーラの口伝',
    description:
      'ハ長調 · ♩=120 · 3/4。srb-08 の Cmaj7→D6/C→Bbmaj7→G9sus4。C 保続の上でリディアの II とミクソリディアの bVII が揺れる',
    tempo: 120,
    meter: [3, 4],
    passages: [
      {
        label: 'フック',
        intention: '8分の駆け上がりから長7度 B4 に留まり、2回目は Bbmaj7 へ移す',
        passage: noraOralLoreHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-courier-memory',
    title: '記憶を運ぶ使者',
    description:
      'イ長調 · ♩=128 · 4/4。srb-01 / srb-17 の Aadd9→C6/G→Dadd9/F#→Esus4。A→G→F#→E の順次下降低音に乗せた明朗な疾走感',
    tempo: 128,
    meter: [4, 4],
    passages: [
      {
        label: 'フック',
        intention: '跳躍上行から順次下行し、C6/G の bIII6 で不思議な彩りを添える',
        passage: courierMemoryHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-archive-keeper',
    title: '書庫の鍵番',
    description:
      'ロ短調 · ♩=124 · 5/4。srb-09 / srb-14 の Bm(add9)→Gmaj7/B→Em9→F#sus4。3+2 の5拍子が書庫の秘密めいた知性を刻む',
    tempo: 124,
    meter: [5, 4],
    passages: [
      {
        label: 'フック',
        intention: '5拍の呼吸の中で着実に上り、2回目は Em9 の9度（F#5）へ届く',
        passage: archiveKeeperHook,
      },
    ],
  }),
  buildSketch({
    id: 'carta-hook-border-copy',
    title: '国境を動かす写し',
    description:
      'ト短調 · ♩=120 · 4/4。srb-03 / srb-16 の Gm(add9)→EbM7/G→Abmaj7(#11)→D7sus4。ナポリの bIIM7 が差し込む情報戦の緊張と知性',
    tempo: 120,
    meter: [4, 4],
    passages: [
      {
        label: 'フック',
        intention: '弱起の2音から拍頭を踏み、2回目は Abmaj7(#11) の上で C6 へ開く',
        passage: borderCopyHook,
      },
    ],
  }),
]
