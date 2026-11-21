import { CHARACTER_MAP } from '../data/character'
import { factionName } from '../data/faction'
import { GameRuleError } from '../game/errors'
import { carryOutPrisonerOrder, executionDeserters, executionGrudges, prisonerOrderStands, rulerOf } from '../game'
import { gameScene } from './define'
import { holding, ordering, serving } from './prisonerSituations'
import script from './executePrisoner.json'

/**
 * Executing a prisoner (処断), ordered for the progress phase and carried out as it starts (carryOutPrisonerOrder):
 * their last words (by their 口調) at the execution ground, then one of those close to them elsewhere laments it,
 * swearing to hate the faction (the head of their faction when it is one of them, or else the first of them), and
 * those close to them serving the faction leave it (出奔), each with a word. The successor of a head executed is told
 * after it (the game's events). An order that cannot be carried out any more is dropped without a word
 */
export const executePrisonerScene = gameScene(script, { prisoner: 'character' }, async (ctx, { prisoner }) => {
  const order = ctx.state.prisonerOrders.find((o) => o.prisoner === prisoner && o.kind === 'execute')
  if (!order) throw new GameRuleError(`${CHARACTER_MAP[prisoner]?.name ?? prisoner}の処断は予約されていません`)
  if (!prisonerOrderStands(ctx.state, order)) {
    ctx.update((s) => carryOutPrisonerOrder(s, order.id).state)
    return
  }
  const deserters = executionDeserters(ctx.state, prisoner)
  const mourners = executionGrudges(ctx.state, prisoner)
  const from = ctx.state.characters[prisoner].factionId
  const head = from ? rulerOf(ctx.state, from) : undefined
  const mourner = mourners.find((id) => id === head) ?? mourners[0]
  ctx.bind({ prisoner, city: ctx.state.characters[prisoner].cityId!, faction: factionName(order.factionId) })
  ctx.update((s) => carryOutPrisonerOrder(s, order.id, () => ctx.random()).state)
  await ctx.play('execution')
  if (mourner) {
    ctx.bind({ mourner })
    await ctx.play('lament')
  }
  for (const deserter of deserters) {
    ctx.bind({ deserter })
    await ctx.play('desert')
  }
}, (state) => {
  const order = state.prisonerOrders.find((o) => o.kind === 'execute')
  return order ? { prisoner: order.prisoner } : null
}, {
  alone: {
    label: '縁者がいない',
    setup: (state) => {
      // ミレイ (013, レオニス帝国) held in フルーエン
      const s = ordering(holding(state, 'carta', '013', 'P012'), { kind: 'execute', factionId: 'carta', prisoner: '013' })
      return s && { state: s, input: { prisoner: '013' } }
    },
  },
  mourned: {
    label: '縁者が嘆く',
    setup: (state) => {
      // クラリス (015) held in アンバリア: her father マルクス (029), the head of カルタ書院, laments her
      const s = ordering(holding(state, 'leonis', '015', 'P004'), { kind: 'execute', factionId: 'leonis', prisoner: '015' })
      return s && { state: s, input: { prisoner: '015' } }
    },
  },
  deserted: {
    label: '縁者が出奔する',
    setup: (state) => {
      // マグダ (062) held in ラーヴェン, where her sister ユッタ (061) serves カルタ書院
      const held = holding(state, 'carta', '062', 'P026')
      const s = ordering(held && serving(held, '061', 'carta', 'P026'), { kind: 'execute', factionId: 'carta', prisoner: '062' })
      return s && { state: s, input: { prisoner: '062' } }
    },
  },
})
