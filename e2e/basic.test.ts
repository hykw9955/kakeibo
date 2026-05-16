import { test, expect } from '@playwright/test';
import { spawn, ChildProcess } from 'child_process';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';

let tauriProcess: ChildProcess;
let viteServer: ViteDevServer;

test.beforeAll(async () => {
  viteServer = await createServer({
    server: { port: 1420 },
  });
  await viteServer.listen();

  // バイナリが存在する場合のみ起動を試みる
  const binaryPath = './src-tauri/target/debug/sample-app';
  try {
    tauriProcess = spawn(binaryPath, [], {
      env: { ...process.env, TAURI_WEBVIEW_URL: 'http://localhost:1420' },
    });
    await new Promise((resolve) => setTimeout(resolve, 3000));
  } catch (e) {
    console.warn('Tauri binary not found, skipping app launch in tests');
  }
});

test.afterAll(async () => {
  tauriProcess?.kill();
  await viteServer?.close();
});

test('App should display dashboard on start', async ({ page }) => {
  await page.goto('http://localhost:1420');
  const title = page.locator('h6:has-text("家計簿アプリ")');
  await expect(title).toBeVisible();
});

test('Navigation to Import page', async ({ page }) => {
  await page.goto('http://localhost:1420');
  await page.click('text=CSVインポート');
  const title = page.locator('h4:has-text("CSVインポート")');
  await expect(title).toBeVisible();
  
  // インポートボタンの存在確認
  const button = page.locator('button:has-text("ファイルを選択")');
  await expect(button).toBeVisible();
});

test('User switching integration', async ({ page }) => {
  await page.goto('http://localhost:1420');
  
  // ユーザー選択のプルダウンが存在するか確認
  const userSelect = page.locator('.MuiSelect-select');
  await expect(userSelect).toBeVisible();
});
