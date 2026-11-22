import { describe, expect, it } from 'vitest'
import {
  CHARACTER_LIST, CHARACTER_SPECIALTIES, CHARACTER_START, CHARACTER_TRAITS, DEFAULT_GROWTH_RATE, growthRateOf, isSpecialCharacterId, nextCharacterId,
} from './character'
import { CITY_LIST } from './city'
import { FACTION_MAP } from './faction'
import { UNIT_TYPES_BY_CHARACTER_TYPE } from './unitTypes'

describe('character data', () => {
  const mercenaries = CHARACTER_LIST.filter((c) => c.mercenaryInfo)

  it('starts every mercenary in a city, serving nobody', () => {
    const starts = new Map(CHARACTER_START.map((s) => [s.id, s]))
    const cities = new Set(CITY_LIST.map((c) => c.id))
    for (const { id } of mercenaries) {
      const start = starts.get(id)
      expect(start?.cityId && cities.has(start.cityId), `${id} の開始位置`).toBe(true)
      expect(start?.factionId, `${id} の開始の勢力`).toBeUndefined()
      expect(start?.isLord, `${id} は領主で始まらない`).toBeFalsy()
    }
  })

  it('gives mercenaries soldiers and a pride within their limits', () => {
    for (const { id, mercenaryInfo } of mercenaries) {
      const { maxSoldiers, pride, fee } = mercenaryInfo!
      expect(maxSoldiers, `${id} の最大兵力`).toBeGreaterThan(0)
      expect(maxSoldiers, `${id} の最大兵力`).toBeLessThanOrEqual(1000)
      expect(pride, `${id} のプライド`).toBeGreaterThanOrEqual(1)
      expect(pride, `${id} のプライド`).toBeLessThanOrEqual(5)
      expect(fee, `${id} の契約金`).toBeGreaterThan(0)
    }
  })

  it('gives a company a unit type its leader can lead', () => {
    for (const { id, type, mercenaryInfo } of mercenaries) {
      if (mercenaryInfo!.unitType) expect(UNIT_TYPES_BY_CHARACTER_TYPE[type], `${id} の兵科`).toContain(mercenaryInfo!.unitType)
    }
  })

  it('holds grudges against real factions only, and only among those starting 放浪', () => {
    for (const start of CHARACTER_START) {
      if (!start.grudge) continue
      expect(FACTION_MAP[start.grudge], `${start.id} の怨恨勢力`).toBeDefined()
      expect(start.factionId, `${start.id} は放浪で始まる`).toBeUndefined()
    }
  })

  it('gives each relation both ways, seen from either side', () => {
    const byId = new Map(CHARACTER_LIST.map((c) => [c.id, c]))
    const symmetric = new Set(['married', 'best_friend', 'rival'])
    const parents = new Set(['father', 'mother'])
    const children = new Set(['son', 'daughter'])
    const siblings = new Set(['brother', 'sister'])
    for (const c of CHARACTER_LIST) {
      for (const { relation, characterId } of c.relations ?? []) {
        const back = byId.get(characterId)?.relations?.find((r) => r.characterId === c.id)?.relation
        expect(back, `${characterId} から ${c.id} への関係`).toBeDefined()
        if (symmetric.has(relation)) expect(back, `${c.id} と ${characterId}`).toBe(relation)
        if (parents.has(relation)) expect(children.has(back!), `${c.id} と ${characterId}`).toBe(true)
        if (children.has(relation)) expect(parents.has(back!), `${c.id} と ${characterId}`).toBe(true)
        if (siblings.has(relation)) expect(siblings.has(back!), `${c.id} と ${characterId}`).toBe(true)
      }
    }
  })

  it('gives a 成長度 of 1..5, one of 方円・鉄壁 at most, and a 専門 that is one', () => {
    for (const { id, growthRate, traits, specialty } of CHARACTER_LIST) {
      if (growthRate !== undefined) expect([1, 2, 3, 4, 5], `${id} の成長度`).toContain(growthRate)
      for (const trait of traits ?? []) expect(CHARACTER_TRAITS, `${id} の能力`).toContain(trait)
      expect((traits ?? []).length, `${id} の方円・鉄壁`).toBeLessThanOrEqual(1)
      if (specialty !== undefined) expect(CHARACTER_SPECIALTIES, `${id} の専門`).toContain(specialty)
    }
  })

  it('takes the 成長度 to be 3 when the data leaves it out', () => {
    expect(DEFAULT_GROWTH_RATE).toBe(3)
    const omitted = CHARACTER_LIST.find((c) => c.growthRate === undefined)
    if (omitted) expect(growthRateOf(omitted.id)).toBe(3)
    expect(growthRateOf('no-such-character')).toBe(3)
  })

  it('places no special character (991..999), and makes them 召喚 templates', () => {
    const specials = CHARACTER_LIST.filter((c) => isSpecialCharacterId(c.id))
    expect(specials.map((c) => [c.id, c.type])).toEqual([['991', 'summon'], ['992', 'summon'], ['993', 'summon']])
    for (const { id } of specials) expect(CHARACTER_START.some((s) => s.id === id), `${id} は配置しない`).toBe(false)
  })
})

describe('the ids of special characters', () => {
  it('are 991..999', () => {
    expect(['990', '991', '999', '1000', '001', 'x'].map(isSpecialCharacterId)).toEqual([false, true, true, false, false, false])
  })

  it('are skipped when numbering a new character, which is refused once 990 is taken', () => {
    expect(nextCharacterId([])).toBe('001')
    expect(nextCharacterId(['001', '130'])).toBe('131')
    expect(nextCharacterId(['001', '130', '991', '993'])).toBe('131')
    expect(nextCharacterId(['989', '991'])).toBe('990')
    expect(nextCharacterId(['990', '991'])).toBeNull()
  })
})
