import { factionName } from '../data/faction'
import { GameRuleError } from '../game/errors'
import { executePrisoner, executionDeserters, executionGrudges, holderOf, prisonerActionProblem, rulerOf } from '../game'
import { gameScene } from './define'
import { holding, serving } from './prisonerSituations'
import script from './executePrisoner.json'

/**
 * Executing a prisoner (処断), there and then: their last words (by their 口調) at the execution ground, then one of
 * those close to them elsewhere laments it, swearing to hate the faction (the head of their faction when it is one of
 * them, or else the first of them), and those close to them serving the faction leave it (出奔), each with a word
 * (executePrisoner). The successor of a head executed is told after it (the game's events)
 */
export const executePrisonerScene = gameScene(script, { prisoner: 'character' }, async (ctx, { prisoner }) => {
  const problem = prisonerActionProblem(ctx.state, prisoner, 'execute')
  if (problem) throw new GameRuleError(problem)
  const holder = holderOf(ctx.state, prisoner)!
  const deserters = executionDeserters(ctx.state, prisoner)
  const mourners = executionGrudges(ctx.state, prisoner)
  const from = ctx.state.characters[prisoner].factionId
  const head = from ? rulerOf(ctx.state, from) : undefined
  const mourner = mourners.find((id) => id === head) ?? mourners[0]
  ctx.bind({ prisoner, city: ctx.state.characters[prisoner].cityId!, faction: factionName(holder) })
  ctx.update((s) => executePrisoner(s, prisoner, () => ctx.random()))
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
  const prisoner = Object.keys(state.characters).sort().find((id) => !prisonerActionProblem(state, id, 'execute'))
  return prisoner ? { prisoner } : null
}, {
  alone: {
    label: '縁者がいない',
    setup: (state) => {
      // ミレイ (013, レオニス帝国) held in フルーエン
      const s = holding(state, 'carta', '013', 'P012')
      return s && { state: s, input: { prisoner: '013' } }
    },
  },
  mourned: {
    label: '縁者が嘆く',
    setup: (state) => {
      // クラリス (015) held in アンバリア: her father マルクス (029), the head of カルタ書院, laments her
      const s = holding(state, 'leonis', '015', 'P004')
      return s && { state: s, input: { prisoner: '015' } }
    },
  },
  deserted: {
    label: '縁者が出奔する',
    setup: (state) => {
      // マグダ (062) held in ラーヴェン, where her sister ユッタ (061) serves カルタ書院
      const held = holding(state, 'carta', '062', 'P026')
      const s = held && serving(held, '061', 'carta', 'P026')
      return s && { state: s, input: { prisoner: '062' } }
    },
  },
})
