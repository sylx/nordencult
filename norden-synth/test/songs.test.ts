import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { SONGS, barAt, compileSong, filterSongs, type Song } from '../src/songs/index.ts'
import { DRUM_KEYS, parsePitch } from '../src/songs/song.ts'

const instruments = new Set(
  (JSON.parse(readFileSync(new URL('../public/instruments/index.json', import.meta.url), 'utf8')) as { instruments: { id: string }[] }).instruments.map(
    (i) => i.id,
  ),
)

test('指定された17曲だけを1軍、指定した2軍の曲だけにタグを付け、残りは2軍・タグなしにする', () => {
  const firstTeam = new Map([
    ['妖精の環', ['戦略画面', 'ノルディス家']],
    ['残影のレクイエム', ['戦闘敗北']],
    ['凍土の鉄騎', ['戦闘画面']],
    ['黄金の帆', ['戦略画面', 'アクア商会']],
    ['砂海の星詠み', ['戦略画面', 'ロザリア家']],
    ['白亜の聖都', ['イベント', '法王府']],
    ['鬨の声', ['戦闘画面']],
    ['霧の巡礼', ['タイトル画面']],
    ['歪んだ振り子', ['イベント']],
    ['仮面たちのパスピエ', ['イベント']],
    ['凱旋の叙勲', ['戦闘勝利']],
    ['国境線の斥候', ['戦略画面', '冬']],
    ['真昼の凱風', ['戦略画面', '夏']],
    ['水晶の地図', ['戦略画面', '秋']],
    ['銀鷲の紋章', ['エンディング', '法王府健在時']],
    ['北方軍団の遠望', ['戦略画面', 'ヴァルハルト家']],
    ['シルヴァの測量譜', ['戦略画面', 'カルタ書院']],
  ])
  const taggedSecondTeam = new Map([
    ['黄金の穂波、帰り道', ['戦略画面', '秋']],
    ['白樺の稜線', ['戦略画面', '秋']],
  ])
  assert.equal(filterSongs(1).length, firstTeam.size)
  assert.equal(filterSongs(2).length, 16)
  for (const song of SONGS) {
    assert.equal(song.tier, firstTeam.has(song.title) ? 1 : 2, song.title)
    assert.deepEqual(song.tags, firstTeam.get(song.title) ?? taggedSecondTeam.get(song.title) ?? [], song.title)
  }
})

test('軍とタグで絞り込み、複数タグはすべて一致する曲を返す', () => {
  assert.deepEqual(filterSongs('all'), SONGS)
  assert.deepEqual(filterSongs(1, ['戦略画面']).map((s) => s.title), [
    '妖精の環',
    '黄金の帆',
    '砂海の星詠み',
    '国境線の斥候',
    '真昼の凱風',
    '水晶の地図',
    '北方軍団の遠望',
    'シルヴァの測量譜',
  ])
  assert.deepEqual(filterSongs('all', ['戦略画面', '冬']).map((s) => s.title), ['国境線の斥候'])
  assert.deepEqual(filterSongs(1, ['イベント', '法王府']).map((s) => s.title), ['白亜の聖都'])
  assert.deepEqual(filterSongs(2, ['戦略画面']).map((s) => s.title), ['黄金の穂波、帰り道', '白樺の稜線'])
  assert.deepEqual(filterSongs('all', ['戦略画面', '秋']).map((s) => s.title), ['黄金の穂波、帰り道', '白樺の稜線', '水晶の地図'])
  assert.deepEqual(filterSongs('all', ['エンディング']).map((s) => s.title), ['銀鷲の紋章'])
  assert.deepEqual(filterSongs('all', ['冬', '夏']), [])
  assert.deepEqual(filterSongs('all', ['未登録']), [])
  assert.equal(SONGS.length, 33)
})

for (const song of SONGS) {
  test(`${song.id}: 展開できて、楽器が揃っている`, () => {
    const compiled = compileSong(song)
    assert.ok(compiled.bars.length > compiled.introBars)
    for (const part of song.parts) assert.ok(instruments.has(part.instrument), `${part.id}: ${part.instrument}`)
    assert.equal(new Set(SONGS.map((s) => s.id)).size, SONGS.length)
  })
}

const tiny: Song = {
  id: 'tiny',
  title: 'tiny',
  description: '',
  tempo: 120,
  timeSignature: [3, 4],
  parts: [{ id: 'p', label: 'p', instrument: 'harp', volume: 1, pan: 0, velocity: 70, gate: 0.5 }],
  sections: [
    { id: 'i', label: 'i', chords: ['C'], parts: { p: ['C4+E4:1 r G4'] } },
    { id: 'a', label: 'a', chords: ['C', 'G'], parts: { p: ['v90 A4:2 -:1', '-:1 B4:.5 B4:1/2 C5:1'] } },
  ],
  intro: ['i'],
  loop: ['a'],
}

test('音名・長さ・和音・休符・伸ばし・ベロシティを展開する', () => {
  assert.equal(parsePitch('C4'), 60)
  assert.equal(parsePitch('Bb3'), 58)
  assert.equal(parsePitch('C#-1'), 1)
  const c = compileSong(tiny)
  assert.deepEqual(c.bars[0].notes.get('p'), [
    { beat: 0, key: 60, velocity: 70, duration: 0.5 },
    { beat: 0, key: 64, velocity: 70, duration: 0.5 },
    { beat: 2, key: 67, velocity: 70, duration: 0.5 },
  ])
  // A4 は次の小節まで 4 拍伸びる。.5 拍と 1/2 拍の B4
  assert.deepEqual(c.bars[1].notes.get('p'), [{ beat: 0, key: 69, velocity: 90, duration: 2 }])
  assert.deepEqual(c.bars[2].notes.get('p'), [
    { beat: 1, key: 71, velocity: 90, duration: 0.25 },
    { beat: 1.5, key: 71, velocity: 90, duration: 0.25 },
    { beat: 2, key: 72, velocity: 90, duration: 0.5 },
  ])
})

test('ループはイントロの後から繰り返し、ループしなければ終わる', () => {
  const c = compileSong(tiny)
  assert.equal(c.introBars, 1)
  assert.equal(barAt(c, 3, true), c.bars[1])
  assert.equal(barAt(c, 4, true), c.bars[2])
  assert.equal(barAt(c, 3, false), undefined)
})

test('拍子はセクションごと・小節ごとに変えられる', () => {
  const song = structuredClone(tiny)
  song.sections[1].timeSignature = [
    [7, 8],
    [2, 4],
  ]
  song.sections[1].parts.p = ['A4:3.5', 'B4:2']
  const c = compileSong(song)
  assert.deepEqual(
    c.bars.map((b) => [b.timeSignature, b.beats]),
    [
      [[3, 4], 3],
      [[7, 8], 3.5],
      [[2, 4], 2],
    ],
  )
  // 6/8 は 3/4 と同じ 3 拍なので通り、2/4 では長さが合わない
  song.sections[0].timeSignature = [6, 8]
  assert.equal(compileSong(song).bars[0].beats, 3)
  song.sections[0].timeSignature = [2, 4]
  assert.throws(() => compileSong(song), /tiny\/i\/p bar 1: 3 beats, expected 2/)
})

test('打楽器の音色では名前でキーを書け、ほかの音色では書けない', () => {
  const song = structuredClone(tiny)
  song.parts.push({ id: 'd', label: 'd', instrument: 'orchestra-kit', volume: 1, pan: 0, gate: 1 })
  song.sections[0].parts.d = ['bd+cym:1 sd:.5 C2 r:1']
  assert.deepEqual(
    compileSong(song).bars[0].notes.get('d')!.map((n) => [n.beat, n.key]),
    [
      [0, 36],
      [0, 57],
      [1, 38],
      [1.5, 36],
    ],
  )
  song.sections[0].parts.p = ['bd:3']
  assert.throws(() => compileSong(song), /tiny\/i\/p bar 1: invalid pitch: bd/)
})

test('打楽器の名前はどれも音色のリージョンに当たる', () => {
  for (const [id, names] of Object.entries(DRUM_KEYS)) {
    const data = JSON.parse(readFileSync(new URL(`../public/instruments/${id}.json`, import.meta.url), 'utf8')) as {
      regions: { keyLo: number; keyHi: number }[]
    }
    for (const [name, key] of Object.entries(names))
      assert.ok(
        data.regions.some((r) => r.keyLo <= key && key <= r.keyHi),
        `${id}: ${name} (${key})`,
      )
  }
})

test('小節の長さが合わないとエラーになる', () => {
  const bad = structuredClone(tiny)
  bad.sections[1].parts.p[1] = 'B4:1'
  assert.throws(() => compileSong(bad), /tiny\/a\/p bar 2: 1 beats, expected 3/)
  const unknown = structuredClone(tiny)
  unknown.sections[0].parts.q = ['']
  assert.throws(() => compileSong(unknown), /unknown part q/)
})
