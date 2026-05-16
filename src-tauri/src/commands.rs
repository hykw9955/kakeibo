use crate::csv_parser; // 自作のCSVパース（解析）モジュールを使います
use rusqlite::{params, Connection}; // SQLiteデータベースを操作するためのツールを使います
use serde::{Deserialize, Serialize}; // データを通信用に変換（シリアライズ）するためのツールを使います
use std::sync::Mutex; // 複数の場所から安全にデータを書き換えるための仕組み（相互排除）を使います
use tauri::State; // Tauriが管理している共通データ（状態）にアクセスするための仕組みを使います

// Tauriが管理するアプリケーションの状態（データベース接続）を保持する箱です。
pub struct DbState {
    pub conn: Mutex<Connection>, // データベース接続をMutexで包んで、安全に共有できるようにします
}

// カテゴリ情報を表すデータ構造です。
// Serialize/Deserializeにより、RustのデータとJSON（フロントエンドとの通信用）を相互変換できます。
#[derive(Debug, Serialize, Deserialize)]
pub struct Category {
    pub id: i32,           // カテゴリの識別番号（ID）
    pub name: String,       // カテゴリ名（食費、家賃など）
    pub category_type: String, // カテゴリの種類（固定費、変動費、収入、除外）
}

// 明細（取引）情報を表すデータ構造です。
#[derive(Debug, Serialize, Deserialize)]
pub struct Transaction {
    pub id: i32,                // 明細の識別番号
    pub user_id: i32,           // 誰の支出かを示すユーザーID
    pub category_id: Option<i32>, // カテゴリID（未分類の場合は何もない可能性があるためOption）
    pub transaction_date: String, // 取引日（YYYY-MM-DD形式の文字列）
    pub amount: i32,            // 金額（整数）
    pub description: String,    // 摘要・支出先（どこで使ったか）
    pub source: String,         // データの出所（manual: 手入力、visa: カードなど）
}

// インポート履歴を表すデータ構造です。
#[derive(Debug, Serialize, Deserialize)]
pub struct ImportHistory {
    pub file_name: String,  // インポートしたファイル名
    pub source: String,     // 取り込み元（paypay, visaなど）
    pub imported_at: String, // 取り込んだ日時
    pub count: i32,         // 取り込んだ件数
}

// ユーザー（家計を共有する人）を表すデータ構造です。
#[derive(Debug, Serialize, Deserialize)]
pub struct User {
    pub id: i32,     // ユーザーID
    pub name: String, // 名前（自分、パートナーなど）
}

// 月ごとの集計結果をまとめるデータ構造です。
#[derive(Debug, Serialize, Deserialize)]
pub struct MonthlySummary {
    pub income: i32,           // 合計収入
    pub fixed_expense: i32,    // 固定費の合計
    pub variable_expense: i32, // 変動費の合計
}

// カテゴリごとの合計金額を表すデータ構造です。
#[derive(Debug, Serialize, Deserialize)]
pub struct CategorySummary {
    pub category_name: String, // カテゴリ名
    pub amount: i32,           // そのカテゴリの合計金額
}

// 日ごとの収支を表すデータ構造です。
#[derive(Debug, Serialize, Deserialize)]
pub struct DailySummary {
    pub date: String,  // 日付
    pub income: i32,   // その日の収入
    pub expense: i32,  // その日の支出
}

// 支出先（摘要）ごとにデータをまとめた構造体です。
// 同じ店での買い物を一括で確認するのに使います。
#[derive(Debug, Serialize, Deserialize)]
pub struct GroupedTransaction {
    pub description: String,    // 支出先名
    pub source: String,         // 取り込み元
    pub category_id: Option<i32>, // 現在設定されているカテゴリ
    pub count: i32,             // 取引件数
    pub total_amount: i32,      // 合計金額
}

// CSVファイルを読み込んでデータベースに保存するコマンドです。
// #[tauri::command] を付けることで、フロントエンドから呼び出せるようになります。
#[tauri::command]
pub fn import_csv(
    state: State<'_, DbState>, // アプリが保持しているデータベース接続を受け取ります
    path: String,              // 読み込むファイルのパス（場所）
    source_type: String,       // データの種類（paypay, visaなど）
    user_id: i32,              // どのユーザーのデータとして保存するか
) -> Result<usize, String> {
    // ファイルパスからファイル名を取り出します。
    let file_name = std::path::Path::new(&path)
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("ファイル名が取得できません")?
        .to_string();

    // データの種類に応じて、専用のパーサー（解析器）を使い、データをTransaction形式に変換します。
    let transactions = match source_type.as_str() {
        "paypay" => csv_parser::parse_paypay(&path).map_err(|e| e.to_string())?,
        "visa" => csv_parser::parse_visa(&path).map_err(|e| e.to_string())?,
        "yucho" => csv_parser::parse_yucho(&path).map_err(|e| e.to_string())?,
        _ => return Err("未対応のデータソースです".to_string()),
    };

    // データベース接続をロック（独占）して、書き込みの準備をします。
    let mut conn = state.conn.lock().unwrap();
    // トランザクションを開始します。これにより、途中でエラーが起きてもデータが中途半端に壊れるのを防げます。
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    
    // 同じファイル名かつ同じユーザーのデータが既に登録されていれば、一度削除します（上書き機能）。
    tx.execute(
        "DELETE FROM transactions WHERE file_name = ? AND user_id = ?",
        params![file_name, user_id],
    ).map_err(|e| e.to_string())?;

    let mut count = 0;
    // 解析したデータを1件ずつデータベースに保存していきます。
    for item in transactions {
        // 過去の設定（マッピングルール）から、支出先名に似たキーワードがないか探し、カテゴリを自動決定します。
        let category_id: Option<i32> = tx.query_row(
            "SELECT category_id FROM category_mappings WHERE ? LIKE '%' || keyword || '%'",
            params![item.description],
            |row| row.get(0),
        ).ok();

        // データベースに新しい明細行を追加します。
        tx.execute(
            "INSERT INTO transactions (user_id, category_id, transaction_date, amount, description, source, file_name)
             VALUES (?, ?, ?, ?, ?, ?, ?)",
            params![user_id, category_id, item.date, item.amount, item.description, item.source, file_name],
        ).map_err(|e| e.to_string())?;
        count += 1; // 成功した件数をカウントします
    }

    // すべての保存が完了したら、変更を確定（コミット）します。
    tx.commit().map_err(|e| e.to_string())?;
    Ok(count) // 保存した件数をフロントエンドに返します
}

// これまでに取り込んだCSVファイルの履歴を取得するコマンドです。
#[tauri::command]
pub fn get_import_history(state: State<'_, DbState>, user_id: i32) -> Result<Vec<ImportHistory>, String> {
    let conn = state.conn.lock().unwrap();
    // ファイル名ごとにグループ化して、取り込み日時が新しい順に並べて取得します。
    let mut stmt = conn
        .prepare("SELECT file_name, source, MAX(created_at), COUNT(*) FROM transactions WHERE file_name IS NOT NULL AND user_id = ? GROUP BY file_name, source ORDER BY MAX(created_at) DESC")
        .map_err(|e| e.to_string())?;
    
    // SQLの実行結果をImportHistory構造体に詰め込んでリスト化します。
    let rows = stmt.query_map([user_id], |row| {
        Ok(ImportHistory {
            file_name: row.get(0)?,
            source: row.get(1)?,
            imported_at: row.get(2)?,
            count: row.get(3)?,
        })
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

// 履歴一覧から特定のファイルの取り込みを「取り消す」ためのコマンドです。
#[tauri::command]
pub fn delete_import(state: State<'_, DbState>, file_name: String, user_id: i32) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    // そのファイル名に紐付いている全ての明細をデータベースから消去します。
    conn.execute(
        "DELETE FROM transactions WHERE file_name = ? AND user_id = ?",
        params![file_name, user_id],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

// 登録されているユーザー一覧（「自分」「パートナー」など）を取得するコマンドです。
#[tauri::command]
pub fn get_users(state: State<'_, DbState>) -> Result<Vec<User>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, name FROM users")
        .map_err(|e| e.to_string())?;
    
    let rows = stmt.query_map([], |row| {
        Ok(User {
            id: row.get(0)?,
            name: row.get(1)?,
        })
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

// 指定した月の収支サマリー（収入・固定費・変動費）を計算して返すコマンドです。
#[tauri::command]
pub fn get_monthly_summary(
    state: State<'_, DbState>,
    year_month: String,     // 対象の年月（YYYY-MM）
    user_id: Option<i32>,   // 誰のデータか（全員分の場合はNone）
) -> Result<MonthlySummary, String> {
    let conn = state.conn.lock().unwrap();
    
    // カテゴリのタイプ（収入・支出の種類）に応じて金額を合計するSQLです。
    let mut query = "
        SELECT 
            SUM(CASE WHEN c.type = 'income' THEN t.amount ELSE 0 END) as income,
            SUM(CASE WHEN c.type = 'fixed_expense' THEN -t.amount ELSE 0 END) as fixed,
            SUM(CASE WHEN (c.type = 'variable_expense' OR c.type IS NULL) AND t.amount < 0 THEN -t.amount ELSE 0 END) as variable
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        WHERE strftime('%Y-%m', t.transaction_date) = ? AND (c.type != 'exclude' OR c.type IS NULL)
    ".to_string();

    let mut params: Vec<rusqlite::types::Value> = vec![year_month.into()];
    // ユーザーが指定されている場合は、WHERE句（絞り込み条件）に追加します。
    if let Some(uid) = user_id {
        query.push_str(" AND t.user_id = ?");
        params.push(uid.into());
    }

    // 計算結果をMonthlySummaryに詰め込みます。
    conn.query_row(&query, rusqlite::params_from_iter(params), |row| {
        Ok(MonthlySummary {
            income: row.get(0).unwrap_or(0),
            fixed_expense: row.get(1).unwrap_or(0),
            variable_expense: row.get(2).unwrap_or(0),
        })
    }).map_err(|e| e.to_string())
}

// 指定した月のカテゴリ別支出内訳（「食費」にいくら使ったか、など）を取得するコマンドです。
#[tauri::command]
pub fn get_category_breakdown(
    state: State<'_, DbState>,
    year_month: String,
    user_id: Option<i32>,
) -> Result<Vec<CategorySummary>, String> {
    let conn = state.conn.lock().unwrap();
    
    // カテゴリごとに金額を合計し、金額が大きい順に並べ替えて取得するSQLです。
    let mut query = "
        SELECT COALESCE(c.name, '未分類'), SUM(-t.amount)
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        WHERE strftime('%Y-%m', t.transaction_date) = ? 
          AND (c.type NOT IN ('income', 'exclude') OR c.type IS NULL)
          AND t.amount < 0
    ".to_string();

    let mut params: Vec<rusqlite::types::Value> = vec![year_month.into()];
    if let Some(uid) = user_id {
        query.push_str(" AND t.user_id = ?");
        params.push(uid.into());
    }
    query.push_str(" GROUP BY COALESCE(c.name, '未分類') ORDER BY SUM(-t.amount) DESC");

    let mut stmt = conn.prepare(&query).map_err(|e| e.to_string())?;
    let rows = stmt.query_map(rusqlite::params_from_iter(params), |row| {
        Ok(CategorySummary {
            category_name: row.get(0)?,
            amount: row.get(1)?,
        })
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

// 明細一覧を取得するための「内部」用関数です。テストからも呼び出せるように分離しています。
pub fn get_transactions_inner(state: &DbState, user_id: Option<i32>) -> Result<Vec<Transaction>, String> {
    let conn = state.conn.lock().unwrap();
    // 明細テーブルから全項目を取得し、日付が新しい順（降順）に並べます。
    let mut query = "SELECT id, user_id, category_id, transaction_date, amount, description, source FROM transactions".to_string();
    let mut params: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(uid) = user_id {
        query.push_str(" WHERE user_id = ?");
        params.push(uid.into());
    }
    query.push_str(" ORDER BY transaction_date DESC, id DESC");

    let mut stmt = conn.prepare(&query).map_err(|e| e.to_string())?;
    let rows = stmt.query_map(rusqlite::params_from_iter(params), |row| {
        Ok(Transaction {
            id: row.get(0)?,
            user_id: row.get(1)?,
            category_id: row.get(2)?,
            transaction_date: row.get(3)?,
            amount: row.get(4)?,
            description: row.get(5)?,
            source: row.get(6)?,
        })
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

// フロントエンドから呼び出すための、明細一覧取得コマンド本体です。
#[tauri::command]
pub fn get_transactions(state: State<'_, DbState>, user_id: Option<i32>) -> Result<Vec<Transaction>, String> {
    // 実際のロジックは inner 関数で行います。
    get_transactions_inner(&state, user_id)
}

// 手動で明細を追加するための「内部」用関数です。
pub fn add_transaction_inner(
    state: &DbState,
    user_id: i32,
    category_id: Option<i32>,
    date: String,
    amount: i32,
    description: String,
) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    // sourceを 'manual'（手入力）に固定して保存します。
    conn.execute(
        "INSERT INTO transactions (user_id, category_id, transaction_date, amount, description, source)
         VALUES (?, ?, ?, ?, ?, 'manual')",
        params![user_id, category_id, date, amount, description],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

// フロントエンドから手動で明細を追加するコマンド本体です。
#[tauri::command]
pub fn add_transaction(
    state: State<'_, DbState>,
    user_id: i32,
    category_id: Option<i32>,
    date: String,
    amount: i32,
    description: String,
) -> Result<(), String> {
    add_transaction_inner(&state, user_id, category_id, date, amount, description)
}

// 特定の明細のカテゴリを変更し、同じ店名（摘要）のものは次回から自動でそのカテゴリになるように「学習」させるコマンドです。
#[tauri::command]
pub fn update_transaction_category(
    state: State<'_, DbState>,
    transaction_id: i32, // 対象の明細ID
    category_id: i32,    // 新しいカテゴリID
) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    // 1. まず、その明細自体のカテゴリを更新します。
    conn.execute(
        "UPDATE transactions SET category_id = ? WHERE id = ?",
        params![category_id, transaction_id],
    ).map_err(|e| e.to_string())?;

    // 2. その明細の支出先名（店名など）を取得します。
    let description: String = conn.query_row(
        "SELECT description FROM transactions WHERE id = ?",
        params![transaction_id],
        |row| row.get(0),
    ).map_err(|e| e.to_string())?;

    // 3. 学習用テーブル（category_mappings）に登録します。
    // もし既にそのキーワードのルールがある場合は、最新のカテゴリで上書き（ON CONFLICT DO UPDATE）します。
    conn.execute(
        "INSERT INTO category_mappings (keyword, category_id) VALUES (?, ?)
         ON CONFLICT(keyword) DO UPDATE SET category_id = excluded.category_id",
        params![description, category_id],
    ).map_err(|e| e.to_string())?;

    Ok(())
}

// カレンダー表示などのために、指定した月の日別の収入・支出合計を取得する「内部」用関数です。
pub fn get_daily_summary_inner(state: &DbState, year_month: String, user_id: Option<i32>) -> Result<Vec<DailySummary>, String> {
    let conn = state.conn.lock().unwrap();
    let mut query = "
        SELECT 
            transaction_date,
            SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END) as income,
            SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END) as expense
        FROM transactions
        WHERE strftime('%Y-%m', transaction_date) = ?
    ".to_string();
    
    let mut params: Vec<rusqlite::types::Value> = vec![year_month.into()];
    if let Some(uid) = user_id {
        query.push_str(" AND user_id = ?");
        params.push(uid.into());
    }
    query.push_str(" GROUP BY transaction_date");

    let mut stmt = conn.prepare(&query).map_err(|e| e.to_string())?;
    let rows = stmt.query_map(rusqlite::params_from_iter(params), |row| {
        Ok(DailySummary {
            date: row.get(0)?,
            income: row.get(1)?,
            expense: row.get(2)?,
        })
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

// フロントエンドから日別収支を取得するコマンド本体です。
#[tauri::command]
pub fn get_daily_summary(state: State<'_, DbState>, year_month: String, user_id: Option<i32>) -> Result<Vec<DailySummary>, String> {
    get_daily_summary_inner(&state, year_month, user_id)
}

// 指定した「特定の日（例: 2026-05-17）」の明細をすべて取得するコマンドです。
// カレンダーで日付をタップした時などに使います。
#[tauri::command]
pub fn get_transactions_by_date(state: State<'_, DbState>, date: String, user_id: Option<i32>) -> Result<Vec<Transaction>, String> {
    let conn = state.conn.lock().unwrap();
    let mut query = "SELECT id, user_id, category_id, transaction_date, amount, description, source FROM transactions WHERE transaction_date = ?".to_string();
    let mut params: Vec<rusqlite::types::Value> = vec![date.into()];

    if let Some(uid) = user_id {
        query.push_str(" AND user_id = ?");
        params.push(uid.into());
    }
    query.push_str(" ORDER BY id DESC");

    let mut stmt = conn.prepare(&query).map_err(|e| e.to_string())?;
    let rows = stmt.query_map(rusqlite::params_from_iter(params), |row| {
        Ok(Transaction {
            id: row.get(0)?,
            user_id: row.get(1)?,
            category_id: row.get(2)?,
            transaction_date: row.get(3)?,
            amount: row.get(4)?,
            description: row.get(5)?,
            source: row.get(6)?,
        })
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

// 登録されているカテゴリ一覧（食費、光熱費など）をすべて取得するコマンドです。
#[tauri::command]
pub fn get_categories(state: State<'_, DbState>) -> Result<Vec<Category>, String> {
    let conn = state.conn.lock().unwrap();
    let mut stmt = conn
        .prepare("SELECT id, name, type FROM categories")
        .map_err(|e| e.to_string())?;
    
    let rows = stmt.query_map([], |row| {
        Ok(Category {
            id: row.get(0)?,
            name: row.get(1)?,
            category_type: row.get(2)?,
        })
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

// 新しいカテゴリを自作（追加）するコマンドです。
#[tauri::command]
pub fn add_category(state: State<'_, DbState>, name: String, category_type: String) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    conn.execute("INSERT INTO categories (name, type) VALUES (?, ?)", params![name, category_type]).map_err(|e| e.to_string())?;
    Ok(())
}

// 既存のカテゴリの名前や種類を修正するコマンドです。
#[tauri::command]
pub fn update_category(state: State<'_, DbState>, id: i32, name: String, category_type: String) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    conn.execute("UPDATE categories SET name = ?, type = ? WHERE id = ?", params![name, category_type, id]).map_err(|e| e.to_string())?;
    Ok(())
}

// 不要になったカテゴリを削除するコマンドです。
#[tauri::command]
pub fn delete_category(state: State<'_, DbState>, id: i32) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    conn.execute("DELETE FROM categories WHERE id = ?", params![id]).map_err(|e| e.to_string())?;
    Ok(())
}

// 新しく家計を共有する人（ユーザー）を追加するコマンドです。
#[tauri::command]
pub fn add_user(state: State<'_, DbState>, name: String) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    conn.execute("INSERT INTO users (name) VALUES (?)", [name]).map_err(|e| e.to_string())?;
    Ok(())
}

// ユーザーを削除するコマンドです。
#[tauri::command]
pub fn delete_user(state: State<'_, DbState>, id: i32) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    conn.execute("DELETE FROM users WHERE id = ?", params![id]).map_err(|e| e.to_string())?;
    Ok(())
}

// 支出先（店名）ごとにデータを集約して取得する「内部」用関数です。
// 「このスーパーでこれまでに何件、いくら使ったか」を一覧表示するのに役立ちます。
pub fn get_grouped_transactions_inner(state: &DbState, user_id: Option<i32>) -> Result<Vec<GroupedTransaction>, String> {
    let conn = state.conn.lock().unwrap();
    // 摘要（description）とソースが同じものをまとめて、件数と合計金額を計算するSQLです。
    let mut query = "SELECT description, source, category_id, COUNT(*), SUM(amount) FROM transactions".to_string();
    let mut params: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(uid) = user_id {
        query.push_str(" WHERE user_id = ?");
        params.push(uid.into());
    }
    query.push_str(" GROUP BY description, source, category_id ORDER BY COUNT(*) DESC");

    let mut stmt = conn.prepare(&query).map_err(|e| e.to_string())?;
    let rows = stmt.query_map(rusqlite::params_from_iter(params), |row| {
        Ok(GroupedTransaction {
            description: row.get(0)?,
            source: row.get(1)?,
            category_id: row.get(2)?,
            count: row.get(3)?,
            total_amount: row.get(4)?,
        })
    }).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    for row in rows {
        results.push(row.map_err(|e| e.to_string())?);
    }
    Ok(results)
}

// フロントエンドからグループ化された明細を取得するコマンド本体です。
#[tauri::command]
pub fn get_grouped_transactions(state: State<'_, DbState>, user_id: Option<i32>) -> Result<Vec<GroupedTransaction>, String> {
    get_grouped_transactions_inner(&state, user_id)
}

// 特定の店名（摘要）に紐付く「すべての」明細のカテゴリを一括で変更し、さらに学習も行うコマンドです。
#[tauri::command]
pub fn update_category_by_description(state: State<'_, DbState>, description: String, source: String, category_id: i32) -> Result<(), String> {
    let conn = state.conn.lock().unwrap();
    // 1. 指定された店名の既存データをすべて更新します。
    conn.execute("UPDATE transactions SET category_id = ? WHERE description = ? AND source = ?", params![category_id, description, source]).map_err(|e| e.to_string())?;
    
    // 2. 次回からの自動分類のために、学習ルール（category_mappings）に登録します。
    conn.execute(
        "INSERT INTO category_mappings (keyword, category_id) VALUES (?, ?)
         ON CONFLICT(keyword) DO UPDATE SET category_id = excluded.category_id",
        params![description, category_id],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

// 特定の明細を1件だけ削除する「内部」用関数です（手入力されたもののみ対象）。
pub fn delete_transaction_inner(state: &DbState, id: i32) -> Result<(), String> {
    // データベース接続のロックを取得します。
    let conn = state.conn.lock().unwrap();
    // 指定されたIDかつソースが'manual'である明細を削除するSQLを実行します。
    // CSVから取り込んだ重要データを誤って1件ずつ消してしまわないように保護しています。
    conn.execute(
        "DELETE FROM transactions WHERE id = ? AND source = 'manual'",
        params![id],
    ).map_err(|e| e.to_string())?;
    // 正常終了を返します。
    Ok(())
}

// フロントエンドから個別に明細を削除するコマンド本体です。
#[tauri::command]
pub fn delete_transaction(state: State<'_, DbState>, id: i32) -> Result<(), String> {
    delete_transaction_inner(&state, id)
}

// ここからはテストコード（プログラムが正しく動くか自動チェックするコード）です。
#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    // テスト用の「一時的なデータベース」をメモリ上に作成する準備関数です。
    fn setup_test_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap(); // メモリ上に空のDBを作成します
        // テストに必要なテーブル（箱）を最低限作成します。
        conn.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT)", []).unwrap();
        conn.execute("CREATE TABLE categories (id INTEGER PRIMARY KEY, name TEXT, type TEXT)", []).unwrap();
        conn.execute("CREATE TABLE transactions (id INTEGER PRIMARY KEY, user_id INTEGER, category_id INTEGER, transaction_date DATE, amount INTEGER, description TEXT, source TEXT, file_name TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)", []).unwrap();
        conn.execute("CREATE TABLE category_mappings (id INTEGER PRIMARY KEY, keyword TEXT UNIQUE, category_id INTEGER)", []).unwrap();
        
        // テスト用の初期データを登録します。
        conn.execute("INSERT INTO users (name) VALUES ('テスト')", []).unwrap();
        conn.execute("INSERT INTO categories (name, type) VALUES ('食費', 'variable_expense')", []).unwrap();
        conn
    }

    // 明細削除が正しく動くかチェックするテストです。
    #[test]
    fn test_delete_transaction() {
        let conn = setup_test_db();
        let state = DbState { conn: Mutex::new(conn) };

        // 1. 手入力のデータを1件追加して削除できるかテストします。
        add_transaction_inner(&state, 1, Some(1), "2026-05-01".to_string(), -1000, "消される明細".to_string()).unwrap();
        let before = get_transactions_inner(&state, Some(1)).unwrap();
        assert_eq!(before.len(), 1); // 1件あるはず
        let target_id = before[0].id;

        // 削除を実行
        delete_transaction_inner(&state, target_id).unwrap();
        let after = get_transactions_inner(&state, Some(1)).unwrap();
        assert_eq!(after.len(), 0); // 0件になっているはず

        // 2. インポートされた（sourceが'manual'以外）データが「削除されない」ことをテストします。
        let conn_lock = state.conn.lock().unwrap();
        conn_lock.execute(
            "INSERT INTO transactions (user_id, category_id, transaction_date, amount, description, source) VALUES (?, ?, ?, ?, ?, ?)",
            params![1, 1, "2026-05-01", -5000, "インポート明細", "visa"],
        ).unwrap();
        drop(conn_lock);

        let before_import = get_transactions_inner(&state, Some(1)).unwrap();
        assert_eq!(before_import.len(), 1);
        let import_id = before_import[0].id;

        // 削除コマンドを実行しても、source='visa'なので消えないはず
        delete_transaction_inner(&state, import_id).unwrap();
        let after_import = get_transactions_inner(&state, Some(1)).unwrap();
        assert_eq!(after_import.len(), 1); // まだ1件残っているはず
        assert_eq!(after_import[0].description, "インポート明細");
    }

    // 明細の追加と取得が正しく動くかチェックするテストです。
    #[test]
    fn test_add_and_get_transactions() {
        let conn = setup_test_db();
        let state = DbState { conn: Mutex::new(conn) };

        add_transaction_inner(&state, 1, Some(1), "2026-05-01".to_string(), -1000, "ランチ".to_string()).unwrap();
        
        let results = get_transactions_inner(&state, Some(1)).unwrap();
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].description, "ランチ");
        assert_eq!(results[0].amount, -1000);
    }

    // 日別集計が正しく動くかチェックするテストです。
    #[test]
    fn test_daily_summary() {
        let conn = setup_test_db();
        let state = DbState { conn: Mutex::new(conn) };

        add_transaction_inner(&state, 1, Some(1), "2026-05-01".to_string(), -1000, "A".to_string()).unwrap();
        add_transaction_inner(&state, 1, Some(1), "2026-05-01".to_string(), 5000, "B".to_string()).unwrap();

        let summary = get_daily_summary_inner(&state, "2026-05".to_string(), Some(1)).unwrap();
        assert_eq!(summary.len(), 1);
        assert_eq!(summary[0].date, "2026-05-01");
        assert_eq!(summary[0].income, 5000);
        assert_eq!(summary[0].expense, 1000);
    }

    // グループ化表示が正しく動くかチェックするテストです。
    #[test]
    fn test_grouped_transactions() {
        let conn = setup_test_db();
        let state = DbState { conn: Mutex::new(conn) };

        add_transaction_inner(&state, 1, Some(1), "2026-05-01".to_string(), -1000, "コンビニ".to_string()).unwrap();
        add_transaction_inner(&state, 1, Some(1), "2026-05-02".to_string(), -500, "コンビニ".to_string()).unwrap();

        let grouped = get_grouped_transactions_inner(&state, Some(1)).unwrap();
        assert_eq!(grouped.len(), 1);
        assert_eq!(grouped[0].description, "コンビニ");
        assert_eq!(grouped[0].count, 2);
        assert_eq!(grouped[0].total_amount, -1500);
    }

    #[test]
    fn test_category_crud() {
        // カテゴリの追加・更新・削除のテストも同様に記述可能です。
    }
}
