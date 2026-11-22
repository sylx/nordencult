import type { CityTier } from '../../data/buildings'

/**
 * The numbers of the economy, all provisional: tune them by playing a few turns
 * (M002-27). Tests compute what they expect from these, so changing them does
 * not break the tests.
 */

/** Gold in a faction's treasury at the start when its data does not say */
export const INITIAL_GOLD = 500

/** Gold a turn per point of effective 商業 (1: a city's income is its 商業) */
export const GOLD_PER_MARKET = 1
/** Gold each knight of a faction is paid a turn (none for now) */
export const SALARY = 0

/** Morale of a city's soldiers at the start when its data does not say */
export const INITIAL_MORALE = 70

/** A city's supplies and soldiers at the start, per point of 生産, when its data does not say */
export const INITIAL_SUPPLIES_PER_PRODUCTION = 2
export const INITIAL_TROOPS_PER_PRODUCTION = 5

/** The population a city needs for tier 2 (中都市) and tier 3 (大都市); its tier rises as its population reaches them */
export const CITY_POPULATION_TIER_2 = 10000
export const CITY_POPULATION_TIER_3 = 30000
export const TIER_POPULATION: readonly [number, number] = [CITY_POPULATION_TIER_2, CITY_POPULATION_TIER_3]
/** Building slots of each tier */
export const TIER_SLOTS: Readonly<Record<CityTier, number>> = { 1: 2, 2: 4, 3: 6 }
/** Building slots of a city with a fixed picture (聖地・要塞: City.image), whatever its tier */
export const FIXED_SLOTS = 4

/**
 * The governor's bonus from an ability: none up to ABILITY_BASE, rising
 * linearly to GOVERNOR_MAX_BONUS at 100 (商業: 政治, 生産: 政治と知力の平均)
 */
export const ABILITY_BASE = 50
export const GOVERNOR_MAX_BONUS = 0.125

/** Morale soldiers gain each turn by themselves */
export const NATURAL_TRAINING = 1

/** Knights holding one officer role at most */
export const OFFICERS_PER_ROLE = 2

/**
 * 内政担当官. A role's power X is the sum of its officers' weighted abilities
 * (商業・生産: (政治×2 + 知力) / 3, 訓練: (武力×2 + 統率) / 3, 募兵: (魅力×3 + 武力) / 4, 研究: 知力).
 * Each turn the 商業・生産・募兵・研究 officers spend a random AFFAIRS_BUDGET_MIN..MAX of their budget (what is left of it at most):
 * - 商業・生産: base + spent × X/100 × GROWTH_COEF_*, its fraction rounded up by that chance (0.22: 22% of the turns)
 * - 研究: research points for the faction, spent × X/100 × GROWTH_COEF_RESEARCH rounded as 商業・生産
 * - 募兵: soldiers + spent × X/100 (joining at the recruits' morale)
 * - 訓練 (no gold): 練度 + max(1, X × GROWTH_COEF_TRAINING)
 */
export const AFFAIRS_BUDGET_MIN = 80
export const AFFAIRS_BUDGET_MAX = 150
/** Gold a city can set aside for each role */
export const AFFAIRS_BUDGET_LIMIT = 1000
export const GROWTH_COEF_COMMERCE = 0.033
export const GROWTH_COEF_PRODUCTION = 0.033
export const GROWTH_COEF_TRAINING = 0.1
export const GROWTH_COEF_RESEARCH = 0.15

/**
 * The research buildings' points (their researchPoints effect) are × (1 + RESEARCH_BRANCH_BONUS) while the
 * faction researches a technology of their branch (物理文明・魔法文明); the officers' have no branch
 */
export const RESEARCH_BRANCH_BONUS = 0.5

/**
 * Population growth a turn, from the base 商業・生産 after the officers raised them:
 * floor((経済 + 施設) × 領主 × (1 + the buildings' 人口の伸び)), where
 * - 経済: 商業 × POP_GROWTH_COEF_MARKET + 生産 × POP_GROWTH_COEF_PRODUCTION
 * - 施設: the buildings standing × POP_GROWTH_FACILITY_BASE
 * - 領主: 1 + (政治 + 魅力) / POP_GROWTH_GOVERNOR_DIVISOR (1 without a lord)
 */
export const POP_GROWTH_COEF_MARKET = 0.5
export const POP_GROWTH_COEF_PRODUCTION = 0.2
export const POP_GROWTH_FACILITY_BASE = 50
export const POP_GROWTH_GOVERNOR_DIVISOR = 800

/** Soldiers a city can recruit in a turn, per point of effective 生産 (before the bonuses) */
export const RECRUIT_PER_PRODUCTION = 5
/** Gold per soldier recruited */
export const RECRUIT_GOLD = 0.2
/** Morale of new soldiers (before the buildings') */
export const RECRUIT_MORALE = 20

/** Equipment slots of each knight (not a mercenary's): each wears a relic of the faction's box (RelicItem.equippedBy) */
export const EQUIPMENT_SLOTS = 2

/** A summoned unit's 統率・武力・知力, each rolled from this range (both ends included) when it is summoned */
export const SUMMON_ABILITY_RANGE: readonly [number, number] = [60, 90]
/** A summoned unit's 政治・魅力: it never takes domestic affairs */
export const SUMMON_FIXED_ABILITY = 10
/** Most characters of a summoned unit's name */
export const SUMMON_NAME_MAX = 12
/** HP a summoned unit staying in a city gets back each economy run, as a share of its most */
export const SUMMON_RECOVERY_RATE = 0.1
/** Morale of a summoned unit in battle, whatever the city's (as a mercenary's) */
export const SUMMON_MORALE = 70

/**
 * 法王府 repairs a relic for ceil((its repair's gold + supplies) × rate) gold. The rate is PAPAL_REPAIR_RATE, never less
 * (asking 法王府 is never cheaper than a relic needing no technology, whatever the faction has researched); for a relic
 * whose repair needs a technology, plus PAPAL_REPAIR_RATE_RISE for every PAPAL_REPAIR_RISE_POINTS research points the
 * faction still lacks to reach it: of the technology and every one it requires, those not researched yet, less what it
 * has put into them (the farther the faction is from the technology, the more it depends on 法王府). The rise is set so
 * that ライフル with nothing of 物理文明・火薬・ライフル researched (700 points) costs 3.5 times
 */
export const PAPAL_REPAIR_RATE = 2.5
export const PAPAL_REPAIR_RATE_RISE = 1
export const PAPAL_REPAIR_RISE_POINTS = 700

/** 法王府 turns down a repair that would cost more gold than this */
export const PAPAL_REPAIR_MAX_GOLD = 5000

/** A mercenary's monthly fee is their 契約金 / this */
export const MERCENARY_MONTHLY_DIVISOR = 6
/** A mercenary's rank by their 契約金 before the standing: the first whose least it reaches (the mercenary screen shows it, not the price) */
export const MERCENARY_RANKS = [['S', 10000], ['A', 5000], ['B', 3000], ['C', 2000], ['D', 0]] as const
/** How many roads from a city it can hire mercenaries at, with a 酒場 and with a 傭兵ギルド (with neither: none) */
export const MERCENARY_REACH_TAVERN = 1
export const MERCENARY_REACH_GUILD = 2
/** Soldiers a mercenary gets back each economy run, as a share of their 最大兵力 */
export const MERCENARY_RECOVERY_RATE = 0.1
/** Morale of a mercenary's soldiers, whatever the city's */
export const MERCENARY_MORALE = 70
/** A contract asks no renewal fee for this many months; after that, at this chance each economy run */
export const MERCENARY_RENEWAL_MIN_MONTHS = 6
export const MERCENARY_RENEWAL_CHANCE = 1 / 3
/** The renewal fee as a share of the 契約金 */
export const MERCENARY_RENEWAL_RATE = 0.5
/** The standing with the mercenaries goes from -this to this */
export const MERCENARY_STANDING_LIMIT = 100
/** Standing gained by hiring a mercenary, and each economy run by each 酒場 and 傭兵ギルド of the faction */
export const STANDING_HIRE = 5
export const STANDING_TAVERN = 1
export const STANDING_GUILD = 2
/** Standing lost when the contract of a mercenary short of soldiers ends (dismissed, not renewed, not paid), and when one is wiped out */
export const STANDING_DISMISS_REDUCED = -10
export const STANDING_WIPED_OUT = -15
/** The price of a mercenary is × (1 − standing / 100 × their プライド × this) */
export const STANDING_PRICE_RATE = 0.1
/** A mercenary signs at a standing of (their プライド − STANDING_PRIDE_BASE) × STANDING_PRIDE_STEP or more */
export const STANDING_PRIDE_BASE = 2
export const STANDING_PRIDE_STEP = 20

/** The chance a mercenary not hired or a 放浪 knight goes on to a neighbouring city in a progress phase */
export const ROAM_MOVE_CHANCE = 0.5

/**
 * Supplies each soldier of a unit type takes as an invasion sets out (出撃), the army carrying them. A mercenary's
 * company takes none (ランツクネヒト is theirs alone: listed for a knight who might lead it)
 */
export const SORTIE_SUPPLIES: Readonly<Record<string, number>> = {
  infantry: 0.5, archer: 0.5, mage: 0.5, cavalry: 2, rifleman: 5, artillery: 10, landsknecht: 0.5,
}
/** Supplies a summoned unit takes as an invasion sets out, whatever its HP (by its monster's unit type) */
export const SORTIE_SUMMON_SUPPLIES: Readonly<Record<string, number>> = { dragon: 500, golem: 200, behemoth: 1000 }
/**
 * Share of the supplies of the units coming out of the invasion alive (each soldier left; a summoned unit left with any HP)
 * given back to the city they get to after it: the one taken, the one gone back or retreated to, the one entered
 */
export const SORTIE_REFUND_RATE = 0.5
/** Gold each soldier setting out on an invasion costs (not used yet) */
export const SORTIE_GOLD = 0.05

// ── 騎士の成長・状態 (M012) ──
// Settled in M012-09 by the battle simulator (npm run sim): a unit's 勲功 is about 15 a battle (MERIT_* below), so that
// 成長度 3 grows 統率・武力 +1〜+2 in 6 battles, reaches 兵科 LV 1・2・3 in about 5・15・25 battles of that unit type,
// and grows 政治・魅力 +1〜+2 in 12 months as a lord or an officer. Provisional until the balance milestone

/**
 * Each 成長度's (1..5) multiplier ×10 of experience: a knight gains merit × this of combat experience, and
 * DOMESTIC_EXP_PER_MONTH × this a month of domestic experience (about √2 times as much a step)
 */
export const GROWTH_RATES: Readonly<Record<1 | 2 | 3 | 4 | 5, number>> = { 1: 5, 2: 7, 3: 10, 4: 14, 5: 20 }
/** Domestic experience a month as a lord or an officer, × GROWTH_RATES (成長度 3: 70) */
export const DOMESTIC_EXP_PER_MONTH = 7
/** Each this much of a branch's experience raises one of its abilities by 1 */
export const GAIN_STEP = 600
/** The highest an ability grows to (one of the data's above it stays as it is) */
export const ABILITY_MAX = 100
/** A unit type's experience reaching each of these is 兵科 LV 1, 2, 3 */
export const UNIT_LEVEL_EXP: readonly number[] = [750, 2250, 3750]
/** What 負傷・病気 multiply the abilities by (both at once: multiplied together) */
export const CONDITION_RATES: Readonly<Record<'injured' | 'sick', Readonly<Record<'politics' | 'intelligence' | 'leadership' | 'strength' | 'charm', number>>>> = {
  injured: { politics: 1, intelligence: 0.8, leadership: 0.9, strength: 0.8, charm: 1 },
  sick: { politics: 0.8, intelligence: 0.8, leadership: 0.8, strength: 0.8, charm: 0.8 },
}
/** 鼓舞: a 政治家 of 政治 this or more has it, and a 君主 of INSPIRE_RULER_POLITICS or more */
export const INSPIRE_POLITICIAN_POLITICS = 80
export const INSPIRE_RULER_POLITICS = 70
/** 勲功: for each attack (迎撃の自動攻撃 too, not 反撃), each time attacked, each enemy unit wiped out */
export const MERIT_ATTACK = 2
export const MERIT_ATTACKED = 1
export const MERIT_KILL = 4
/** The commander's share of the 勲功 of a unit they lead indirectly (as INDIRECT_ABILITY_RATE) */
export const INDIRECT_MERIT_RATE = 0.5
/** 負傷: the chance a knight whose unit is wiped out is injured, and the months it takes to heal */
export const INJURY_CHANCE = 0.33
export const INJURY_MONTHS = 3
/** 病気: the months it takes to heal */
export const SICKNESS_MONTHS = 3
/**
 * 兵科 LV 1..3 (index 0..2): the attack and defense a knight's unit of that type gains (0.05 = +5%). 歩兵 gains defense
 * first; the others attack only
 */
export const UNIT_LEVEL_BONUS: Readonly<Record<'cavalry' | 'infantry' | 'archer' | 'rifleman' | 'artillery' | 'mage', readonly { attack: number; defense: number }[]>> = {
  cavalry: [{ attack: 0.05, defense: 0 }, { attack: 0.1, defense: 0 }, { attack: 0.2, defense: 0 }],
  infantry: [{ attack: 0, defense: 0.05 }, { attack: 0.05, defense: 0.05 }, { attack: 0.1, defense: 0.1 }],
  archer: [{ attack: 0.05, defense: 0 }, { attack: 0.1, defense: 0 }, { attack: 0.2, defense: 0 }],
  rifleman: [{ attack: 0.05, defense: 0 }, { attack: 0.1, defense: 0 }, { attack: 0.2, defense: 0 }],
  artillery: [{ attack: 0.05, defense: 0 }, { attack: 0.1, defense: 0 }, { attack: 0.2, defense: 0 }],
  mage: [{ attack: 0.05, defense: 0 }, { attack: 0.1, defense: 0 }, { attack: 0.2, defense: 0 }],
}
/** 方円・鉄壁: how much stronger the melee intercept stance (迎撃の構え) of the knight's unit is (0.1 = +10%) */
export const TRAIT_GUARD_BONUS: Readonly<Record<'formation' | 'ironWall', number>> = { formation: 0.1, ironWall: 0.2 }
/** The 兵科 LV of 魔術師 at which the unit is drawn as 上級魔術師 (the picture only) */
export const WIZARD_LOOK_LEVEL = 3
/** 専門: a 研究担当官's own research points are worth this much more while their faction researches a technology of their 系統 */
export const SPECIALTY_RESEARCH_BONUS = 0.2
