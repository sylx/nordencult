// 曲をゲーム内シンセ以外で鳴らすための書き出し。
//
// intro の後に loop を指定した回数だけ並べ、各音符の時刻 (秒) を再生時と同じ TempoMap で求める。
// 結果は 2 通りに使う:
//   - exportSong の戻り値をそのまま JSON にして、tools/vst-render のレンダラに渡す (時刻が正確)
//   - encodeMidi で標準 MIDI ファイルにして、DAW に読み込む (リタルダンドは細かいテンポ変更で近似する)

import { TempoMap } from '../src/synth/tempo.ts'
import type { TimeSignature } from '../src/synth/sequencer.ts'
import { DRUM_KEYS, barAt, compileSong, type Song } from '../src/songs/song.ts'

export interface ExportedNote {
  // 曲頭からの拍と長さ (四分音符 = 1)。長さは gate を掛けた後
  beat: number
  beats: number
  // 曲頭からの秒
  time: number
  end: number
  key: number
  velocity: number
}

export interface ExportedPart {
  id: string
  label: string
  instrument: string
  volume: number
  pan: number
  // 打楽器の音色 (キーが音高ではなく楽器を表す)
  percussion: boolean
  notes: ExportedNote[]
}

export interface ExportedSong {
  id: string
  title: string
  tempo: number
  loops: number
  // 最後の小節が終わる時刻 (秒) と拍
  duration: number
  beats: number
  // loop の各周が始まる時刻と、最後の周が終わる時刻 (秒)。長さは loops + 1
  loopTimes: number[]
  loopBeats: number[]
  tempoChanges: { beat: number; bpm: number }[]
  timeSignatures: { beat: number; timeSignature: TimeSignature }[]
  parts: ExportedPart[]
}

// リタルダンドを MIDI のテンポ変更で近似するときの刻み (拍)
const RAMP_STEP = 0.25

export function exportSong(song: Song, loops = 1): ExportedSong {
  if (!(Number.isInteger(loops) && loops >= 1)) throw new RangeError(`invalid loops: ${loops}`)
  const compiled = compileSong(song)
  const loopBars = compiled.bars.length - compiled.introBars
  const barCount = compiled.introBars + loopBars * loops

  const tempo = new TempoMap(song.tempo, 0)
  const tempoChanges = [{ beat: 0, bpm: song.tempo }]
  const timeSignatures: ExportedSong['timeSignatures'] = []
  const starts: number[] = []
  let beat = 0
  let ramped = false
  for (let i = 0; i < barCount; i++) {
    const bar = barAt(compiled, i, true)!
    starts.push(beat)
    const last = timeSignatures.at(-1)?.timeSignature
    if (!last || last[0] !== bar.timeSignature[0] || last[1] !== bar.timeSignature[1])
      timeSignatures.push({ beat, timeSignature: bar.timeSignature })
    // SongPlayer の conductor と同じ: リタルダンドの次の小節でテンポを戻す
    if (ramped) {
      tempo.set(beat, song.tempo)
      tempoChanges.push({ beat, bpm: song.tempo })
      ramped = false
    }
    const rit = bar.section.ritardando
    if (rit && bar.barInSection === bar.section.chords.length - 1) {
      tempo.ramp(beat, song.tempo * rit, bar.beats)
      for (let b = 0; b < bar.beats; b += RAMP_STEP)
        tempoChanges.push({ beat: beat + b, bpm: tempo.tempoAt(beat + Math.min(bar.beats, b + RAMP_STEP / 2)) })
      ramped = true
    }
    beat += bar.beats
  }
  starts.push(beat)

  const parts = song.parts.map((part): ExportedPart => {
    const notes: ExportedNote[] = []
    for (let i = 0; i < barCount; i++) {
      for (const n of barAt(compiled, i, true)!.notes.get(part.id) ?? []) {
        const at = starts[i] + n.beat
        notes.push({ beat: at, beats: n.duration, time: tempo.timeAt(at), end: tempo.timeAt(at + n.duration), key: n.key, velocity: n.velocity })
      }
    }
    notes.sort((a, b) => a.beat - b.beat || a.key - b.key)
    return {
      id: part.id,
      label: part.label,
      instrument: part.instrument,
      volume: part.volume,
      pan: part.pan,
      percussion: Object.hasOwn(DRUM_KEYS, part.instrument),
      notes,
    }
  })

  const loopBeats = Array.from({ length: loops + 1 }, (_, k) => starts[compiled.introBars + loopBars * k])
  return {
    id: song.id,
    title: song.title,
    tempo: song.tempo,
    loops,
    duration: tempo.timeAt(beat),
    beats: beat,
    loopTimes: loopBeats.map((b) => tempo.timeAt(b)),
    loopBeats,
    tempoChanges,
    timeSignatures,
    parts,
  }
}

const PPQ = 480
const DRUM_CHANNEL = 9

interface MidiEvent {
  tick: number
  // 同じ tick の中での順番 (小さいほうが先)。ノートオフをノートオンより先に置く
  order: number
  data: number[]
}

function varLength(value: number): number[] {
  const bytes = [value & 0x7f]
  while ((value >>= 7) > 0) bytes.unshift((value & 0x7f) | 0x80)
  return bytes
}

function meta(type: number, data: Iterable<number>): number[] {
  const body = [...data]
  return [0xff, type, ...varLength(body.length), ...body]
}

function text(type: number, value: string): number[] {
  return meta(type, new TextEncoder().encode(value))
}

function chunk(id: string, body: number[]): number[] {
  const n = body.length
  return [...new TextEncoder().encode(id), (n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff, ...body]
}

function track(events: MidiEvent[], end: number): number[] {
  const body: number[] = []
  let tick = 0
  for (const e of [...events].sort((a, b) => a.tick - b.tick || a.order - b.order)) {
    body.push(...varLength(e.tick - tick), ...e.data)
    tick = e.tick
  }
  body.push(...varLength(Math.max(0, end - tick)), ...meta(0x2f, []))
  return chunk('MTrk', body)
}

// 標準 MIDI ファイル (フォーマット 1)。トラック 0 がテンポ・拍子・ループの目印、以降は 1 パート 1 トラック。
// 打楽器の音色はチャンネル 10、ほかはパートごとに別のチャンネルに置く (15 パートを超えると使い回す)。
export function encodeMidi(song: ExportedSong): Uint8Array {
  const ticks = (beat: number) => Math.round(beat * PPQ)
  const end = ticks(song.beats)

  const conductor: MidiEvent[] = [{ tick: 0, order: 0, data: text(0x03, song.title) }]
  for (const { beat, timeSignature } of song.timeSignatures) {
    const power = Math.log2(timeSignature[1])
    if (!Number.isInteger(power)) throw new RangeError(`time signature not representable in MIDI: ${timeSignature.join('/')}`)
    conductor.push({ tick: ticks(beat), order: 1, data: meta(0x58, [timeSignature[0], power, 24, 8]) })
  }
  for (const { beat, bpm } of song.tempoChanges) {
    const us = Math.round(60_000_000 / bpm)
    conductor.push({ tick: ticks(beat), order: 2, data: meta(0x51, [(us >>> 16) & 0xff, (us >>> 8) & 0xff, us & 0xff]) })
  }
  song.loopBeats.forEach((beat, k) => {
    const name = k === 0 ? 'loopStart' : k === song.loops ? 'loopEnd' : `loop${k + 1}`
    conductor.push({ tick: ticks(beat), order: 3, data: text(0x06, name) })
  })

  const tracks = [track(conductor, end)]
  let melodic = 0
  for (const part of song.parts) {
    let channel = DRUM_CHANNEL
    if (!part.percussion) {
      channel = melodic % 15
      if (channel >= DRUM_CHANNEL) channel++
      melodic++
    }
    const events: MidiEvent[] = [{ tick: 0, order: 0, data: text(0x03, `${part.label} [${part.instrument}]`) }]
    for (const n of part.notes) {
      const on = ticks(n.beat)
      const off = Math.max(on + 1, ticks(n.beat + n.beats))
      events.push({ tick: on, order: 2, data: [0x90 | channel, n.key, n.velocity] })
      events.push({ tick: off, order: 1, data: [0x80 | channel, n.key, 0] })
    }
    tracks.push(track(events, end))
  }

  const header = chunk('MThd', [0, 1, (tracks.length >> 8) & 0xff, tracks.length & 0xff, (PPQ >> 8) & 0xff, PPQ & 0xff])
  return Uint8Array.from([...header, ...tracks.flat()])
}
