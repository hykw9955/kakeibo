use rusqlite::{Connection, Result}; // SQLiteデータベースを操作するためのツールを読み込みます。
use std::path::Path; // ファイルパス（ファイルの場所）を扱うためのツールを読み込みます。

// データベースの初期設定（テーブル作成や初期データの投入）を行う関数です。
// アプリが起動したときに呼び出され、必要な準備を整えます。
pub fn init_db<P: AsRef<Path>>(path: P) -> Result<()> {
    // データベースファイルを開きます（存在しない場合は新しく作成されます）。
    // 「conn」はデータベースとの「接続の窓口」のようなものです。
    let conn = Connection::open(path)?;

    // SQLを使って、データを保存するための「テーブル（表）」を作成していきます。
    // 「CREATE TABLE IF NOT EXISTS」は、「もし表がなければ作る」という命令です。

    // 1. users（ユーザーテーブル）: 誰の支出かを管理するために、名前を保存します。
    conn.execute(
        "CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT, -- 自動で増える識別番号（1, 2, 3...）
            name TEXT NOT NULL                    -- ユーザーの名前（自分、彼女など）
        )",
        [], // 追加のパラメータがない場合は空にします。
    )?;

    // 2. categories（カテゴリテーブル）: 食費や家賃などの「分類」を保存します。
    conn.execute(
        "CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT, -- カテゴリID
            name TEXT NOT NULL,                   -- カテゴリ名
            type TEXT NOT NULL CHECK(type IN ('income', 'fixed_expense', 'variable_expense', 'exclude'))
            -- typeは「収入、固定費、変動費、除外」のいずれかのみ許可する制限をかけています。
        )",
        [],
    )?;

    // 3. category_mappings（マッピングルールテーブル）: 
    // 「コンビニ」という文字が含まれていたら「食費」にする、といった自動分類のルールを保存します。
    conn.execute(
        "CREATE TABLE IF NOT EXISTS category_mappings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            keyword TEXT NOT NULL,               -- 支出先名に含まれるキーワード
            category_id INTEGER NOT NULL,        -- 紐付けるカテゴリのID
            FOREIGN KEY(category_id) REFERENCES categories(id) -- 実在するカテゴリIDしか使えないように紐付けます。
        )",
        [],
    )?;

    // 4. transactions（明細テーブル）: すべての取引（いつ、どこで、いくら使ったか）を保存するメインの表です。
    conn.execute(
        "CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT, -- 明細ごとのユニークな番号
            user_id INTEGER NOT NULL,             -- 誰の支出か
            category_id INTEGER,                  -- どのカテゴリか（未分類もありうるので空を許可）
            transaction_date DATE NOT NULL,       -- 取引日
            amount INTEGER NOT NULL,              -- 金額
            description TEXT NOT NULL,            -- 支出先（摘要）
            source TEXT NOT NULL,                 -- 取り込み元（manual, visa, paypayなど）
            file_name TEXT,                       -- CSVインポート時のファイル名
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP, -- データが作成された日時
            FOREIGN KEY(user_id) REFERENCES users(id),
            FOREIGN KEY(category_id) REFERENCES categories(id)
        )",
        [],
    )?;

    // データベースの準備ができたら、最初から入っていてほしい「初期データ」を投入します。
    seed_data(&conn)?;

    Ok(()) // エラーがなければ「成功（Ok）」を返します。
}

// アプリケーションが最初に必要とする基本的なデータを登録する関数です。
// すでにデータがある場合は、二重に登録されないようにチェックしながら行います。
fn seed_data(conn: &Connection) -> Result<()> {
    // ユーザーが一人もいない場合、初期ユーザー「自分」と「彼女」を登録します。
    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))?;
    if user_count == 0 {
        conn.execute("INSERT INTO users (name) VALUES (?)", ["自分"])?;
        conn.execute("INSERT INTO users (name) VALUES (?)", ["彼女"])?;
    }

    // カテゴリが一つもない場合、標準的なカテゴリをいくつか登録します。
    let category_count: i64 = conn.query_row("SELECT COUNT(*) FROM categories", [], |r| r.get(0))?;
    if category_count == 0 {
        // 毎月決まって出ていく「固定費」のカテゴリ
        let fixed = [
            "家賃", "電気", "ガス", "水道", "奨学金", "ローン", "通信費"
        ];
        for name in fixed {
            conn.execute("INSERT INTO categories (name, type) VALUES (?, 'fixed_expense')", [name])?;
        }

        // 普段の生活で変動する「変動費」のカテゴリ
        let variable = [
            "食費", "交通費", "娯楽", "コンビニ", "日用品", "ドラッグストア", "ガソリン", "ETC", "amazon", "Apple", "Google", "PayPal", "会社", "送金", "その他"
        ];
        for name in variable {
            conn.execute("INSERT INTO categories (name, type) VALUES (?, 'variable_expense')", [name])?;
        }

        // 収入とお金として数えない「集計除外」のカテゴリ
        conn.execute("INSERT INTO categories (name, type) VALUES ('給与', 'income')", [])?;
        conn.execute("INSERT INTO categories (name, type) VALUES ('集計除外', 'exclude')", [])?;
    }

    // 自動分類のルールが一つもない場合、よくある店名からカテゴリを推測するルールを登録します。
    let mapping_count: i64 = conn.query_row("SELECT COUNT(*) FROM category_mappings", [], |r| r.get(0))?;
    if mapping_count == 0 {
        let rules = [
            ("Uber Eats", "食費"),
            ("セブン-イレブン", "コンビニ"),
            ("ローソン", "コンビニ"),
            ("ファミリーマート", "コンビニ"),
            ("ＡＭＡＺＯＮ", "amazon"),
            ("ＤＭＭ．ｃｏｍ", "娯楽"),
            ("ＥＴＣ", "ETC"),
            ("NIﾔﾁﾝ", "家賃"),
            ("PINTﾘﾖｳｷﾝ", "電気"),
            ("ｵﾌﾞﾘｶﾞｽﾀﾞｲ", "ガス"),
            ("日本学生支援機", "奨学金"),
            ("チャージ", "集計除外"),
        ];

        for (keyword, cat_name) in rules {
            // カテゴリ名からカテゴリIDを逆引き（検索）します。
            let cat_id: i32 = conn.query_row(
                "SELECT id FROM categories WHERE name = ?",
                [cat_name],
                |r| r.get(0)
            )?;
            // ルールを保存します。
            conn.execute(
                "INSERT INTO category_mappings (keyword, category_id) VALUES (?, ?)",
                rusqlite::params![keyword, cat_id]
            )?;
        }
    }

    Ok(())
}
