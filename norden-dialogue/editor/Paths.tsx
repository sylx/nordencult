import { Fragment, useEffect, useState } from 'react'
import { applyLayers, explorePaths, layerPicks, type Exploration, type LayerPicks, type PathNode, type ReviewState } from 'norden-dialogue'
import { DIALOGUE_PROVIDERS, type AnyScene, type GameState } from './game'
import { ReviewCounts } from './Review'
import { BASE_STATE, comboKey, combosOf, layersOf, situationsOf } from './situations'

/** 状況と重ねの組み合わせ（comboKey）ごとの経路（null: 初期状態からは作れない状況） */
type Explored = Record<string, Exploration | null>

/** シーンの状況と重ねのすべての組み合わせで流れを走らせて、経路を出す（undefined: 調べている途中） */
function usePaths(scene: AnyScene<GameState> | undefined): Explored | undefined {
  const [explored, setExplored] = useState<Explored>()
  useEffect(() => {
    let current = true
    setExplored(undefined)
    void (async () => {
      const found: Explored = {}
      for (const { situation, picks } of combosOf(scene)) {
        const start = situationsOf(scene)[situation].setup(BASE_STATE)
        found[comboKey(scene, situation, picks)] = start
          && await explorePaths(scene!, start.input, { state: applyLayers(scene!, start.state, start.input, picks), providers: DIALOGUE_PROVIDERS })
      }
      if (current) setExplored(found)
    })()
    return () => { current = false }
  }, [scene])
  return explored
}

export const blockElementId = (block: string) => `block-${block}`

type Counts = Record<ReviewState, number>

function Label({ node, counts }: { node: PathNode; counts: Record<string, Counts> }) {
  if (node.kind === 'block') {
    return (
      <button className="paths__block" title="台本のこのブロックへ"
        onClick={() => document.getElementById(blockElementId(node.name))?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
        {node.name}{counts[node.name] && <ReviewCounts counts={counts[node.name]} />}
      </button>
    )
  }
  if (node.kind === 'choice') return <span className="paths__choice">選択 <code>{node.name}</code></span>
  if (node.kind === 'error') return <span className="paths__error" title="流れがここで投げて打ち切る（状態は何も変わらない）">打ち切り: {node.name}</span>
  return (
    <span className={`paths__option ${node.disabled ? 'is-disabled' : ''}`} title={node.disabled ? `押せない: ${node.disabled}` : undefined}>
      <code>{node.name}</code>「{node.text}」{node.disabled && `（押せない: ${node.disabled}）`}
    </span>
  )
}

/** 1 本の枝: 分かれるところまでを 1 行に並べ、分かれた先を下に入れ子にする */
function Branch({ node, counts }: { node: PathNode; counts: Record<string, Counts> }) {
  const chain = [node]
  let last = node
  while (last.kind !== 'choice' && last.children.length === 1) {
    last = last.children[0]
    chain.push(last)
  }
  return (
    <li>
      {chain.map((n, i) => <Fragment key={i}>{i > 0 && <span className="paths__arrow">→</span>}<Label node={n} counts={counts} /></Fragment>)}
      {last.kind !== 'choice' && last.children.length > 1 && <span className="paths__fork">（乱数か状態で分かれる）</span>}
      {last.children.length > 0 && <ul>{last.children.map((child, i) => <Branch key={i} node={child} counts={counts} />)}</ul>}
    </li>
  )
}

/**
 * 経路: 状況（と、あれば重ねの軸ごとの選択肢）を選ぶと、その組み合わせで流れを実際に走らせて通ったブロックと選択を木で出す
 * （読むだけ。流れは src/dialogue/<id>.ts）。どの組み合わせからも通らないブロックは警告する
 */
export function Paths({ scene, blocks, situation, onSituation, picks, onPick, counts }: {
  scene: AnyScene<GameState> | undefined
  blocks: readonly string[]
  situation: string
  onSituation: (id: string) => void
  /** 重ねの軸ごとに選んだ選択肢 */
  picks: LayerPicks
  onPick: (layer: string, option: string) => void
  /** ブロックごとの確認の数 */
  counts: Record<string, Counts>
}) {
  const explored = usePaths(scene)
  const situations = Object.entries(situationsOf(scene))
  if (!scene) return null
  const found = explored?.[comboKey(scene, situation, picks)]
  const chosen = layerPicks(scene, picks)
  const reached = new Set(Object.values(explored ?? {}).flatMap((e) => (e ? [...e.blocks] : [])))
  const unreached = explored ? blocks.filter((block) => !reached.has(block)) : []
  return (
    <section className="paths">
      <header className="paths__header">
        <h2>経路</h2>
        <span className="paths__tabs">
          状況:
          {situations.map(([id, s]) => (
            <button key={id} className={id === situation ? 'is-on' : ''} onClick={() => onSituation(id)}>{s.label}</button>
          ))}
        </span>
        {Object.entries(layersOf(scene)).map(([layerId, layer]) => (
          <span key={layerId} className="paths__tabs">
            {layer.label}:
            {Object.entries(layer.options).map(([id, option]) => (
              <button key={id} className={id === chosen[layerId] ? 'is-on' : ''} onClick={() => onPick(layerId, id)}>{option.label}</button>
            ))}
          </span>
        ))}
      </header>
      {!explored && <p className="muted">調べています…</p>}
      {explored && found === null && <p className="muted">この状況は、ゲームの初期状態からは作れません。</p>}
      {found && <ul className="paths__tree">{found.roots.map((node, i) => <Branch key={i} node={node} counts={counts} />)}</ul>}
      {found?.truncated && <p className="paths__warn">経路が多すぎるので、途中までしか調べていません。</p>}
      {unreached.length > 0 && (
        <p className="paths__warn">どの組み合わせからも通らないブロック: {unreached.map((block) => <code key={block}>{block} </code>)}（流れが再生していないか、通る状況の宣言がありません）</p>
      )}
    </section>
  )
}
