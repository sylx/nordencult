import { CHARACTER_MAP } from '../data/character'
import { factionName } from '../data/faction'
import { GameRuleError } from '../game/errors'
import { carryOutPrisonerOrder, movementOf, type PrisonerOrderOutcome } from '../game'
import { gameScene } from './define'
import { holding, ordering } from './prisonerSituations'
import script from './releasePrisoner.json'

/**
 * Releasing a prisoner (解放), as the progress phase starts: their cell is opened, they say a word as they go (by their
 * 口調) and ride off alone to the nearest city of their faction (carryOutPrisonerOrder); one whose faction has fallen
 * has nowhere to go back to, and wanders
 */
export const releasePrisonerScene = gameScene(script, { prisoner: 'character' }, async (ctx, { prisoner }) => {
  const order = ctx.state.prisonerOrders.find((o) => o.prisoner === prisoner && o.kind === 'release')
  if (!order) throw new GameRuleError(`${CHARACTER_MAP[prisoner]?.name ?? prisoner}の解放は予約されていません`)
  ctx.bind({ prisoner, city: ctx.state.characters[prisoner].cityId!, faction: factionName(order.factionId) })
  // Set by the update below (a let of the union, not narrowed to its first value)
  let outcome = 'void' as PrisonerOrderOutcome
  ctx.update((s) => {
    const result = carryOutPrisonerOrder(s, order.id, () => ctx.random())
    outcome = result.outcome
    return result.state
  })
  if (outcome === 'void') return
  await ctx.play('open')
  const home = movementOf(ctx.state, prisoner)?.to
  if (outcome === 'released' && home) {
    ctx.bind({ home })
    await ctx.play('farewell')
  } else {
    await ctx.play('farewellFallen')
  }
}, (state) => {
  const order = state.prisonerOrders.find((o) => o.kind === 'release')
  return order ? { prisoner: order.prisoner } : null
}, {
  home: {
    label: '元の勢力へ帰る',
    setup: (state) => {
      // クラリス (015, カルタ書院) held in アンバリア
      const s = ordering(holding(state, 'leonis', '015', 'P004'), { kind: 'release', factionId: 'leonis', prisoner: '015' })
      return s && { state: s, input: { prisoner: '015' } }
    },
  },
  fallen: {
    label: '元の勢力が滅んでいる',
    setup: (state) => {
      const held = holding(state, 'leonis', '015', 'P004')
      const fallen = held && { ...held, characters: { ...held.characters, '015': { ...held.characters['015'], factionId: null } } }
      const s = ordering(fallen, { kind: 'release', factionId: 'leonis', prisoner: '015' })
      return s && { state: s, input: { prisoner: '015' } }
    },
  },
})
