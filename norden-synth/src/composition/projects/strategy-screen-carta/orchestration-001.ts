import type { Song, SongPart, SongSection } from '../../../songs/song.ts'
import type { CompositionStudy } from '../../study.ts'
import { cartaStructureCandidates } from './structure-001.ts'

// 「アーチ型: Intro–A–B（ロ短調の写本室）–A′（D6の山場）–Coda」(carta-struct-arch-bminor) の管弦楽編曲 01。
// 部分の並び（Intro 2 – A 16 – B 8 – A′ 6 – Coda 2 = 34小節）・旋律・和声・低音は構成案のまま。
// 4/4（1小節 = 4拍、♩=126）。
// 2案で楽器の割り当てと山場・ループのつながりを描き分ける:
// - シルヴァの測量譜: フルートとピチカートで軽やかに始め、ヘ長調（11小節目）から弦とホルンを重ね、A′（27〜32小節）で全合奏の山場を作る。
// - 書院の書庫: バイオリン I とナイロンギター・ピチカートで知的に始め、B はチェロ独奏で歌い、A′ で木管・ホルン・全弦が重なる。

const structure = cartaStructureCandidates.find((s) => s.song.id === 'carta-struct-arch-bminor')!
const source = structure.song.sections[0]
const CHORDS = source.chords
const MELODY = source.parts.melody
const HARMONY = source.parts.harmony
const BASS = source.parts.bass
const BARS = CHORDS.length
if (BARS !== 34) throw new Error('carta-struct-arch-bminor must be 34 bars')

// ---------- 小節の加工 ----------

const shift = (bar: string, octaves: number) =>
  bar.replace(/([A-G][#b]?)(-?\d)/g, (_, p: string, o: string) => `${p}${Number(o) + octaves}`)

const dyn = (bar: string, delta: number) =>
  bar.replace(/v(\d+)/g, (_, v: string) => `v${Math.max(1, Math.min(127, Number(v) + delta))}`)

const duration = (text: string) => {
  const m = /^(\d+)\/(\d+)$/.exec(text)
  return m ? Number(m[1]) / Number(m[2]) : Number(text)
}

/** 伴奏の小節を打鍵の並びに読む。 */
const hits = (bar: string) => {
  let beat = 0
  let len = 1
  const out: { beat: number; notes: string[] }[] = []
  for (const token of bar.split(/\s+/).filter(Boolean)) {
    if (/^v\d+$/.test(token)) continue
    const [head, l] = token.split(':')
    if (l) len = duration(l)
    if (head !== 'r' && head !== '-') out.push({ beat, notes: head.split('+') })
    beat += len
  }
  return out
}

/** その拍で鳴っている和音（分散和音の場合はその拍から2拍以内の構成音をまとめる）。 */
const chordAt = (bar: string, beat: number) => {
  const list = hits(bar)
  const hit = [...list].reverse().find((h) => h.beat <= beat + 1e-6) ?? list[0]
  if (hit.notes.length > 1) return hit.notes
  const seen = new Set<string>()
  for (const h of list) {
    if (h.beat >= beat - 1e-6 && h.beat < beat + 2 - 1e-6) {
      for (const n of h.notes) seen.add(n)
    }
  }
  return seen.size > 1 ? [...seen] : hit.notes
}

type Pick = (notes: string[]) => string[]
const top: Pick = (n) => [n[n.length - 1]]
const inner: Pick = (n) => n.slice(1, 3)
const lowFifth: Pick = (n) => [n[0], n[Math.min(2, n.length - 1)]]

/** 4/4（4拍）: 構成案の伴奏の和音を、全音符（後半で変われば2分音符2つ）で保つ。 */
const hold = (i: number, pick: Pick, v: number, octaves = 0) => {
  const a = pick(chordAt(HARMONY[i], 0)).join('+')
  const b = pick(chordAt(HARMONY[i], 2)).join('+')
  return shift(a === b ? `v${v} ${a}:4` : `v${v} ${a}:2 v${v - 4} ${b}:2`, octaves)
}

/** 4/4（4拍）: 低音の根音（0拍目と2拍目）を保つ。 */
const rootHold = (i: number, v: number, octaves = 0) => {
  const a = chordAt(BASS[i], 0)[0]
  const b = chordAt(BASS[i], 2)[0]
  return shift(a === b ? `v${v} ${a}:4` : `v${v} ${a}:2 v${v - 4} ${b}:2`, octaves)
}

/** ティンパニのロール（16分音符連打）。 */
const roll = (pitch: string, beats: number, from: number, to: number) => {
  const count = Math.round(beats / 0.25)
  return Array.from({ length: count }, (_, k) => `v${Math.round(from + ((to - from) * k) / (count - 1))} ${pitch}:.25`).join(' ')
}

/** 34小節ぶんの声部を、[開始小節, 終了小節, 小節番号(0始まり) → 譜面] の範囲で書く。範囲外は休み。 */
type Span = [number, number, (i: number) => string]
const part = (...spans: Span[]) => {
  const bars = Array.from({ length: BARS }, () => '')
  for (const [from, to, write] of spans) for (let i = from - 1; i < to; i++) bars[i] = write(i)
  return bars
}
const at = (bar: number, text: string): Span => [bar, bar, () => text]

const melody = (delta = 0, octaves = 0) => (i: number) => shift(dyn(MELODY[i], delta), octaves)
const harmony = (delta = 0, octaves = 0) => (i: number) => shift(dyn(HARMONY[i], delta), octaves)
const bassLine = (v: number, octaves = 0) => (i: number) => shift(`v${v} ${BASS[i]}`, octaves)

// 34小節目: Asus4 をハープで下から転がし、ループ頭（Dadd9）への橋渡しを作る（合計4拍）。
const ROLL_ASUS4 = 'v52 A2:.5 v44 E3:.5 A3:.5 D4:.5 E4:.5 A4:.5 v48 D5:1'

// ---------- 部分 ----------

const SECTIONS = [
  { id: 'intro', from: 1, to: 2 },
  { id: 'A', from: 3, to: 18 },
  { id: 'B', from: 19, to: 26 },
  { id: 'A_prime', from: 27, to: 32 },
  { id: 'coda', from: 33, to: 34 },
] as const

const split = (parts: Record<string, string[]>, labels: Record<(typeof SECTIONS)[number]['id'], string>): SongSection[] =>
  SECTIONS.map(({ id, from, to }) => ({
    id,
    label: labels[id],
    chords: CHORDS.slice(from - 1, to),
    parts: Object.fromEntries(Object.entries(parts).map(([k, bars]) => [k, bars.slice(from - 1, to)])),
  }))

const STRINGS: SongPart[] = [
  { id: 'vn1', label: 'バイオリン I', instrument: 'violin', volume: 0.54, pan: -0.3, velocity: 80, gate: 0.95 },
  { id: 'vn2', label: 'バイオリン II', instrument: 'violin', volume: 0.34, pan: -0.16, velocity: 56, gate: 0.98 },
  { id: 'va', label: 'ビオラ', instrument: 'viola', volume: 0.38, pan: 0.12, velocity: 56, gate: 0.98 },
  { id: 'vc', label: 'チェロ', instrument: 'cello', volume: 0.5, pan: 0.22, velocity: 70, gate: 0.96 },
  { id: 'cb', label: 'コントラバス', contrabass: true, instrument: 'contrabass', volume: 0.5, pan: 0.32, velocity: 68, gate: 0.97 } as SongPart,
]

// ==========================================
// 案1: シルヴァの測量譜 — 木管とピチカートから弦楽・ホルンの山場へ
// ==========================================

const sylvaSurvey: Record<string, string[]> = {
  fl: part([1, 10, melody(-2)], [11, 18, melody(0)], [19, 26, melody(-4)], [27, 32, melody(0)], [33, 34, melody(-4)]),
  vn1: part([7, 10, melody(-4)], [11, 18, melody(0)], [23, 26, melody(-4)], [27, 32, melody(2)]),
  vn2: part([7, 18, (i) => hold(i, top, 44)], [19, 26, (i) => hold(i, top, 38)], [27, 32, (i) => hold(i, top, 50)]),
  va: part([7, 18, (i) => hold(i, inner, 46)], [19, 26, (i) => hold(i, inner, 40)], [27, 32, (i) => hold(i, inner, 52)]),
  vc: part(
    [11, 18, bassLine(62, 1)],
    [19, 26, (i) => rootHold(i, 52, 1)],
    [27, 32, bassLine(64, 1)],
    [33, 34, (i) => rootHold(i, 50, 1)],
  ),
  cb: part(
    [1, 2, (i) => rootHold(i, 50)],
    [3, 18, (i) => rootHold(i, 60)],
    [19, 26, (i) => rootHold(i, 54)],
    [27, 32, (i) => rootHold(i, 64)],
    [33, 34, (i) => rootHold(i, 54)],
  ),
  pizz: part([1, 10, harmony(2)], [27, 32, harmony(0)]),
  harp: part([1, 2, bassLine(58, 1)], [19, 26, harmony(4)], [33, 33, harmony(-2)], at(34, ROLL_ASUS4)),
  hn: part(
    [11, 18, (i) => hold(i, lowFifth, 52)],
    [27, 31, (i) => hold(i, lowFifth, 58)],
    [32, 32, (i) => hold(i, lowFifth, 46)],
  ),
  timp: part(
    at(3, 'v64 D2:2 r:2'),
    at(11, 'v74 F2:2 r:2'),
    at(26, `r:2 ${roll('A1', 2, 36, 78)}`),
    at(27, 'v88 D2:2 r:2'),
    at(29, 'v92 G2:2 r:2'),
  ),
  perc: part(at(1, 'v32 tri:4'), at(27, 'v68 bd+cym:4'), at(34, 'r:1 v32 tri:3')),
}

const sylvaSurveyParts: SongPart[] = [
  { id: 'fl', label: 'フルート', instrument: 'flute', volume: 0.5, pan: -0.12, velocity: 80, gate: 0.94 },
  ...STRINGS,
  { id: 'pizz', label: 'ピチカート', instrument: 'pizzicato-section', volume: 0.42, pan: -0.2, velocity: 62, gate: 0.65 },
  { id: 'harp', label: 'ハープ', instrument: 'harp', volume: 0.44, pan: 0.26, velocity: 58, gate: 1.3 },
  { id: 'hn', label: 'ホルン', instrument: 'french-horns', volume: 0.44, pan: -0.24, velocity: 60, gate: 0.97 },
  { id: 'timp', label: 'ティンパニ', instrument: 'timpani', volume: 0.42, pan: 0, velocity: 70, gate: 0.95 },
  { id: 'perc', label: '打楽器', instrument: 'orchestra-kit', volume: 0.34, pan: 0, velocity: 60, gate: 1 },
]

// ==========================================
// 案2: 書院の書庫 — バイオリン I とナイロンギター・チェロ独奏から管弦楽へ
// ==========================================

const cartaScriptorium: Record<string, string[]> = {
  vn1: part([1, 18, melody(-2)], [23, 26, melody(-2)], [27, 32, melody(2)], [33, 34, melody(-6)]),
  fl: part([11, 18, melody(-2)], [27, 32, melody(-2)]),
  vc: part(
    [3, 10, bassLine(60, 1)],
    [11, 18, bassLine(62, 1)],
    [19, 22, melody(-2)],
    [23, 26, (i) => hold(i, lowFifth, 50)],
    [27, 32, bassLine(64, 1)],
    [33, 34, (i) => rootHold(i, 52, 1)],
  ),
  vn2: part([7, 18, (i) => hold(i, top, 46)], [23, 26, (i) => hold(i, top, 42)], [27, 32, (i) => hold(i, top, 52)]),
  va: part([7, 18, (i) => hold(i, inner, 46)], [19, 26, (i) => hold(i, inner, 40)], [27, 32, (i) => hold(i, inner, 52)]),
  cb: part(
    [1, 2, (i) => rootHold(i, 50)],
    [3, 18, (i) => rootHold(i, 60)],
    [19, 26, bassLine(56)],
    [27, 32, (i) => rootHold(i, 64)],
    [33, 34, (i) => rootHold(i, 54)],
  ),
  gtr: part([1, 10, harmony(4)], [33, 33, harmony(0)]),
  pizz: part([3, 10, harmony(2)], [27, 32, harmony(0)]),
  harp: part([19, 26, harmony(4)], at(34, ROLL_ASUS4)),
  hn: part(
    [7, 10, (i) => hold(i, lowFifth, 44)],
    [11, 18, (i) => hold(i, lowFifth, 54)],
    [27, 31, (i) => hold(i, lowFifth, 60)],
    [32, 32, (i) => hold(i, lowFifth, 46)],
  ),
  timp: part(
    at(3, 'v66 D2:2 r:2'),
    at(11, 'v76 F2:2 r:2'),
    at(26, `r:2 ${roll('A1', 2, 38, 80)}`),
    at(27, 'v90 D2:2 r:2'),
    at(29, 'v94 G2:2 r:2'),
  ),
  perc: part(at(27, 'v70 bd+cym:4'), at(34, 'r:1 v34 tri:3')),
}

const cartaScriptoriumParts: SongPart[] = [
  { id: 'vn1', label: 'バイオリン I', instrument: 'violin', volume: 0.54, pan: -0.3, velocity: 80, gate: 0.95 },
  { id: 'fl', label: 'フルート', instrument: 'flute', volume: 0.5, pan: -0.12, velocity: 80, gate: 0.94 },
  { id: 'vc', label: 'チェロ', instrument: 'cello', volume: 0.52, pan: 0.22, velocity: 72, gate: 0.96 },
  { id: 'vn2', label: 'バイオリン II', instrument: 'violin', volume: 0.34, pan: -0.16, velocity: 56, gate: 0.98 },
  { id: 'va', label: 'ビオラ', instrument: 'viola', volume: 0.38, pan: 0.12, velocity: 56, gate: 0.98 },
  { id: 'cb', label: 'コントラバス', contrabass: true, instrument: 'contrabass', volume: 0.5, pan: 0.32, velocity: 68, gate: 0.97 } as SongPart,
  { id: 'gtr', label: 'ナイロンギター', instrument: 'nylon-string-guitar', volume: 0.42, pan: 0.18, velocity: 60, gate: 0.85 },
  { id: 'pizz', label: 'ピチカート', instrument: 'pizzicato-section', volume: 0.4, pan: -0.2, velocity: 60, gate: 0.65 },
  { id: 'harp', label: 'ハープ', instrument: 'harp', volume: 0.44, pan: 0.26, velocity: 58, gate: 1.3 },
  { id: 'hn', label: 'ホルン', instrument: 'french-horns', volume: 0.46, pan: -0.22, velocity: 64, gate: 0.97 },
  { id: 'timp', label: 'ティンパニ', instrument: 'timpani', volume: 0.42, pan: 0, velocity: 70, gate: 0.95 },
  { id: 'perc', label: '打楽器', instrument: 'orchestra-kit', volume: 0.34, pan: 0, velocity: 60, gate: 1 },
]

// ---------- 編曲版の組み立て ----------

const orchestrate = (
  id: string,
  title: string,
  description: string,
  melodyPart: string,
  parts: SongPart[],
  bars: Record<string, string[]>,
  sectionLabels: Record<(typeof SECTIONS)[number]['id'], string>,
  moments: CompositionStudy['moments'],
): CompositionStudy => {
  const song: Song = {
    id,
    title,
    description,
    tempo: 126,
    timeSignature: [4, 4],
    intro: [],
    loop: ['intro', 'A', 'B', 'A_prime', 'coda'],
    parts,
    sections: split(bars, sectionLabels),
  }
  return {
    song,
    melodyPart,
    hypothesis: description,
    phrases: [
      { label: 'Intro', from: 1, to: 2, intention: sectionLabels.intro },
      { label: 'A 主題', from: 3, to: 18, intention: sectionLabels.A },
      { label: 'B 対比（ロ短調）', from: 19, to: 26, intention: sectionLabels.B },
      { label: 'A′ 山場', from: 27, to: 32, intention: sectionLabels.A_prime },
      { label: 'Coda', from: 33, to: 34, intention: sectionLabels.coda },
    ],
    moments,
  }
}

export const cartaArchOrchestrations: CompositionStudy[] = [
  orchestrate(
    'carta-orch-sylva-survey',
    'シルヴァの測量譜（木管とピチカートから弦楽・ホルンの山場へ）',
    'ニ長調 · ♩=126 · 4/4 · 34小節。構成案「アーチ型: Intro–A–B（ロ短調の写本室）–A′（D6の山場）–Coda」の管弦楽編曲。Intro と A 前半はフルートとピチカートで軽やかに進み、11小節目（ヘ長調）からバイオリン I とホルンが加わる。B はハープの3音周期アルペジオとフルートで写本室の思索を描き、A′（27〜32小節）で全弦・ホルン・ティンパニが D6 の頂点を作る',
    'fl',
    sylvaSurveyParts,
    sylvaSurvey,
    {
      intro: 'ハープとピチカート、トライアングルで静かに測量帳を開く',
      A: 'フルートとピチカートで軽やかに始め、11小節目のヘ長調から弦とホルンを重ねる',
      B: 'ハープの3音周期アルペジオに乗せてフルートがロ短調を歌い、23小節目からバイオリン I が寄り添う',
      A_prime: '26小節目のロールから全弦・ホルン・木管が揃い、29小節目の D6 で最大の山場を描く',
      coda: 'フルートとハープの Asus4 アルペジオでループ頭へ自然につなぐ',
    },
    [
      { bar: 3, beat: 0, pitches: ['D2', 'F#3', 'A5'], intention: 'フルートの主題開始とピチカート・コントラバスの軽やかな支え' },
      { bar: 11, beat: 0, pitches: ['F2', 'A5', 'E3'], intention: 'ヘ長調の転調点：バイオリン I とホルンが加わる' },
      { bar: 19, beat: 0, pitches: ['B1', 'D3', 'F#4'], intention: 'B 部のロ短調とハープの3音周期アルペジオ' },
      { bar: 29, beat: 2, pitches: ['D3', 'B3', 'D6'], intention: 'A′ の最高音 D6 の全合奏' },
    ],
  ),
  orchestrate(
    'carta-orch-carta-scriptorium',
    '書院の書庫（ナイロンギターとチェロ独奏から管弦楽へ）',
    'ニ長調 · ♩=126 · 4/4 · 34小節。構成案のまま、Intro と A 前半はバイオリン I にナイロンギターとピチカートの室内楽的な響きを重ねる。11小節目のヘ長調からフルートとホルンが加わり、B（19〜22小節）はチェロ独奏がロ短調を歌い、23小節目からバイオリン I が合流する。A′ で管弦楽の山場を描き、Coda はギターとハープで静かに閉じる',
    'vn1',
    cartaScriptoriumParts,
    cartaScriptorium,
    {
      intro: 'ナイロンギターの温かな響きとコントラバスで静かに始める',
      A: 'バイオリン I とナイロンギター・ピチカートで知的に進み、11小節目のヘ長調からフルートとホルンが加わる',
      B: 'チェロ独奏とハープでロ短調の思索を歌い、23小節目からバイオリン I が合流する',
      A_prime: '26小節目のロールから管弦楽が揃い、D6 の山場を堂々と描く',
      coda: 'ナイロンギターとハープの Asus4 で余韻を残してループ頭へ戻る',
    },
    [
      { bar: 3, beat: 0, pitches: ['D2', 'F#3', 'A5'], intention: 'バイオリン I とナイロンギター・ピチカートの開始' },
      { bar: 19, beat: 0, pitches: ['B1', 'D3', 'F#4'], intention: 'チェロ独奏が B 部のロ短調を歌い始める' },
      { bar: 29, beat: 2, pitches: ['D3', 'B3', 'D6'], intention: 'A′ の最高音 D6 の管弦楽全奏' },
      { bar: 34, beat: 0, pitches: ['A1', 'A2', 'E5'], intention: 'ハープの Asus4 アルペジオでループ頭へつなぐ' },
    ],
  ),
]
