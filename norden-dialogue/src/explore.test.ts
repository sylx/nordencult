import { describe, expect, it, vi } from 'vitest'
import { explorePaths, type PathNode } from './explore'
import type { DialogueProviders, Step } from './player'
import { TEXT_VARIANT, cellState, formatReview, reviewCells, withReview, type Review } from './review'
import { defineScene, playBlock, type PlayedLine } from './scene'
import { ScriptedPlayer } from './testing'

const providers: DialogueProviders = {
  character: (id) => (id === '001' ? { name: 'ディルク', tone: 'wild', sheetUrl: '', sheet: { width: 1, height: 1 }, cell: { x: 0, y: 0, width: 1, height: 1 }, face: { x: 0, y: 0, width: 1, height: 1 } } : undefined),
  city: () => undefined,
  background: () => undefined,
  playBgm: vi.fn(),
  playSe: vi.fn(),
}

const script = {
  title: '商人',
  params: { merc: 'character' },
  blocks: {
    greet: [
      { bg: 'market' },
      { narrate: '市場。' },
      { say: '$merc', text: 'やあ。', tones: { wild: 'よう。', quiet: [] }, characters: { '002': 'ふん。' } },
    ],
    bought: [{ name: '商人', text: '毎度。' }],
    haggled: [{ name: '商人', text: '負けましたな。' }],
    offended: [{ name: '商人', text: '帰ります。' }],
    unused: [{ narrate: '誰も通らない。' }],
  },
  choices: { trade: { options: { buy: '買う', haggle: '値切る', leave: '帰る' } } },
} as const

interface State { gold: number }

const scene = defineScene(script, {}, async (ctx: import('./scene').SceneContext<typeof script, State>) => {
  ctx.bind({ merc: '001' })
  await ctx.play('greet')
  const pick = await ctx.choose('trade', { disabled: { buy: ctx.state.gold < 100 ? '金が足りません' : null } })
  if (pick === 'buy') await ctx.play('bought')
  else if (pick === 'haggle') await ctx.play(ctx.random() < 0.5 ? 'haggled' : 'offended')
})

/** The tree as text: a node a line, indented under its parent */
const draw = (nodes: readonly PathNode[], depth = 0): string[] =>
  nodes.flatMap((n) => [`${'  '.repeat(depth)}${n.kind} ${n.name}${n.disabled ? `（${n.disabled}）` : ''}`, ...draw(n.children, depth + 1)])

describe('explorePaths', () => {
  it('walks every choice, and what chance decides', async () => {
    const found = await explorePaths(scene, {}, { state: { gold: 500 }, providers })
    expect(draw(found.roots)).toEqual([
      'block greet',
      '  choice trade',
      '    option buy',
      '      block bought',
      '    option haggle',
      '      block offended',
      '      block haggled',
      '    option leave',
    ])
    expect([...found.blocks].sort()).toEqual(['bought', 'greet', 'haggled', 'offended'])
    expect(found.truncated).toBe(false)
  })

  it('shows the options that cannot be chosen, and does not take them', async () => {
    const found = await explorePaths(scene, {}, { state: { gold: 0 }, providers, seeds: [1] })
    expect(draw(found.roots)[2]).toBe('    option buy（金が足りません）')
    expect(found.blocks.has('bought')).toBe(false)
  })

  it('ends a path where the flow throws', async () => {
    const broken = defineScene(script, {}, async (ctx) => {
      await ctx.play('greet')
    })
    const found = await explorePaths(broken, {}, { state: {}, providers })
    expect(draw(found.roots)).toEqual(['block greet', '  error 変数 merc に値がありません（ctx.bind で入れてください）'])
  })
})

describe('the review of a script', () => {
  it('lists the lines to check: every wording of a line, and the options', () => {
    expect(reviewCells(script).map((c) => c.key)).toEqual([
      'greet/0/text', 'greet/1/text', 'greet/1/tone:wild', 'greet/1/tone:quiet', 'greet/1/char:002',
      'bought/0/text', 'haggled/0/text', 'offended/0/text', 'unused/0/text',
      'choice:trade/buy', 'choice:trade/haggle', 'choice:trade/leave',
    ])
    expect(reviewCells(script)[2]).toMatchObject({ block: 'greet', index: 2, ordinal: 1, variant: 'tone:wild', text: 'よう。' })
  })

  it('takes a line as good unless turned down, and as rewritten once it changes after that', () => {
    let review: Review = {}
    expect(cellState(review, 'greet/1/tone:wild', 'よう。')).toBe('ok')
    review = withReview(review, 'greet/1/tone:wild', { text: 'よう。' })
    review = withReview(review, 'greet/0/text', { text: '市場。', comment: '短い' })
    expect(cellState(review, 'greet/1/tone:wild', 'よう。')).toBe('ng')
    expect(cellState(review, 'greet/1/tone:wild', 'よう！')).toBe('fixed')
    expect(cellState(review, 'greet/0/text', '市場。')).toBe('ng')
    expect(formatReview(review)).toBe([
      '{',
      '  "greet/0/text": { "text": "市場。", "comment": "短い" },',
      '  "greet/1/tone:wild": { "text": "よう。" }',
      '}',
      '',
    ].join('\n'))
    // Records of lines the script no longer has are dropped
    expect(formatReview(review, reviewCells(script).filter((c) => c.variant !== TEXT_VARIANT))).toContain('tone:wild')
    expect(formatReview(review, reviewCells(script).filter((c) => c.variant !== TEXT_VARIANT))).not.toContain('greet/0/text')
    expect(formatReview(withReview(review, 'greet/0/text', undefined), [])).toBe('{}\n')
  })

  it('is told which line is played', async () => {
    const lines: PlayedLine[] = []
    const player = new ScriptedPlayer(providers)
    await playBlock(script, 'greet', { merc: '001' }, { player, onLine: (line) => lines.push(line) })
    expect(lines).toEqual([{ block: 'greet', ordinal: 0, variant: 'text' }, { block: 'greet', ordinal: 1, variant: 'tone:wild' }])
    // A 口調 that says nothing is not played, and not told
    lines.length = 0
    await playBlock(script, 'greet', { merc: '001' }, { player, tones: { merc: 'quiet' }, onLine: (line) => lines.push(line) })
    expect(lines.map((l) => l.ordinal)).toEqual([0])
    expect(player.steps.filter((s: Step) => s.kind === 'message')).toHaveLength(3)
  })
})
