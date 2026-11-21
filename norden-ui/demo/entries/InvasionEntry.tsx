import { useState } from 'react'
import { InvasionScreen } from '../../src'
import type { InvasionDraft } from '../../src'
import { CITY_MAP, INDIRECT_UNIT_TYPES, KNIGHTS, MORALE, UNIT_TYPES, cityView, knightsIn } from '../mock/data'
import MockMap from '../mock/MockMap'
import { mockUnitPower } from '../mock/unitPower'
import { Log, useLog, Workbench } from '../Workbench'

/** The demo's supplies a soldier of each unit type takes (the game's SORTIE_SUPPLIES); a mercenary's company none */
const SUPPLIES: Readonly<Record<string, number>> = { infantry: 0.5, archer: 0.5, mage: 0.5, cavalry: 2, rifleman: 5, artillery: 10 }
const SUMMON_SUPPLIES: Readonly<Record<string, number>> = { dragon: 500, golem: 200, behemoth: 1000 }
const mockArmySupplies = (units: InvasionDraft['units']) => Math.ceil(units.reduce((sum, item) => {
  const knight = KNIGHTS.find(k => k.id === item.knightId)
  if (knight?.mercenary) return sum
  if (knight?.summon) return sum + (SUMMON_SUPPLIES[item.unitType] ?? 0)
  return sum + item.soldiers * (SUPPLIES[item.unitType] ?? 0)
}, 0))

const knightName = (id: string | null) => (id ? KNIGHTS.find(knight => knight.id === id)?.name ?? id : '間接指揮')
const describe = (draft: InvasionDraft) => `軍団長 ${knightName(draft.commander)}／` + draft.units
  .map(item => `${knightName(item.knightId)}:${UNIT_TYPES.find(type => type.id === item.unitType)?.name}×${item.soldiers}`).join(', ')

export default function InvasionEntry() {
  const [log, add] = useLog()
  const [pool, setPool] = useState(1200)
  const [supplyPool, setSupplyPool] = useState(1500)
  const [limit, setLimit] = useState(false)
  const [busy, setBusy] = useState(true)
  const [defense, setDefense] = useState(false)
  const [instance, setInstance] = useState(0)
  const knights = knightsIn('P012').map(knight => (busy && knight.id === 'k1' ? { ...knight, unavailableReason: '内政を担当中' } : knight))

  return <Workbench variant="screen"
    stage={<>
      <MockMap routes={[{ from: 'P012', to: 'P004', color: '#ff6a3d' }]} />
      <InvasionScreen key={`${instance}-${pool}-${defense}`} mode={defense ? 'defense' : 'invasion'} from={cityView('P012')} to={cityView('P004')} defenders={knightsIn('P004').length}
        knights={knights} unitTypes={UNIT_TYPES} indirectUnitTypes={INDIRECT_UNIT_TYPES} maxSoldiers={1000} soldierPool={pool} morale={MORALE} unitPower={mockUnitPower}
        supplyPool={defense ? undefined : supplyPool} armySupplies={mockArmySupplies}
        validate={limit ? draft => (draft.units.length > 2 ? '一度に出撃できるのは2部隊までです' : null) : undefined}
        onConfirm={draft => add(`${defense ? '防衛' : '予約'}: ${describe(draft)}`)} onCancel={defense ? undefined : () => add('やめる')} />
    </>}
    controls={<>
      <h2>侵攻画面</h2>
      <p>{CITY_MAP.P012!.name}から{CITY_MAP.P004!.name}への侵攻。まず軍団長を選び、ほかの騎士や間接指揮部隊（歩兵・弓兵）を加えて6部隊まで編成します。領主が加わると軍団長になります。</p>
      <label htmlFor="soldier-pool">出発都市の兵数</label>
      <select id="soldier-pool" value={pool} onChange={event => setPool(Number(event.target.value))}>
        {[200, 600, 1200, 3000].map(value => <option key={value} value={value}>{value}人</option>)}
      </select>
      <label htmlFor="supply-pool">出発都市の物資（歩兵・弓兵・魔術師 0.5／騎兵 2／ライフル兵 5／砲兵 10 ×兵数、傭兵なし）</label>
      <select id="supply-pool" value={supplyPool} onChange={event => setSupplyPool(Number(event.target.value))}>
        {[200, 800, 1500, 5000].map(value => <option key={value} value={value}>{value}</option>)}
      </select>
      <label className="checkbox"><input type="checkbox" checked={defense} onChange={event => setDefense(event.target.checked)} />防衛軍団の編成（mode="defense"。やめる・閉じるなし）</label>
      <label className="checkbox"><input type="checkbox" checked={busy} onChange={event => setBusy(event.target.checked)} />選べない騎士を含める</label>
      <label className="checkbox"><input type="checkbox" checked={limit} onChange={event => setLimit(event.target.checked)} />ホストの規則: 2部隊まで</label>
      <button className="reset-button" onClick={() => setInstance(value => value + 1)}>画面を開き直す</button>
      <Log entries={log} />
    </>}
  />
}
