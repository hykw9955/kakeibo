import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import CalendarView from '../pages/CalendarView'
import { UserProvider } from '../contexts/UserContext'
import { invoke } from '@tauri-apps/api/core'

// invokeの戻り値をテスト用に設定します。
vi.mocked(invoke).mockImplementation(async (cmd) => {
  if (cmd === 'get_users') return [{ id: 1, name: '自分' }]
  if (cmd === 'get_daily_summary') return [
    { date: '2026-05-15', income: 5000, expense: 2000 }
  ]
  return []
})

test('CalendarView renders dates and daily summaries', async () => {
  render(
    <UserProvider>
      <CalendarView />
    </UserProvider>
  )

  // カレンダーのタイトルが表示されるか確認します。
  expect(screen.getByText('カレンダー')).toBeInTheDocument()

  // 指定した日付の収支が表示されるか確認します。
  expect(await screen.findByText('+5,000')).toBeInTheDocument()
  expect(screen.getByText('-2,000')).toBeInTheDocument()
})
