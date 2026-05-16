mod db; // データベース関連の処理を行うモジュールを読み込みます。
mod csv_parser; // CSVファイルの解析を行うモジュールを読み込みます。
mod commands; // フロントエンドから呼び出される「コマンド」を定義したモジュールを読み込みます。

use std::sync::Mutex; // データを安全に共有するための「鍵」のような仕組みを読み込みます。
use rusqlite::Connection; // SQLiteデータベースへの接続を扱うツールを読み込みます。
use tauri::Manager; // Tauriアプリ全体の管理（ステートの登録など）を行うツールを読み込みます。

// この関数がアプリ全体の「実行の起点（エントリーポイント）」になります。
// モバイルアプリとしてビルドする場合の設定も含まれています。
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Tauriアプリケーションの「組み立て（ビルド）」を開始します。
    tauri::Builder::default()
        // 1. プラグイン（アプリの機能を拡張する道具）を登録します。
        .plugin(tauri_plugin_opener::init()) // ファイルやURLをOS標準のアプリで開く機能。
        .plugin(tauri_plugin_dialog::init()) // ファイル選択などのダイアログを表示する機能。

        // 2. アプリが起動する前の「準備（セットアップ）」処理を記述します。
        .setup(|app| {
            // アプリ専用のデータを保存する場所（ディレクトリ）をOSから取得します。
            let app_data_dir = app.path().app_data_dir().expect("アプリのデータディレクトリが見つかりません");
            
            // 保存場所がまだ存在しない場合は、新しく作成します。
            if !app_data_dir.exists() {
                std::fs::create_dir_all(&app_data_dir).expect("データディレクトリの作成に失敗しました");
            }

            // データベースファイルの保存先を決定します（例: kakeibo.db）。
            let db_path = app_data_dir.join("kakeibo.db");
            
            // データベースを初期化します。
            // 初回起動時はここでテーブル（データの表）が作成されます。
            db::init_db(&db_path).expect("データベースの初期化に失敗しました");

            // データベースとの「接続（コネクション）」を確立します。
            let conn = Connection::open(db_path).expect("データベースへの接続に失敗しました");
            
            // 確立した接続を、アプリ全体で使い回せる「ステート（共有状態）」として登録します。
            // Mutexを使うことで、複数の場所から同時に書き込もうとしてもデータが壊れないように保護します。
            app.manage(commands::DbState {
                conn: Mutex::new(conn),
            });

            Ok(()) // 準備完了！
        })

        // 3. フロントエンド（TypeScript）から呼び出せる関数（ハンドラ）を一覧で登録します。
        .invoke_handler(tauri::generate_handler![
            commands::import_csv,                    // CSVインポート
            commands::get_transactions,               // 明細一覧取得
            commands::get_categories,                 // カテゴリ一覧取得
            commands::get_import_history,             // インポート履歴取得
            commands::delete_import,                  // インポート履歴の削除
            commands::delete_transaction,             // 個別明細の削除
            commands::get_users,                      // ユーザー一覧取得
            commands::get_monthly_summary,            // 月別収支サマリー
            commands::get_category_breakdown,         // カテゴリ別支出内訳
            commands::update_transaction_category,    // 明細カテゴリの更新（学習付き）
            commands::get_grouped_transactions,       // 店名ごとの集計取得
            commands::update_category_by_description, // 店名ごとのカテゴリ一括更新
            commands::add_transaction,                // 手動明細追加
            commands::get_daily_summary,              // 日別収支サマリー
            commands::get_transactions_by_date,       // 特定日の明細取得
            commands::add_category,                   // カテゴリ追加
            commands::update_category,                // カテゴリ更新
            commands::delete_category,                // カテゴリ削除
            commands::add_user,                       // ユーザー追加
            commands::delete_user                     // ユーザー削除
        ])

        // 4. 全ての設定が完了したので、アプリを起動します。
        .run(tauri::generate_context!())
        // 万が一起動中にエラーが発生した場合は、メッセージを表示して強制終了します。
        .expect("Tauriアプリケーションの実行中にエラーが発生しました");
}
