import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

// 1. HTMLにある「root」という名前の要素を探して、そこにReactアプリを表示する準備をします。
const rootElement = document.getElementById("root") as HTMLElement;

// 2. Reactアプリを起動（レンダリング）します。
ReactDOM.createRoot(rootElement).render(
  // React.StrictModeは、開発中にプログラムの間違いを見つけやすくするための仕組みです。
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
