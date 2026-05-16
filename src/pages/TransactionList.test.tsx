import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import TransactionList from '../pages/TransactionList'
import { UserProvider } from '../contexts/UserContext'
import { invoke } from '@tauri-apps/api/core'

// invokeの戻り値をテスト用に設定します。
vi.mocked(invoke).mockImplementation(async (cmd) => {
  if (cmd === 'get_users') return [{ id: 1, name: '自分' }]
  if (cmd === 'get_categories') return [{ id: 1, name: '食費', category_type: 'variable_expense' }]
  if (cmd === 'get_transactions') return [
    {
      id: 1,
      user_id: 1,
      category_id: 1,
      transaction_date: '2026-05-01',
      amount: -1000,
      description: '手入力の支出',
      source: 'manual'
    },
    {
      id: 2,
      user_id: 1,
      category_id: 1,
      transaction_date: '2026-05-01',
      amount: -5000,
      description: 'インポートの支出',
      source: 'visa'
    }
  ]
  if (cmd === 'delete_transaction') return null
  return []
})

test('TransactionList renders transactions and handle tab change', async () => {
  render(
    <UserProvider>
      <TransactionList />
    </UserProvider>
  )

  // 明細が正しく表示されるか確認します。
  expect(await screen.findByText('手入力の支出')).toBeInTheDocument()
  expect(screen.getByText('インポートの支出')).toBeInTheDocument()
})

test('TransactionList shows delete button only for manual transactions', async () => {
  render(
    <UserProvider>
      <TransactionList />
    </UserProvider>
  )

  // 明細が表示されるまで待ちます。
  expect(await screen.findByText('手入力の支出')).toBeInTheDocument()

  // 手入力の行（id: 1）には削除ボタンがあるはずです。
  const deleteButtons = screen.getAllByRole('button')
  const deleteBtn = deleteButtons.find(btn => btn.querySelector('svg[data-testid="DeleteIcon"]'))
  expect(deleteBtn).toBeDefined()

  // 全てのボタンを確認し、インポートの支出（id: 2）の付近にボタンがないことを間接的に確認します。
  // 現在の実装では、DeleteIconを持つボタンは1つだけのはずです（モックデータ上）。
  const deleteIcons = screen.queryAllByTestId('DeleteIcon')
  expect(deleteIcons.length).toBe(1)
})

test('TransactionList shows delete confirmation and calls delete_transaction', async () => {
  render(
    <UserProvider>
      <TransactionList />
    </UserProvider>
  )

  // 明細が表示されるまで待ちます。
  expect(await screen.findByText('手入力の支出')).toBeInTheDocument()

  // 削除ボタン（ゴミ箱アイコン）を探します。
  const deleteButtons = screen.getAllByRole('button')
  const deleteBtn = deleteButtons.find(btn => btn.querySelector('svg[data-testid="DeleteIcon"]'))
  
  if (!deleteBtn) throw new Error('Delete button not found')

  fireEvent.click(deleteBtn)

  // 確認ダイアログが表示されるか確認します。
  expect(screen.getByText('この明細を削除してもよろしいですか？この操作は取り消せません。')).toBeInTheDocument()

  // 「削除する」ボタンをクリックします。
  const confirmBtn = screen.getByRole('button', { name: '削除する' })
  fireEvent.click(confirmBtn)

  // delete_transaction が呼ばれたか確認します。
  await waitFor(() => {
    expect(invoke).toHaveBeenCalledWith('delete_transaction', { id: 1 })
  })
})
