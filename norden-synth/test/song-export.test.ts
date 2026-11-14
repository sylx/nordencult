import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SONGS, type Song } from '../src/songs/index.ts'
import { encodeMidi, exportSong } from '../tools/song-export.ts'

const song: Song = {
  id: 'export-test',
  title: '書き出しの試験',
  description: '',
  tempo: 120,
  timeSignature: [4, 4],
  parts: [
    { id: 'vn', label: 'バイオリン', instrument: 'violin', volume: 0.5, pan: -0.3, velocity: 90, gate: 0.5 },
    { id: 'drums', label: '打楽器', instrument: 'orchestra-kit', volume: 0.5, pan: 0, gate: 1 },
  ],
  sections: [
    { id: 'intro', label: 'イントロ', chords: ['C'], parts: { vn: ['C4:2 E4:2'] } },
    { id: 'A', label: 'A', chords: ['C', 'G'], parts: { vn: ['G4:4', 'v100 D4:4'], drums: ['bd:1 sd bd sd', ''] }, ritardando: 0.5 },
  ],
  intro: ['intro'],
  loop: ['A'],
}

test('intro の後に loop を指定した回数だけ並べ、拍と秒の両方で音符の位置を出す', () => {
  const exported = exportSong(song, 2)
  assert.equal(exported.beats, 4 + 8 * 2)
  assert.deepEqual(exported.loopBeats, [4, 12, 20])
  const vn = exported.parts[0]
  assert.deepEqual(
    vn.notes.map((n) => [n.beat, n.key, n.velocity]),
    [[0, 60, 90], [2, 64, 90], [4, 67, 90], [8, 62, 100], [12, 67, 90], [16, 62, 100]],
  )
  // ♩=120 なので 1 拍 0.5 秒。gate 0.5 で 2 拍の音符は 1 拍 (0.5 秒) 鳴る
  assert.equal(vn.notes[1].time, 1)
  assert.equal(vn.notes[1].end, 1.5)
  assert.equal(exported.loopTimes[0], 2)
  assert.equal(exported.parts[1].percussion, true)
  assert.deepEqual(exported.parts[1].notes.slice(0, 2).map((n) => n.key), [36, 38])
})

test('リタルダンドの小節は長くなり、次の小節で元のテンポに戻る', () => {
  const exported = exportSong(song, 2)
  const [first, second, end] = exported.loopTimes
  // 1 小節目は 2 秒、2 小節目は ♩=120 → 60 へ落とすので 2 秒より長く 4 秒より短い
  const ritBar = second - first - 2
  assert.ok(ritBar > 2 && ritBar < 4, `${ritBar}`)
  // 2 周目も同じ長さ (テンポが戻っている)
  assert.ok(Math.abs(end - second - (second - first)) < 1e-9)
  assert.equal(exported.duration, end)
  assert.deepEqual(exported.tempoChanges.find((c) => c.beat === 12), { beat: 12, bpm: 120 })
  assert.ok(exported.tempoChanges.some((c) => c.beat > 8 && c.beat < 12 && c.bpm < 120))
})

test('MIDI ファイルはテンポのトラックと 1 パート 1 トラックで、打楽器はチャンネル 10 に置く', () => {
  const exported = exportSong(song, 1)
  const data = encodeMidi(exported)
  const view = new DataView(data.buffer)
  assert.equal(new TextDecoder().decode(data.subarray(0, 4)), 'MThd')
  assert.equal(view.getUint16(8), 1)
  assert.equal(view.getUint16(10), 3)
  assert.equal(view.getUint16(12), 480)

  // チャンクを順にたどって、長さがファイルの終わりとちょうど合うことを確かめる
  const tracks: Uint8Array[] = []
  let offset = 14
  while (offset < data.length) {
    assert.equal(new TextDecoder().decode(data.subarray(offset, offset + 4)), 'MTrk')
    const length = view.getUint32(offset + 4)
    tracks.push(data.subarray(offset + 8, offset + 8 + length))
    offset += 8 + length
  }
  assert.equal(offset, data.length)
  assert.equal(tracks.length, 3)
  for (const t of tracks) assert.deepEqual([...t.subarray(-3)], [0xff, 0x2f, 0x00])

  const statuses = (t: Uint8Array) => new Set([...t].filter((b) => (b & 0xf0) === 0x90))
  assert.deepEqual([...statuses(tracks[1])], [0x90])
  assert.ok(statuses(tracks[2]).has(0x99))
})

test('登録されている曲はすべて書き出せる', () => {
  for (const s of SONGS) {
    const exported = exportSong(s, 2)
    assert.ok(exported.duration > 0, s.id)
    assert.equal(exported.loopTimes.length, 3)
    assert.ok(encodeMidi(exported).length > 0)
    for (const part of exported.parts) for (const n of part.notes) assert.ok(n.end > n.time && n.time >= 0, `${s.id}/${part.id}`)
  }
})
