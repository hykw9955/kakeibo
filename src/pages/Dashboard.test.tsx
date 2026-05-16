import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import Dashboard from '../pages/Dashboard'
import { UserProvider } from '../contexts/UserContext'
import { invoke } from '@tauri-apps/api/core'

// invokeの戻り値をテスト用に設定します。
vi.mocked(invoke).mockImplementation(async (cmd) => {
  if (cmd === 'get_users') return [{ id: 1, name: '自分' }]
  if (cmd === 'get_monthly_summary') return { income: 200000, fixed_expense: 50000, variable_expense: 30000 }
  if (cmd === 'get_category_breakdown') return [{ category_name: '食費', amount: 15000 }]
  return []
})

test('Dashboard renders summary cards with correct amounts', async () => {
  render(
    <UserProvider>
      <Dashboard />
    </UserProvider>
  )

  // 数値が正しく表示されるか確認します。
  // 非同期読み込みを待つため、findByを使用します。
  expect(await screen.findByText('¥200,000')).toBeInTheDocument() // 収入
  expect(await screen.findByText('¥80,000')).toBeInTheDocument()  // 支出合計 (50000+30000)
  expect(await screen.findByText('¥120,000')).toBeInTheDocument() // 収支
})
