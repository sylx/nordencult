import { CHARACTER_MAP } from '../data/character'
import { factionName } from '../data/faction'
import { GameRuleError } from '../game/errors'
import { carryOutPrisonerOrder, isFamily, prisonerMonths, RELATION_LABELS, relationTo, type PrisonerOrderOutcome } from '../game'
import { gameScene } from './define'
import { holding, ordering, persuadingKin } from './prisonerSituations'
import script from './persuadePrisoner.json'

/** The blocks of a persuasion by what the persuader is to the prisoner: pleading, won over, and turned down */
const BLOCKS = {
  none: ['plead', 'accept', 'refuse'],
  family: ['pleadFamily', 'acceptFamily', 'refuseFamily'],
  married: ['pleadMarried', 'acceptMarried', 'refuseMarried'],
  friend: ['pleadFriend', 'acceptFriend', 'refuseFriend'],
  rival: ['pleadRival', 'acceptRival', 'refuseRival'],
} as const

/** What the persuader is to the prisoner, as the blocks go: 血縁, 配偶者, 親友, ライバル, or nothing */
function bond(prisoner: string, persuader: string): keyof typeof BLOCKS {
  const relation = relationTo(prisoner, persuader)
  if (relation === 'married') return 'married'
  if (isFamily(relation)) return 'family'
  if (relation === 'best_friend') return 'friend'
  return relation === 'rival' ? 'rival' : 'none'
}

/**
 * Persuading a prisoner (登用), as the progress phase starts: the knight chosen visits them in their cell and pleads,
 * and the draw (carryOutPrisonerOrder, at persuadeChance) decides whether they are won over. The pleading and the answer
 * are lines of their own when the persuader is family (血縁), married to them, a best friend or a rival of theirs. The
 * persuader's lines change with their 口調, the prisoner's with theirs
 */
export const persuadePrisonerScene = gameScene(script, { prisoner: 'character' }, async (ctx, { prisoner }) => {
  const order = ctx.state.prisonerOrders.find((o) => o.prisoner === prisoner && o.kind === 'persuade')
  if (order?.kind !== 'persuade') throw new GameRuleError(`${CHARACTER_MAP[prisoner]?.name ?? prisoner}の登用は予約されていません`)
  const { persuader } = order
  const relation = relationTo(prisoner, persuader)
  ctx.bind({
    prisoner, persuader, city: ctx.state.characters[prisoner].cityId!, faction: factionName(order.factionId),
    months: prisonerMonths(ctx.state, prisoner), kin: relation ? RELATION_LABELS[relation] : '',
  })
  const [plead, accept, refuse] = BLOCKS[bond(prisoner, persuader)]
  await ctx.play('enter')
  await ctx.play(plead)
  // Set by the update below (a let of the union, not narrowed to its first value)
  let outcome = 'void' as PrisonerOrderOutcome
  ctx.update((s) => {
    const result = carryOutPrisonerOrder(s, order.id, () => ctx.random())
    outcome = result.outcome
    return result.state
  })
  if (outcome === 'recruited') await ctx.play(accept)
  else if (outcome === 'refused') await ctx.play(refuse)
}, (state) => {
  const order = state.prisonerOrders.find((o) => o.kind === 'persuade')
  return order ? { prisoner: order.prisoner } : null
}, {
  plain: {
    label: '縁の無い騎士が説得する',
    setup: (state) => {
      // ラルフ (090, レオニス帝国) held in フルーエン 11 months (so that the draw goes either way), persuaded by エルヴィン (016)
      const s = ordering(holding(state, 'carta', '090', 'P012', 11), { kind: 'persuade', factionId: 'carta', prisoner: '090', persuader: '016' })
      return s && { state: s, input: { prisoner: '090' } }
    },
  },
  // Those related to each other in the character data
  family: { label: '血縁が説得する', setup: (state) => persuadingKin(state, (r) => r !== 'married' && isFamily(r)) },
  married: { label: '配偶者が説得する', setup: (state) => persuadingKin(state, (r) => r === 'married') },
  friend: { label: '親友が説得する', setup: (state) => persuadingKin(state, (r) => r === 'best_friend') },
  rival: { label: 'ライバルが説得する', setup: (state) => persuadingKin(state, (r) => r === 'rival') },
})
