/**
 * エディタの保存を受け持つ Vite プラグイン（開発サーバーだけ）。
 *
 * - PUT /api/dialogue/<sceneId>         ルートの src/dialogue/<sceneId>.json を決まった書式（formatScript）で書く
 * - PUT /api/dialogue-review/<sceneId>  確認の記録を src/dialogue/review/<sceneId>.json に書く（formatReview。台本に
 *   無くなった文言の記録は落とす）
 *
 * 書いたファイルは HMR でエディタにも、開いているゲームにも反映される。新しい台本はここでは作らない（JSON を手で置く）。
 * 親の台本・背景・効果音の置き場所も見張り、足したファイルがエディタに出るようにする
 */
import { mkdirSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { formatScript } from '../../src/format.ts'
import { formatReview, reviewCells, type Review } from '../../src/review.ts'

/** ゲーム本体（nordencult）の会話シーンの置き場所。NORDEN_ROOT で変えられる */
const GAME_ROOT = path.resolve(process.env.NORDEN_ROOT ?? fileURLToPath(new URL('../../..', import.meta.url)))
export const DIALOGUE_DIR = path.join(GAME_ROOT, 'src', 'dialogue')
/** 確認の記録（台本のテストが src/dialogue/*.json をすべて台本として読むので、別のフォルダに置く） */
export const REVIEW_DIR = path.join(DIALOGUE_DIR, 'review')

/**
 * 親のうち、ファイルを足すと読み直すところ（import.meta.glob で読む: 台本・背景・効果音）。Vite は自分の root の外は
 * 読み込んだファイルしか見張らないので、ここに足したファイルに気づくよう見張りに加える
 */
const WATCHED_DIRS = [DIALOGUE_DIR, REVIEW_DIR, path.join(GAME_ROOT, 'src', 'assets', 'bg'), path.join(GAME_ROOT, 'src', 'assets', 'se')]

const SCENE_ID = /^[A-Za-z][A-Za-z0-9]*$/

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function save(id: string, req: IncomingMessage, res: ServerResponse) {
  if (!SCENE_ID.test(id)) return send(res, 400, { error: `シーンの id が正しくありません: ${id}` })
  const file = path.join(DIALOGUE_DIR, `${id}.json`)
  try {
    await readFile(file)
  } catch {
    return send(res, 404, { error: `台本がありません（新しい台本は手で置いてください）: ${file}` })
  }
  let body: unknown
  try {
    body = await readBody(req)
  } catch {
    return send(res, 400, { error: 'JSON として読めません' })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) || !('blocks' in body)) return send(res, 400, { error: '台本（blocks のあるオブジェクト）ではありません' })
  const tmp = `${file}.tmp`
  await writeFile(tmp, formatScript(body))
  await rename(tmp, file)
  send(res, 200, { ok: true, file })
}

async function saveReview(id: string, req: IncomingMessage, res: ServerResponse) {
  if (!SCENE_ID.test(id)) return send(res, 400, { error: `シーンの id が正しくありません: ${id}` })
  let script: unknown
  try {
    script = JSON.parse(await readFile(path.join(DIALOGUE_DIR, `${id}.json`), 'utf8'))
  } catch {
    return send(res, 404, { error: `台本がありません: ${id}` })
  }
  let body: unknown
  try {
    body = await readBody(req)
  } catch {
    return send(res, 400, { error: 'JSON として読めません' })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { error: '確認の記録（オブジェクト）ではありません' })
  const file = path.join(REVIEW_DIR, `${id}.json`)
  const tmp = `${file}.tmp`
  await mkdir(REVIEW_DIR, { recursive: true })
  await writeFile(tmp, formatReview(body as Review, reviewCells(script)))
  await rename(tmp, file)
  send(res, 200, { ok: true, file })
}

export function dialoguePlugin(): Plugin {
  return {
    name: 'norden-dialogue-save',
    configureServer(server) {
      // The folder is there before it is watched, so that the first review written shows in the editor
      mkdirSync(REVIEW_DIR, { recursive: true })
      server.watcher.add(WATCHED_DIRS)
      server.middlewares.use((req, res, next) => {
        const match = /^\/api\/(dialogue|dialogue-review)\/([^/?]+)$/.exec(new URL(req.url ?? '/', 'http://localhost').pathname)
        if (!match || req.method !== 'PUT') return next()
        const write = match[1] === 'dialogue' ? save : saveReview
        write(decodeURIComponent(match[2]), req, res).catch((error: unknown) => send(res, 500, { error: String(error) }))
      })
    },
  }
}
