import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { SONGS } from '../src/songs/index.ts'
import { encodeMidi, exportSong } from './song-export.ts'

const usage = `曲を MIDI と JSON に書き出す (ゲーム内シンセ以外で鳴らすため)
  npm run export -- <song-id|all> [--loops N] [--out DIR]
<DIR>/<song-id>.mid は DAW 用、<DIR>/<song-id>.json は tools/vst-render のレンダラ用。
intro の後に loop を N 回並べる (既定 1)。DIR の既定は export/。`

function main() {
  const args = process.argv.slice(2)
  let loops = 1
  let out = 'export'
  const ids: string[] = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--loops') loops = Number(args[++i])
    else if (args[i] === '--out') out = args[++i] ?? ''
    else ids.push(args[i])
  }
  if (ids.length !== 1 || !out) {
    console.log(usage)
    console.log(`曲: ${SONGS.map((s) => s.id).join(', ')}`)
    process.exitCode = ids.length === 0 ? 0 : 1
    return
  }
  const songs = ids[0] === 'all' ? SONGS : SONGS.filter((s) => s.id === ids[0])
  if (songs.length === 0) throw new Error(`unknown song: ${ids[0]} (${SONGS.map((s) => s.id).join(', ')})`)

  mkdirSync(out, { recursive: true })
  for (const song of songs) {
    const exported = exportSong(song, loops)
    writeFileSync(join(out, `${song.id}.mid`), encodeMidi(exported))
    writeFileSync(join(out, `${song.id}.json`), JSON.stringify(exported))
    const notes = exported.parts.reduce((sum, p) => sum + p.notes.length, 0)
    console.log(`${song.id}: ${exported.parts.length} パート, ${notes} 音, ${exported.duration.toFixed(1)} 秒 → ${join(out, song.id)}.{mid,json}`)
  }
}

main()
