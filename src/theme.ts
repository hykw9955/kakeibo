import { createTheme } from "@mui/material/styles"; // テーマを作成するためのツールを読み込みます

// アプリ全体の「モダンで目に優しい、緑基調のデザイン」のルールを定義します。
export const theme = createTheme({
  palette: {
    // 1. メインとなる色（プライマリーカラー）の設定
    primary: {
      main: "#10b981",       // エメラルドグリーン。清潔感と安心感を与えます。
      light: "#34d399",      // 少し明るい緑
      dark: "#059669",       // 深みのある緑
      contrastText: "#ffffff", // 文字は白抜きにします
    },
    // 2. アクセントとなる色（セカンダリーカラー）の設定
    secondary: {
      main: "#3b82f6",       // 鮮やかなブルー。
      light: "#60a5fa",
      dark: "#2563eb",
      contrastText: "#ffffff",
    },
    // 3. 背景色の設定
    background: {
      default: "#f9fafb",    // 画面全体の背景。真っ白より少しグレーにして眩しさを抑えます。
      paper: "#ffffff",      // カードやダイアログの背景色。
    },
    // 4. 文字色の設定
    text: {
      primary: "#1f2937",    // 基本の文字色（濃いグレー）
      secondary: "#4b5563",  // 補足情報の文字色
    },
    // 5. 成功（緑）やエラー（赤）の共通色
    success: {
      main: "#10b981",
    },
    error: {
      main: "#ef4444",
    },
  },

  typography: {
    // 6. 文字のデザイン（フォント）設定
    fontFamily: [
      "Inter",               // モダンなサンセリフ体
      '"Helvetica Neue"',
      "Arial",
      "sans-serif",
    ].join(","),
    h4: {
      fontWeight: 700,       // 見出しは太く強調
      letterSpacing: "-0.02em", // 文字の間隔を少し詰めて都会的な印象に
    },
    h6: {
      fontWeight: 600,
    },
    button: {
      textTransform: "none", // ボタンの文字を大文字に強制せず、親しみやすくします。
      fontWeight: 600,
    },
  },

  shape: {
    // 7. 全体の「角の丸み」の設定
    borderRadius: 12,       // 角を大きく丸めることで、優しく洗練された印象になります。
  },

  components: {
    // 8. 特定の部品（ボタンやカード）ごとの細かなスタイル調整
    MuiButton: {
      styleOverrides: {
        root: {
          boxShadow: "none", // 最初は影のないフラットなデザインに
          "&:hover": {
            boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)", // マウスを乗せた時にふわっと浮き上がらせます
          },
        },
        contained: {
          padding: "10px 20px", // ボタンの余白を多めにとって押しやすくします
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          // カードなどの背景に、微細な影をつけて立体感を表現します
          boxShadow: "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)",
        },
        elevation1: {
           boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
        }
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          // 上部のバーに「ガラスのような透過・ぼかし効果」を与えます
          backgroundColor: "rgba(255, 255, 255, 0.8)",
          backdropFilter: "blur(8px)", // 背景をぼかす最近のトレンドのデザインです
          color: "#1f2937",
          boxShadow: "none",
          borderBottom: "1px solid #e5e7eb",
        },
      },
    },
  },
});
