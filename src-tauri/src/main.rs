// Prevents additional console window on Windows in release, DO NOT REMOVE!!
// Windowsで製品版（リリース版）を起動した際、後ろに黒い画面（コンソール）が出ないようにするための魔法の言葉です。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Linux環境（Ubuntuなど）で日本語入力中に、入力中の文字が画面に表示されない不具合を防ぐための設定です。
    // Wayland環境を使いつつ、日本語入力（IME）との相性問題を解決するために環境変数を調整します。
    #[cfg(target_os = "linux")]
    {
        // 古い入力方式（GTK_IM_MODULE）の設定が残っていると不具合の原因になるため、OS標準の挙動（Waylandネイティブ）を促します。
        std::env::remove_var("GTK_IM_MODULE");
    }

    // Tauriアプリケーションのメイン処理（lib.rsにあるrun関数）を呼び出して、アプリを起動します。
    sample_app_lib::run()
}
