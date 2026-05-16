# KAKEIBO - モダンな緑の家計簿アプリ

**KAKEIBO** は、Tauri と React を活用した、デスクトップ向けのアプリケーションです。

![Design Concept](https://img.shields.io/badge/Design-Modern_Green-10b981?style=for-the-badge)
![Tech Stack](https://img.shields.io/badge/Stack-Tauri_%2B_React-3b82f6?style=for-the-badge)

## 🌟 主な機能

### 1. 多彩なインポートと履歴管理
- **対応ソース**: PayPay, VISA (三井住友カード), ゆうちょ銀行の CSV 形式に対応。
- **自動変換**: Shift-JIS / UTF-8 を自動判別して取り込みます。
- **安心の履歴削除**: ファイル単位でインポートの取り消しが可能です。

### 2. インテリジェントな自動カテゴライズ
- **キーワード学習**: 一度カテゴリを設定すると、店名を学習して次回から自動的に分類します。
- **一括更新**: 支払先ごとにデータをまとめ、過去の明細もまとめてカテゴライズできます。

### 3. グラフィカルな可視化
- **Dashboard**: 月間の収支をグラデーションカードと美しいグラフで可視化。
- **Calendar**: 日付ごとの収支をカレンダー形式で一覧。クリックで詳細な明細も確認できます。

### 4. 柔軟なマルチユーザー対応
- 複数のユーザー（例：自分や家族など）を登録し、それぞれのデータを独立して管理できます。

## 🛠 技術スタック

- **Frontend**: React 19, Material UI (MUI v9)
- **Backend**: Rust, Tauri v2
- **Database**: SQLite (rusqlite)
- **Testing**: Vitest (Frontend), cargo test (Backend)

## 🚀 開発環境のセットアップ

### 必要条件
- [Node.js](https://nodejs.org/) (最新の LTS 推奨)
- [Rust](https://www.rust-lang.org/)
- 依存関係のインストール:
  ```bash
  npm install
  ```

### 開発用コマンド
- **開発サーバー起動**:
  ```bash
  npm run tauri dev
  ```
- **フロントエンド・テスト実行**:
  ```bash
  npm run test
  ```
- **バックエンド・テスト実行**:
  ```bash
  cd src-tauri
  cargo test
  ```
- **ビルド**:
  ```bash
  npm run tauri build
  ```