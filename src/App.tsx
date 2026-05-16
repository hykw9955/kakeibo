import { BrowserRouter, Routes, Route } from "react-router-dom"; // ページ切り替え（ルーティング）のための道具です
import { ThemeProvider } from "@mui/material/styles"; // アプリ全体のデザイン（色や形）を統一するための仕組みです
import CssBaseline from "@mui/material/CssBaseline"; // ブラウザごとの表示のズレをなくし、土台のスタイルを整えるツールです
import { theme } from "./theme"; // 自分で定義した「緑基調のモダンデザイン」のルールを読み込みます

// 各ページの画面コンポーネントを読み込みます。
import Layout from "./components/Layout"; // 共通の枠組み（ヘッダーやサイドバー）
import Dashboard from "./pages/Dashboard"; // ダッシュボード（グラフ表示）
import Import from "./pages/Import"; // CSVインポート画面
import TransactionList from "./pages/TransactionList"; // 明細管理画面
import CalendarView from "./pages/CalendarView"; // カレンダー画面
import Settings from "./pages/Settings"; // 設定画面（ユーザー管理など）

import { UserProvider } from "./contexts/UserContext"; // 「誰がログインしているか」をアプリ全体で共有するための仕組みです

// アプリケーションの全体構造を定義するメインコンポーネントです。
export default function App() {
  return (
    // 1. デザインテーマをアプリ全体に適用します。
    <ThemeProvider theme={theme}>
      {/* 2. 土台となるスタイル（背景色など）をリセットして整えます。 */}
      <CssBaseline />
      
      {/* 3. ユーザー情報をアプリ内のどこからでも使えるようにします。 */}
      <UserProvider>
        {/* 4. ページ切り替え（ルーティング）の機能を有効にします。 */}
        <BrowserRouter>
          {/* 5. 共通の枠組み（Layout）の中に、各ページを表示します。 */}
          <Layout>
            <Routes>
              {/* 各URL（パス）と表示する画面の組み合わせを指定します。 */}
              <Route path="/" element={<Dashboard />} />              {/* ホーム（ダッシュボード） */}
              <Route path="/calendar" element={<CalendarView />} />  {/* カレンダー */}
              <Route path="/transactions" element={<TransactionList />} /> {/* 明細一覧 */}
              <Route path="/import" element={<Import />} />            {/* CSV読み込み */}
              <Route path="/settings" element={<Settings />} />        {/* 設定 */}
            </Routes>
          </Layout>
        </BrowserRouter>
      </UserProvider>
    </ThemeProvider>
  );
}
