import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import FactionBar from './FactionBar'

describe('FactionBar', () => {
  it('shows the treasury with its change, the totals, then the city switcher', () => {
    render(<FactionBar summary={{ gold: 1234, goldForecast: -56, production: 820, troops: 4500 }} cityName="フルーエン" />)
    const bar = screen.getByRole('group', { name: '勢力' })
    const gold = within(bar).getByRole('group', { name: '金' })
    expect(gold).toHaveTextContent('1,234 (−56)')
    expect(gold).toHaveAttribute('aria-description', '次のターン −56')
    expect(within(bar).getByRole('group', { name: '総生産' })).toHaveTextContent('820')
    const troops = within(bar).getByRole('group', { name: '総兵力' })
    expect(troops).toHaveTextContent('4,500')
    const city = within(bar).getByRole('group', { name: '都市の切り替え' })
    expect(troops.compareDocumentPosition(city) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('plays out how 金・総生産・総兵力 changed since the last turn, each time asked', () => {
    vi.useFakeTimers()
    try {
      const summary = {
        gold: 1000, goldForecast: 50, production: 820, troops: 4500,
        changes: {
          gold: { delta: 120, parts: [{ label: '収入', value: '+300' }, { label: '俸禄', value: '-180' }] },
          production: { delta: -20, parts: [{ label: 'フルーエン', value: '-20' }] },
          troops: { delta: 0, parts: [] },
        },
      }
      const onGrowthPlayed = vi.fn()
      const { rerender } = render(<FactionBar summary={summary} cityName="フルーエン" />)
      const bar = screen.getByRole('group', { name: '勢力' })
      const gold = within(bar).getByRole('group', { name: '金' })
      // Not asked: as they are now, the change in the tooltip only
      expect(gold).toHaveTextContent('1,000 (+50)')
      expect(within(bar).queryByLabelText(/前ターンから/)).not.toBeInTheDocument()
      expect(gold).toHaveAttribute('aria-description', '次のターン +50\n前ターンの変化 +120（収入 +300、俸禄 -180）')

      rerender(<FactionBar summary={summary} cityName="フルーエン" playGrowth onGrowthPlayed={onGrowthPlayed} />)
      expect(onGrowthPlayed).toHaveBeenCalledOnce()
      expect(gold).toHaveTextContent('880 (+50)120')
      expect(within(bar).getByRole('group', { name: '総生産' })).toHaveTextContent('84020')
      act(() => vi.advanceTimersByTime(3000))
      // Settled: the ▲▼ are gone
      expect(gold).toHaveTextContent(/^金1,000 \(\+50\)$/)
      expect(within(bar).getByRole('group', { name: '総生産' })).toHaveTextContent(/^総生産820$/)
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows the research: the technology researched with its progress, or none, and opens the technology screen', async () => {
    const onOpenResearch = vi.fn()
    const summary = { gold: 0, production: 0, troops: 0 }
    const { rerender } = render(<FactionBar cityName="フルーエン" onOpenResearch={onOpenResearch}
      summary={{ ...summary, research: { perTurn: [12, 15], tech: { name: '兵法', progress: 40, cost: 200, turns: 12 } } }} />)
    const research = screen.getByRole('button', { name: '研究：兵法 40 / 200（あと12ターン）' })
    expect(research).toHaveTextContent('研究 +12〜15/ターン')
    expect(research).toHaveTextContent('40/200・あと12')
    await userEvent.click(research)
    expect(onOpenResearch).toHaveBeenCalledOnce()
    rerender(<FactionBar cityName="フルーエン" summary={{ ...summary, research: { perTurn: [0, 0] } }} />)
    expect(screen.getByRole('group', { name: '研究' })).toHaveTextContent('研究先なし')
    expect(screen.getByRole('group', { name: '研究' })).toHaveClass('is-idle')
    rerender(<FactionBar cityName="フルーエン" summary={{ ...summary, research: { perTurn: [12, 15], complete: true } }} />)
    expect(screen.getByRole('group', { name: '研究' })).toHaveTextContent('全技術研究済み')
    expect(screen.getByRole('group', { name: '研究' })).toHaveClass('is-idle')
  })

  it('shows the position and disables the steps without handlers', async () => {
    const onNext = vi.fn()
    render(<FactionBar cityName="フルーエン" cityPosition={{ index: 1, count: 3 }} onNextCity={onNext} />)
    expect(screen.queryByRole('group', { name: '金' })).not.toBeInTheDocument()
    expect(screen.getByText('2 / 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '前の都市' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: '次の都市' }))
    expect(onNext).toHaveBeenCalledOnce()
  })

  it('moves with the orb keyboard controls, keeps the offset across city changes, and resets with Home', async () => {
    const onPositionChange = vi.fn()
    const faction = { name: 'カルタ書院', emblem: '/emblem.png' }
    const { rerender } = render(<FactionBar faction={faction} cityName="フルーエン" onPositionChange={onPositionChange} />)
    const orb = screen.getByRole('button', { name: 'カルタ書院のバーを移動' })
    expect(screen.getByRole('img', { name: 'カルタ書院' })).toHaveAttribute('src', '/emblem.png')
    orb.focus()
    await userEvent.keyboard('{ArrowRight}{Shift>}{ArrowDown}{/Shift}')
    expect(onPositionChange).toHaveBeenLastCalledWith({ x: 10, y: 1 })
    rerender(<FactionBar faction={faction} cityName="ヴェステル" onPositionChange={onPositionChange} />)
    expect(screen.getByRole('group', { name: '勢力' })).toHaveStyle({ translate: '10px 1px' })
    await userEvent.keyboard('{Home}')
    expect(onPositionChange).toHaveBeenLastCalledWith({ x: 0, y: 0 })
  })

  it('can lock movement and accept a new position from the caller', () => {
    const { rerender } = render(<FactionBar cityName="フルーエン" movable={false} position={{ x: 20, y: 30 }} />)
    expect(screen.getByRole('button', { name: '勢力のバーを移動' })).toBeDisabled()
    expect(screen.getByRole('group', { name: '勢力' })).toHaveStyle({ translate: '20px 30px' })
    rerender(<FactionBar cityName="フルーエン" movable={false} position={{ x: 0, y: 0 }} />)
    expect(screen.getByRole('group', { name: '勢力' })).toHaveStyle({ translate: '0px 0px' })
  })
})
