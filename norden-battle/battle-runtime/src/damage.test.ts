import { describe, expect, it } from 'vitest';
import { applyMorale, moraleChange } from './morale';
import { typeTraits, type UnitStatus } from './unitStatus';
import { basicAttack, basicDefense, calcCounter, calcDamage, COUNTER_HIT, counterRate, damageFactors, FIXED_ATTACK_SOLDIERS, STANDARD_UNIT, type Fighter } from './damage';
import type { UnitType } from '@norden/map-runtime/core/units';

const fighter = (type: UnitType, soldiers: number): Fighter => ({
  type,
  soldiers,
  morale: 50,
  leadership: 50,
  strength: 50,
  encircled: false,
  guarding: false,
  supporters: 0,
  defense: 0,
  walled: false,
  elevation: 0,
});

describe('攻撃力が残りの兵数に依存しない兵種', () => {
  it('魔術師・上級魔術師・ドラゴン・ゴーレム・ベヒーモスは残りの兵数に関わらず同じダメージ', () => {
    for (const type of Object.keys(FIXED_ATTACK_SOLDIERS) as UnitType[]) {
      const def = fighter('infantry', 1000);
      expect(calcDamage(fighter(type, 50), def, COUNTER_HIT, 0)).toBe(calcDamage(fighter(type, 3000), def, COUNTER_HIT, 0));
    }
  });

  it('ほかの兵種は兵数が多いほどダメージが大きい', () => {
    const def = fighter('infantry', 1000);
    expect(calcDamage(fighter('infantry', 300), def, COUNTER_HIT, 0)).toBeLessThan(calcDamage(fighter('infantry', 900), def, COUNTER_HIT, 0));
  });
});

describe('兵科の熟練（攻撃力・防御力の割合）', () => {
  const base = (att: Fighter, def: Fighter) => damageFactors(att, def, COUNTER_HIT).base;
  it('与える基本ダメージに 1 + 攻撃力の割合を掛け、受ける基本ダメージを 1 + 防御力の割合で割る', () => {
    const att = fighter('cavalry', 500);
    const def = fighter('infantry', 500);
    expect(base({ ...att, attackBonus: 0.2 }, def)).toBeCloseTo(base(att, def) * 1.2);
    expect(base(att, { ...def, defenseBonus: 0.1 })).toBeCloseTo(base(att, def) / 1.1);
    // 攻撃する側の防御力・攻撃される側の攻撃力は効かない
    expect(base({ ...att, defenseBonus: 0.5 }, { ...def, attackBonus: 0.5 })).toBeCloseTo(base(att, def));
  });

  it('反撃にも効く（反撃する側の攻撃力・反撃を受ける側の防御力）', () => {
    const att = fighter('cavalry', 500);
    const def = fighter('infantry', 800);
    expect(calcCounter(att, { ...def, attackBonus: 0.1 }, 0)).toBeGreaterThan(calcCounter(att, def, 0));
    expect(calcCounter({ ...att, defenseBonus: 0.1 }, def, 0)).toBeLessThan(calcCounter(att, def, 0));
  });

  it('基本攻撃力・基本防御力に出る', () => {
    expect(basicAttack({ ...STANDARD_UNIT, attackBonus: 0.1 })).toBe(Math.round(basicAttack(STANDARD_UNIT) * 1.1));
    expect(basicDefense({ ...STANDARD_UNIT, defenseBonus: 0.1 })).toBe(110);
  });
});

describe('近接の迎撃の構えの割増（方円・鉄壁）', () => {
  const att = fighter('cavalry', 500);
  const def = { ...fighter('infantry', 800), guarding: true };
  it('構えの間、受けるダメージをさらに 1 + 割増で割り、反撃に 1 + 割増を掛ける', () => {
    const plain = damageFactors(att, def, COUNTER_HIT).intercept;
    expect(damageFactors(att, { ...def, guardBonus: 0.2 }, COUNTER_HIT).intercept).toBeCloseTo(plain / 1.2);
    expect(counterRate({ ...def, guardBonus: 0.1 })).toBeCloseTo(counterRate(def) * 1.1);
  });

  it('構えていなければ効かない', () => {
    const idle = { ...def, guarding: false };
    expect(damageFactors(att, { ...idle, guardBonus: 0.2 }, COUNTER_HIT).intercept).toBe(1);
    expect(counterRate({ ...idle, guardBonus: 0.2 })).toBe(counterRate(idle));
  });
});

describe('魔法相性', () => {
  const magic = { ...COUNTER_HIT, magic: true };
  const mage = fighter('mage', 400);
  it('ゴーレムは魔法で受けるダメージが 2 倍、ドラゴンは 0.75 倍', () => {
    const golem = fighter('golem', 800);
    const dragon = fighter('dragon', 600);
    expect(damageFactors(mage, golem, magic).magic).toBe(2);
    expect(damageFactors(mage, dragon, magic).magic).toBe(0.75);
    expect(damageFactors(mage, fighter('infantry', 1000), magic).magic).toBe(1);
  });
  it('魔法でなければ効かない', () => {
    expect(damageFactors(fighter('infantry', 1000), fighter('golem', 800), COUNTER_HIT).magic).toBe(1);
  });
});

describe('間接攻撃', () => {
  const archer = fighter('archer', 800);
  const indirect = { ...COUNTER_HIT, indirect: true };
  it('ライフル兵・砲兵は間接攻撃で受けるダメージが 0.8 倍', () => {
    expect(damageFactors(archer, fighter('rifleman', 600), indirect).indirect).toBe(0.8);
    expect(damageFactors(archer, fighter('artillery', 300), indirect).indirect).toBe(0.8);
    expect(damageFactors(archer, fighter('infantry', 1000), indirect).indirect).toBe(1);
  });
  it('直接攻撃には効かない', () => {
    expect(damageFactors(archer, fighter('rifleman', 600), COUNTER_HIT).indirect).toBe(1);
  });
});

describe('一斉攻撃の士気', () => {
  it('攻撃された側の士気の減り方は、加わった味方 1 隊で 2 倍、2 隊で 3 倍', () => {
    const base = moraleChange(100, 0, 50, 50).defender;
    expect(base).toBeLessThan(0);
    expect(moraleChange(100, 0, 50, 50, 1).defender).toBe(base * 2);
    expect(moraleChange(100, 0, 50, 50, 2).defender).toBe(base * 3);
    // 攻撃した側の増え方は変わらない
    expect(moraleChange(100, 0, 50, 50, 2).attacker).toBe(moraleChange(100, 0, 50, 50).attacker);
  });
});

describe('士気が減らない兵種', () => {
  it('ドラゴン・ゴーレム・ベヒーモス・ブレインは士気が減らない（増えはする）', () => {
    for (const type of ['dragon', 'golem', 'behemoth', 'brain'] as const) {
      const s = { ...typeTraits(type), morale: 50 } as UnitStatus;
      applyMorale(s, -20);
      expect(s.morale).toBe(50);
      applyMorale(s, 5);
      expect(s.morale).toBe(55);
    }
    const inf = { ...typeTraits('infantry'), morale: 50 } as UnitStatus;
    applyMorale(inf, -20);
    expect(inf.morale).toBe(30);
  });
});
