import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SaveLoadWindow, { type SaveSlotView } from './SaveLoadWindow'

const slots: SaveSlotView[] = [
  { id: 'slot-01', label: 'スロット 1' },
  { id: 'slot-02', label: 'スロット 2', save: { title: 'カルタ書院', dateLabel: '灰歴312年6月', detail: '都市 5', savedAt: '2026/11/15 14:02' } },
  { id: 'slot-03', label: 'スロット 3', save: { title: 'レオニス帝国', dateLabel: '灰歴313年1月', savedAt: '2026/11/15 15:00' }, problem: '古い版のセーブです' },
]

function setup(props: Partial<Parameters<typeof SaveLoadWindow>[0]> = {}) {
  const handlers = { onSave: vi.fn(), onLoad: vi.fn(), onDelete: vi.fn(), onClose: vi.fn() }
  render(<SaveLoadWindow slots={slots} {...handlers} {...props} />)
  const dialog = screen.getByRole('dialog', { name: 'セーブ＆ロード' })
  const slot = (name: RegExp) => within(dialog).getByRole('button', { name })
  const button = (name: string) => within(dialog).getByRole('button', { name })
  return { ...handlers, dialog, slot, button }
}

describe('SaveLoadWindow', () => {
  it('lists the slots with what they hold, the first one in use picked', () => {
    const { dialog, slot } = setup({ usage: 0.123 })
    expect(within(within(dialog).getByRole('list', { name: 'セーブのスロット' })).getAllByRole('listitem')).toHaveLength(3)
    expect(slot(/スロット 1/)).toHaveTextContent('空き')
    expect(slot(/スロット 2/)).toHaveTextContent('カルタ書院')
    expect(slot(/スロット 2/)).toHaveTextContent('灰歴312年6月')
    expect(slot(/スロット 2/)).toHaveTextContent('都市 5')
    expect(slot(/スロット 2/)).toHaveAttribute('aria-pressed', 'true')
    expect(slot(/スロット 1/)).toHaveAttribute('aria-pressed', 'false')
    expect(dialog).toHaveTextContent('使用量 12%')
  })

  it('saves to an empty slot at once, and over a save only after asking', async () => {
    const { onSave, slot, button } = setup()
    await userEvent.click(slot(/スロット 1/))
    await userEvent.click(button('セーブ'))
    expect(onSave).toHaveBeenCalledWith('slot-01')
    await userEvent.click(slot(/スロット 2/))
    await userEvent.click(button('セーブ'))
    expect(onSave).toHaveBeenCalledTimes(1)
    const confirm = screen.getByRole('dialog', { name: '上書き' })
    expect(confirm).toHaveTextContent('スロット 2 に上書きします')
    await userEvent.click(within(confirm).getByRole('button', { name: 'キャンセル' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    await userEvent.click(button('セーブ'))
    await userEvent.click(within(screen.getByRole('dialog', { name: '上書き' })).getByRole('button', { name: 'はい' }))
    expect(onSave).toHaveBeenLastCalledWith('slot-02')
  })

  it('loads and deletes after asking', async () => {
    const { onLoad, onDelete, button } = setup()
    await userEvent.click(button('ロード'))
    expect(onLoad).not.toHaveBeenCalled()
    const confirm = screen.getByRole('dialog', { name: 'ロード' })
    expect(confirm).toHaveTextContent('いまの進行は失われます')
    await userEvent.click(within(confirm).getByRole('button', { name: 'はい' }))
    expect(onLoad).toHaveBeenCalledWith('slot-02')
    await userEvent.click(button('消す'))
    await userEvent.click(within(screen.getByRole('dialog', { name: '消す' })).getByRole('button', { name: 'はい' }))
    expect(onDelete).toHaveBeenCalledWith('slot-02')
  })

  it('does not load an empty slot or one with a problem, and does not save when told why not', async () => {
    const { slot, button } = setup({ saveDisabledReason: 'プレイヤーのターンではありません' })
    expect(button('セーブ')).toBeDisabled()
    await userEvent.click(slot(/スロット 1/))
    expect(button('ロード')).toBeDisabled()
    expect(button('消す')).toBeDisabled()
    await userEvent.click(slot(/スロット 3/))
    expect(slot(/スロット 3/)).toHaveTextContent('古い版のセーブです')
    expect(button('ロード')).toBeDisabled()
    expect(button('消す')).toBeEnabled()
  })

  it('shows a notice and closes with the ×', async () => {
    const { onClose, dialog } = setup({ notice: '保存の容量が足りません' })
    expect(within(dialog).getByRole('status')).toHaveTextContent('保存の容量が足りません')
    await userEvent.click(within(dialog).getByRole('button', { name: '閉じる' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('writes the game out at once and loads a file only after asking', async () => {
    const onExport = vi.fn()
    const onImport = vi.fn()
    const { button } = setup({ onExport, onImport })
    await userEvent.click(button('ファイルに書き出す'))
    expect(onExport).toHaveBeenCalledTimes(1)
    await userEvent.click(button('ファイルから読み込む'))
    expect(onImport).not.toHaveBeenCalled()
    const question = screen.getByRole('dialog', { name: 'ファイルから読み込む' })
    expect(question).toHaveTextContent('いまの進行は失われます')
    await userEvent.click(within(question).getByRole('button', { name: 'はい' }))
    expect(onImport).toHaveBeenCalledTimes(1)
  })

  it('has no file buttons unless told what they do', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'ファイルに書き出す' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'ファイルから読み込む' })).toBeNull()
  })
})
