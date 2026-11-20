import { useState } from 'react'
import { PrisonerScreen, SuccessorPicker, type PersuaderView, type PrisonerView } from '../../src'
import { FACTIONS, KNIGHTS } from '../mock/data'
import MockMap from '../mock/MockMap'
import { Log, useLog, Workbench } from '../Workbench'

const [marcus, ernest, lydia, seraphina, oskar, mira, gregor, heinz] = KNIGHTS

/** Two prisoners held in フルーエン: a knight of レオニス帝国, and its head */
const PRISONERS: readonly PrisonerView[] = [
  {
    knight: gregor!, formerFaction: FACTIONS.leonis!, months: 4, personality: ['忠義一筋', '勇猛果敢', '頑固'],
  },
  {
    knight: heinz!, formerFaction: FACTIONS.leonis!, rulerTitle: 'レオニス帝国皇帝', months: 1, personality: ['野心家', '高慢'],
    unavailable: { persuade: '君主は登用できません' },
    executionWarnings: ['レオニス帝国は後継者を立てます', 'オスカー・ブラント（兄弟）が出奔します'],
  },
  { knight: { ...seraphina!, id: 'k4-fallen' }, formerFaction: FACTIONS.esuhara!, fallen: true, months: 12, personality: ['信仰厚い'] },
]

const PERSUADERS: readonly PersuaderView[] = [
  { knight: marcus! },
  { knight: ernest! },
  { knight: lydia!, relation: 'ライバル' },
  { knight: oskar!, relation: '兄弟' },
  { knight: mira!, unavailableReason: '移動予約中です' },
]

type Order = NonNullable<PrisonerView['order']>

export default function PrisonerEntry() {
  const [log, add] = useLog()
  const [count, setCount] = useState(2)
  const [orders, setOrders] = useState<Record<string, Order>>({})
  const [executed, setExecuted] = useState<string[]>([])
  const [succession, setSuccession] = useState(false)
  const nameOf = (id: string) => PERSUADERS.find(item => item.knight.id === id)?.knight.name ?? id
  const prisoners = PRISONERS.slice(0, count).filter(item => !executed.includes(item.knight.id))
    .map(item => ({ ...item, order: orders[item.knight.id] }))
  const order = (id: string, next: Order | null) => setOrders(now => {
    const { [id]: _, ...rest } = now
    return next ? { ...rest, [id]: next } : rest
  })

  return <Workbench variant="screen"
    stage={<>
      <MockMap />
      <PrisonerScreen cityName="フルーエン" prisoners={prisoners} persuaders={() => PERSUADERS}
        onRelease={id => { add(`解放: ${id}`); order(id, { kind: 'release' }) }}
        onPersuade={(id, persuader) => { add(`登用: ${id}（説得役 ${persuader}）`); order(id, { kind: 'persuade', persuader: nameOf(persuader) }) }}
        onExecute={id => { add(`処断: ${id}`); setExecuted(now => [...now, id]) }}
        onCancelOrder={id => { add(`取り消し: ${id}`); order(id, null) }}
        onClose={() => add('戻る')} />
      {succession && (
        <SuccessorPicker factionName="カルタ書院" rulerLabel="院長" previous="マルクス・カルタ"
          candidates={[{ knight: ernest! }, { knight: lydia! }, { knight: mira!, relation: '娘' }]}
          onConfirm={id => { add(`後継者: ${id}`); setSuccession(false) }} />
      )}
    </>}
    controls={<>
      <h2>捕虜画面</h2>
      <p>軍事＞捕虜。都市の捕虜を 1 人ずつ大きな札で出します（立ち絵・能力・性格・元の勢力・捕縛からの月数）。「解放」「登用」は予約で、札に予約の状態と「取り消す」が出ます。「登用」は説得役を選ぶ窓（魅力の高い順で始まり、捕虜との関係を出す。成功率は出さない）。「処断」は確かめる窓に後継者・出奔の警告を出します。選べない行動は理由を出して押せなくします。</p>
      <label>捕虜の数 <select value={count} onChange={event => setCount(Number(event.target.value))}>
        {[0, 1, 2, 3].map(value => <option key={value} value={value}>{value}</option>)}
      </select></label>
      <button className="reset-button" onClick={() => { setOrders({}); setExecuted([]) }}>予約・処断を戻す</button>
      <button className="reset-button" onClick={() => setSuccession(true)}>後継者の選択を開く</button>
      <Log entries={log} />
    </>}
  />
}
