import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import Import from '../pages/Import'
import { UserProvider } from '../contexts/UserContext'
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'

// モックの設定
vi.mocked(invoke).mockImplementation(async (cmd) => {
  if (cmd === 'get_users') return [{ id: 1, name: '自分' }]
  if (cmd === 'get_import_history') return []
  if (cmd === 'import_csv') return 5 // 5件インポートしたと仮定
  return []
})

vi.mocked(open).mockResolvedValue('/path/to/test.csv')

test('Import page renders and handles file selection', async () => {
  render(
    <UserProvider>
      <Import />
    </UserProvider>
  )

  // 初期読み込みを待つ
  await screen.findByText('CSVインポート')

  // インポートボタンを取得
  const importButton = screen.getByText('ファイルを選択して取り込む')
  
  // ボタンクリックをシミュレート
  fireEvent.click(importButton)

  // バックエンドのコマンドが呼ばれたか確認
  await waitFor(() => {
    // get_users, get_import_history も呼ばれるため、
    // specific な引数で呼ばれたかどうかを確認する
    expect(invoke).toHaveBeenCalledWith('import_csv', {
      path: '/path/to/test.csv',
      sourceType: 'paypay',
      userId: 1
    })
  })

  // 成功メッセージが表示されるか確認
  expect(await screen.findByText('5件の明細をインポート（上書き）しました。')).toBeInTheDocument()
})
