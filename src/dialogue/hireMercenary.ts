import { CHARACTER_MAP } from '../data/character'
import { GameRuleError } from '../game/errors'
import { citiesOf, contractPrice, dealingsOf, debugSetGold, hireMercenary, hireProblem, isMercenary, mercenaryMarket, prideProblem, withDealing } from '../game'
import type { GameState, MercenaryDealing } from '../game'
import { gameScene } from './define'
import script from './hireMercenary.json'

/**
 * Hiring a mercenary (the mercenary screen's 交渉): they come up and name themselves; those who will not sign with
 * the faction (prideProblem) turn it away there, before any price. The others name their price, their profile (with
 * their abilities) shown to the left of them, and the player signs or not. Short of gold, 契約する cannot be chosen,
 * and says why. The lines change with the mercenary's 口調, and some mercenaries have lines of their own.
 * They greet the faction by what happened between them before (MercenaryState.dealings: GREETINGS), the first time
 * as strangers, and remember being turned down or turning the faction away (hiring them and their wipeout the game
 * rules remember)
 */
export const hireMercenaryScene = gameScene(script, { city: 'city', merc: 'character' }, async (ctx, { city, merc }) => {
  const factionId = ctx.state.activeFaction
  if (!factionId) throw new GameRuleError('手番ではありません')
  if (!isMercenary(merc)) throw new GameRuleError(`${CHARACTER_MAP[merc]?.name ?? merc} は傭兵ではありません`)
  const { fee, monthly } = contractPrice(ctx.state, factionId, merc)
  ctx.bind({ merc, city, company: CHARACTER_MAP[merc].mercenaryInfo!.name, price: fee, monthly })
  await ctx.play('arrive')
  const past = dealingsOf(ctx.state, factionId, merc)
  const greeting = GREETINGS.find(([dealing]) => past.includes(dealing))?.[1] ?? 'greet'
  await ctx.play(greeting)
  // Wiped out serving the faction, they name their price, sign and see it go grudgingly
  const grudge = greeting === 'greetWipedOut'
  if (prideProblem(ctx.state, factionId, merc)) {
    ctx.update((s) => withDealing(s, factionId, merc, 'refused'))
    await ctx.play('refuse')
    return
  }
  await ctx.play(grudge ? 'offerGrudging' : 'offer')
  const pick = await ctx.choose('hire', { disabled: { yes: hireProblem(ctx.state, city, merc) } })
  if (pick === 'yes') {
    ctx.update((s) => hireMercenary(s, city, merc))
    await ctx.play(grudge ? 'acceptGrudging' : 'accept')
  } else {
    ctx.update((s) => withDealing(s, factionId, merc, 'declined'))
    await ctx.play(grudge ? 'declineGrudging' : 'decline')
  }
}, (state) => market(state), {
  hire: {
    label: '雇える',
    setup: (state) => {
      const input = market(state, (merc) => !prideProblem(state, state.activeFaction!, merc))
      return input && { state: debugSetGold(state, state.activeFaction!, 99999), input }
    },
  },
  poor: {
    label: '金が足りない',
    setup: (state) => {
      const input = market(state, (merc) => !prideProblem(state, state.activeFaction!, merc))
      return input && { state: debugSetGold(state, state.activeFaction!, 0), input }
    },
  },
  refused: {
    label: '断られる',
    setup: (state) => {
      // Whoever will not sign with the faction, wherever they are: the scene turns them away before it looks further
      const city = state.activeFaction ? citiesOf(state, state.activeFaction)[0] : undefined
      const merc = Object.keys(state.mercenaries).sort().find((id) => prideProblem(state, state.activeFaction!, id))
      return city && merc ? { state, input: { city, merc } } : null
    },
  },
}, {
  // What happened before between the faction and the mercenary of the input, over any of the situations
  past: {
    label: '経緯',
    options: {
      first: { label: '初めて', apply: (state) => state },
      declined: { label: '前に断った', apply: met('declined') },
      refused: { label: '前に断られた', apply: met('refused') },
      hired: { label: '前に雇っていた', apply: met('hired') },
      wipedOut: { label: '前に全滅させた', apply: met('wipedOut') },
    },
  },
})

/**
 * The greeting by what happened between the faction and the mercenary before, the gravest first. Nothing yet: they
 * meet as strangers (greet)
 */
const GREETINGS = [['wipedOut', 'greetWipedOut'], ['hired', 'greetHired'], ['refused', 'greetRefused'], ['declined', 'greetDeclined']] as const

/** The faction playing having had `dealing` with the mercenary before */
function met(dealing: MercenaryDealing) {
  return (state: GameState, { merc }: { merc: string }): GameState => (state.activeFaction ? withDealing(state, state.activeFaction, merc, dealing) : state)
}

/** A city of the faction playing that has a mercenary within reach (one that `fits`), and the first of them */
function market(state: GameState, fits: (merc: string) => boolean = () => true): { city: string; merc: string } | null {
  for (const city of state.activeFaction ? citiesOf(state, state.activeFaction) : []) {
    const merc = mercenaryMarket(state, city).find(fits)
    if (merc) return { city, merc }
  }
  return null
}
