import '@testing-library/jest-dom'
import { vi } from 'vitest'

// TauriのAPIをモック化します。
// フロントエンドの単体テストでは実際のRustバックエンドは動かさないためです。
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-dialog', () => ({
  open: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-opener', () => ({
  open: vi.fn(),
}))
