/**
 * 経路の列挙。シーンの流れを、選択肢を総当たりし、乱数の種をいくつか替えて実際に走らせ、通ったブロックと選択を木にまとめる
 * （エディタの図）。流れは読まないので、流れと図がずれることはない
 */
import type { ChoiceOption, DialogueProviders, ScenePlayer } from './player'
import { runScene, type InputOf, type InputSpec, type Scene } from './scene'
import type { ScriptShape } from './script'

/** 種を決めた乱数（mulberry32） */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * 経路の木の節。block: ブロックの再生、choice: 選択肢（子は option）、option: 選んだキー（`text` は文言、`disabled` は
 * 押せない理由）、error: 流れが投げて打ち切り（`name` は理由）。choice でない節に子が 2 つ以上あれば、乱数か状態で分かれている
 */
export interface PathNode {
  kind: 'block' | 'choice' | 'option' | 'error'
  name: string
  text?: string
  disabled?: string
  children: PathNode[]
}

export interface Exploration {
  roots: PathNode[]
  /** 通ったブロック */
  blocks: ReadonlySet<string>
  /** 走らせる回数の上限に達して、すべては調べていない */
  truncated: boolean
}

export interface ExploreOptions<State> {
  state: State
  providers: DialogueProviders
  /** 乱数の種（それぞれで選択肢を総当たりする） */
  seeds?: readonly number[]
  /** 走らせる回数の上限 */
  limit?: number
}

/** 1 回の流れで選ぶ回数の上限（選択を繰り返す流れを打ち切る） */
const MAX_PICKS = 24

const DEFAULT_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8]

/** 決めた順に選び、その先は押せる最初のものを選ぶ。新しく出た選択肢のほかの押せるものを `open` に積む */
class Explorer implements ScenePlayer {
  readonly providers: DialogueProviders
  readonly picked: string[] = []
  /** この流れから分かれる、まだ走らせていない選び方 */
  readonly open: string[][] = []
  offered: readonly ChoiceOption[] = []
  private readonly picks: readonly string[]

  constructor(providers: DialogueProviders, picks: readonly string[]) {
    this.providers = providers
    this.picks = picks
  }

  begin() {}
  end() {}
  setSkipping() {}
  perform() { return Promise.resolve() }

  choose(options: readonly ChoiceOption[]) {
    this.offered = options
    const at = this.picked.length
    if (at >= MAX_PICKS) return Promise.reject(new Error(`選択が ${MAX_PICKS} 回を超えました（ここで打ち切り）`))
    const enabled = options.filter((o) => !o.disabled).map((o) => o.key)
    let key = this.picks[at]
    if (key === undefined) {
      key = enabled[0]
      for (const other of enabled.slice(1)) this.open.push([...this.picked, other])
    }
    this.picked.push(key)
    return Promise.resolve(key)
  }
}

function child(nodes: PathNode[], node: Omit<PathNode, 'children'>): PathNode {
  let found = nodes.find((n) => n.kind === node.kind && n.name === node.name)
  if (!found) {
    found = { ...node, children: [] }
    nodes.push(found)
  }
  return found
}

/** シーンを `input` と `state` から走らせて、通り得る経路の木を作る */
export async function explorePaths<State, I extends InputSpec>(
  scene: Scene<ScriptShape, State, I>, input: InputOf<I>, { state, providers, seeds = DEFAULT_SEEDS, limit = 400 }: ExploreOptions<State>,
): Promise<Exploration> {
  const roots: PathNode[] = []
  const blocks = new Set<string>()
  let runs = 0
  let truncated = false
  for (const seed of seeds) {
    const open: string[][] = [[]]
    while (open.length > 0) {
      if (runs >= limit) {
        truncated = true
        break
      }
      runs++
      const player = new Explorer(providers, open.pop()!)
      let at = roots
      try {
        await runScene(scene, input, {
          state, player, random: seededRandom(seed),
          onPlay: (block) => {
            blocks.add(block)
            at = child(at, { kind: 'block', name: block }).children
          },
          onChoose: (choice, key) => {
            const options = child(at, { kind: 'choice', name: choice }).children
            // Every option, in the order of the buttons, the ones that cannot be chosen too
            for (const o of player.offered) child(options, { kind: 'option', name: o.key, text: o.text, ...(o.disabled ? { disabled: o.disabled } : {}) })
            at = child(options, { kind: 'option', name: key }).children
          },
        })
      } catch (error) {
        child(at, { kind: 'error', name: error instanceof Error ? error.message : String(error) })
      }
      open.push(...player.open)
    }
  }
  return { roots, blocks, truncated }
}
