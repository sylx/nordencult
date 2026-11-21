import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { KnightView, PersuaderView, PrisonerView } from '../types'
import PrisonerScreen, { type PrisonerScreenProps } from './PrisonerScreen'
import SuccessorPicker from './SuccessorPicker'

const knight = (id: string, name: string, charm: number, politics = 50): KnightView =>
  ({ id, name, abilities: { leadership: 60, strength: 70, intelligence: 50, politics, charm } })

const elvin: PrisonerView = {
  knight: knight('016', 'エルヴィン', 80), formerFaction: { name: 'レオニス帝国' }, months: 3, personality: ['忠義一筋', '頑固'],
}
const ruler: PrisonerView = {
  knight: knight('001', 'レオニス', 90), formerFaction: { name: 'レオニス帝国' }, rulerTitle: 'レオニス帝国皇帝', months: 1,
  unavailable: { persuade: '君主は登用できません' }, executionWarnings: ['レオニス帝国は後継者を立てます', 'クラリス（娘）が出奔します'],
}
const PERSUADERS: PersuaderView[] = [
  { knight: knight('020', 'バレル', 40) },
  { knight: knight('021', 'マリナ', 85), relation: 'ライバル' },
  { knight: knight('022', 'ゴード', 95), unavailableReason: '移動予約中です' },
]

function show(props: Partial<PrisonerScreenProps> = {}) {
  const handlers = { onRelease: vi.fn(), onPersuade: vi.fn(), onExecute: vi.fn(), onCancelOrder: vi.fn(), onClose: vi.fn(), persuaders: vi.fn(() => PERSUADERS) }
  render(<PrisonerScreen cityName="フルーエン" prisoners={[elvin, ruler]} {...handlers} {...props} />)
  return handlers
}

const card = (name: string) => within(screen.getByRole('article', { name }))

describe('PrisonerScreen', () => {
  it('shows each prisoner on a card: abilities, personality, the faction they served and the months held', () => {
    show()
    expect(document.querySelector('.norden-prisoner-city')).toHaveTextContent('フルーエンの捕虜')
    const elvinCard = card('エルヴィン')
    expect(elvinCard.getByLabelText('捕縛から3ヶ月目')).toBeInTheDocument()
    expect(elvinCard.getByText('レオニス帝国')).toBeInTheDocument()
    expect(elvinCard.getByText('忠義一筋')).toBeInTheDocument()
    expect(elvinCard.getByText('頑固')).toBeInTheDocument()
    expect(elvinCard.getByText('魅力')).toBeInTheDocument()
    expect(elvinCard.getByText('80')).toBeInTheDocument()
    expect(card('レオニス').getByText('レオニス帝国皇帝')).toBeInTheDocument()
  })

  it('marks a prisoner whose faction has fallen', () => {
    show({ prisoners: [{ ...elvin, fallen: true }] })
    expect(card('エルヴィン').getByText('滅亡')).toBeInTheDocument()
  })

  it('says so when the city holds nobody', () => {
    show({ prisoners: [] })
    expect(screen.getByText('この都市に捕虜はいません。')).toBeInTheDocument()
  })

  it('orders a release', async () => {
    const { onRelease } = show()
    await userEvent.click(card('エルヴィン').getByRole('button', { name: 'エルヴィンを解放' }))
    expect(onRelease).toHaveBeenCalledWith('016')
  })

  it('cannot do what is not allowed, and says why', () => {
    show()
    const leader = card('レオニス')
    expect(leader.getByRole('button', { name: 'レオニスを登用' })).toBeDisabled()
    expect(leader.getByRole('note')).toHaveTextContent('登用: 君主は登用できません')
    expect(leader.getByRole('button', { name: 'レオニスを解放' })).toBeEnabled()
  })

  it('shows what was ordered in place of the actions, which can be taken back', async () => {
    const { onCancelOrder } = show({ prisoners: [{ ...elvin, order: { kind: 'persuade', persuader: 'マリナ' } }, { ...ruler, order: { kind: 'release' } }] })
    expect(card('エルヴィン').getByRole('status')).toHaveTextContent('登用（予約: 説得役 マリナ）')
    expect(card('レオニス').getByRole('status')).toHaveTextContent('解放（予約）')
    expect(card('エルヴィン').queryByRole('button', { name: 'エルヴィンを解放' })).toBeNull()
    await userEvent.click(card('エルヴィン').getByRole('button', { name: 'エルヴィンの登用を取り消す' }))
    expect(onCancelOrder).toHaveBeenCalledWith('016')
  })

  it('shows an execution ordered, which can be taken back', async () => {
    const { onCancelOrder } = show({ prisoners: [{ ...ruler, order: { kind: 'execute' } }] })
    expect(card('レオニス').getByRole('status')).toHaveTextContent('処断（予約）')
    expect(card('レオニス').queryByRole('button', { name: 'レオニスを処断' })).toBeNull()
    await userEvent.click(card('レオニス').getByRole('button', { name: 'レオニスの処断を取り消す' }))
    expect(onCancelOrder).toHaveBeenCalledWith('001')
  })

  it('chooses who persuades them from the knights of the city, by 魅力 first, with what they are to the prisoner and no chance told', async () => {
    const { onPersuade, persuaders } = show()
    await userEvent.click(card('エルヴィン').getByRole('button', { name: 'エルヴィンを登用' }))
    expect(persuaders).toHaveBeenCalledWith('016')
    const dialog = within(screen.getByRole('dialog', { name: '説得役' }))
    const rows = dialog.getAllByRole('button').map(button => button.getAttribute('aria-label')).filter(name => ['バレル', 'マリナ', 'ゴード'].includes(name ?? ''))
    expect(rows).toEqual(['ゴード', 'マリナ', 'バレル'])
    expect(dialog.getByRole('button', { name: 'マリナ' })).toHaveTextContent('エルヴィンのライバル')
    expect(dialog.getByRole('button', { name: 'ゴード' })).toBeDisabled()
    expect(screen.getByRole('dialog', { name: '説得役' })).not.toHaveTextContent('%')
    expect(dialog.getByRole('button', { name: '決定' })).toBeDisabled()
    await userEvent.click(dialog.getByRole('button', { name: 'マリナ' }))
    await userEvent.click(dialog.getByRole('button', { name: '決定' }))
    expect(onPersuade).toHaveBeenCalledWith('016', '021')
    expect(screen.queryByRole('dialog', { name: '説得役' })).toBeNull()
  })

  it('orders an execution after a confirmation telling what it brings about', async () => {
    const { onExecute } = show()
    await userEvent.click(card('レオニス').getByRole('button', { name: 'レオニスを処断' }))
    const dialog = screen.getByRole('dialog', { name: '処断' })
    expect(dialog).toHaveTextContent('レオニスを処断しますか')
    expect(dialog).toHaveTextContent('進行フェーズの始めに処断します')
    expect(dialog).toHaveTextContent('レオニス帝国は後継者を立てます')
    expect(dialog).toHaveTextContent('クラリス（娘）が出奔します')
    await userEvent.click(within(dialog).getByRole('button', { name: 'やめる' }))
    expect(onExecute).not.toHaveBeenCalled()
    await userEvent.click(card('レオニス').getByRole('button', { name: 'レオニスを処断' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: '処断' })).getByRole('button', { name: '処断する' }))
    expect(onExecute).toHaveBeenCalledWith('001')
  })
})

describe('SuccessorPicker', () => {
  const candidates = [
    { knight: knight('030', 'ハンス', 50, 40) },
    { knight: knight('031', 'クラリス', 60, 88), relation: '娘' },
  ]

  it('chooses one of the candidates, by 政治 first, and cannot be put off', async () => {
    const onConfirm = vi.fn()
    render(<SuccessorPicker factionName="レオニス帝国" rulerLabel="皇帝" previous="レオニス" candidates={candidates} onConfirm={onConfirm} />)
    const dialog = within(screen.getByRole('dialog', { name: '後継者' }))
    expect(screen.getByRole('dialog', { name: '後継者' })).toHaveTextContent('レオニス亡き後、レオニス帝国の皇帝を継ぐ騎士を選んでください。')
    const rows = within(dialog.getByRole('list', { name: '後継者の候補' })).getAllByRole('button').map(button => button.getAttribute('aria-label'))
    expect(rows).toEqual(['クラリス', 'ハンス'])
    expect(dialog.getByRole('button', { name: 'クラリス' })).toHaveTextContent('レオニスの娘')
    expect(dialog.queryByRole('button', { name: 'やめる' })).toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: '後継者' })).toBeInTheDocument()
    await userEvent.click(dialog.getByRole('button', { name: 'ハンス' }))
    await userEvent.click(dialog.getByRole('button', { name: '継がせる' }))
    expect(onConfirm).toHaveBeenCalledWith('030')
  })
})
