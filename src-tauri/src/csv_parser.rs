use serde::{Deserialize, Serialize}; // データを通信用に変換するためのツールです
use chrono::NaiveDate; // 日付を計算したり形式を変えたりするためのツールです
use encoding_rs::SHIFT_JIS; // 日本語特有の文字コード（Shift-JIS）を扱うためのツールです
use std::fs::File; // ファイルを開くためのツールです
use std::io::{Read, BufReader}; // ファイルの中身を効率よく読み込むためのツールです
use thiserror::Error; // 独自のエラーメッセージを簡単に作るためのツールです

// CSV解析（ファイルを読み取ってデータに分ける作業）中に起きる可能性のある不具合を定義します。
#[derive(Error, Debug)]
pub enum ParserError {
    #[error("ファイルが開けません: {0}")]
    Io(#[from] std::io::Error), // ファイルが見つからない、読み取れないなどのエラー
    #[error("CSVの解析に失敗しました: {0}")]
    Csv(#[from] csv::Error), // CSVの形式が崩れているなどのエラー
    #[error("日付の形式が正しくありません: {0}")]
    DateParse(String), // 日付が読み取れない形式だった時のエラー
}

// すべての銀行やカードのデータを同じルールで扱うための「共通の箱」です。
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct RawTransaction {
    pub date: String,        // 取引日 (2026-05-17 のような形)
    pub amount: i32,        // 金額 (入金はプラス、出金はマイナス)
    pub description: String, // どこで使ったか、何のお金か（摘要）
    pub source: String,      // どの金融機関のデータか (paypay, visaなど)
}

// Shift-JIS（古いWindowsなどで使われる日本語形式）のファイルを、
// プログラムで扱いやすい UTF-8 形式の文字列に変換して読み込む関数です。
fn read_sjis_file(path: &str) -> Result<String, ParserError> {
    // 1. 指定された場所にあるファイルを開きます。
    let file = File::open(path)?;
    // 2. 効率よく読み込むためのバッファ（一時保存場所）を準備します。
    let mut reader = BufReader::new(file);
    // 3. ファイルの全内容を一度バイトデータ（数字の羅列）として読み込みます。
    let mut buffer = Vec::new();
    reader.read_to_end(&mut buffer)?;

    // 4. encoding_rsライブラリを使って、バイトデータを日本語文字列に変換します。
    let (res, _, _) = SHIFT_JIS.decode(&buffer);
    // 5. 変換された文字列を返します。
    Ok(res.into_owned())
}

// CSVを読み取るための共通の「道具（リーダー）」を作る関数です。
// 列数が途中で変わるような特殊なファイル（ゆうちょ銀行など）にも対応できるように設定します。
fn get_csv_reader(content: &str) -> csv::Reader<&[u8]> {
    csv::ReaderBuilder::new()
        .has_headers(false) // 最初はヘッダー（見出し）がないものとして扱います
        .flexible(true)     // 途中で列の数が変わってもエラーにしない「柔軟な」設定です
        .from_reader(content.as_bytes()) // 文字列を読み取る道具を作ります
}

// PayPayのCSV（UTF-8形式）を読み取って、共通のデータ形式に変換する関数です。
pub fn parse_paypay(path: &str) -> Result<Vec<RawTransaction>, ParserError> {
    // 1. ファイルを開きます。
    let file = File::open(path)?;
    // 2. 見出し行がある前提で読み取る設定をします。
    let mut rdr = csv::ReaderBuilder::new()
        .has_headers(true)
        .flexible(true)
        .from_reader(file);

    let mut transactions = Vec::new();
    // 3. 1行ずつデータを読み取ってループ（繰り返し処理）します。
    for result in rdr.records() {
        let record = result?;
        // データが足りない行は飛ばします。
        if record.len() < 9 { continue; }

        // PayPay CSVの並び: 0:日付, 1:出金, 2:入金, 7:取引内容, 8:取引先
        let date_str = &record[0];
        // 日付を YYYY/MM/DD から YYYY-MM-DD に変換します。
        let date = NaiveDate::parse_from_str(&date_str[0..10], "%Y/%m/%d")
            .map_err(|_| ParserError::DateParse(date_str.to_string()))?
            .format("%Y-%m-%d")
            .to_string();

        // 金額に含まれるカンマ（,）を消してから、数字として読み取ります。
        let out_amt: i32 = record[1].replace(",", "").parse().unwrap_or(0);
        let in_amt: i32 = record[2].replace(",", "").parse().unwrap_or(0);
        
        // 出金があればマイナス、なければ入金をプラスとして扱います。
        let amount = if out_amt > 0 { -out_amt } else { in_amt };
        
        // 「支払い: セブンイレブン」のように、内容と名前をくっつけて分かりやすくします。
        let transaction_type = record.get(7).unwrap_or("");
        let payee = record.get(8).unwrap_or("");
        let description = format!("{}: {}", transaction_type, payee).trim().to_string();

        // 共通の箱（RawTransaction）に入れてリストに追加します。
        transactions.push(RawTransaction {
            date,
            amount,
            description,
            source: "paypay".to_string(),
        });
    }
    // すべて変換できたらリストを返します。
    Ok(transactions)
}

// VISAカードのCSV（Shift-JIS形式）を読み取って変換する関数です。
pub fn parse_visa(path: &str) -> Result<Vec<RawTransaction>, ParserError> {
    // 1. 日本語文字コードを変換しながらファイルを読み込みます。
    let content = read_sjis_file(path)?;
    // 2. CSV読み取りの道具を準備します。
    let mut rdr = get_csv_reader(&content);

    let mut transactions = Vec::new();
    // 3. 1行ずつ読み取ります。
    for result in rdr.records() {
        let record = result?;
        // 明細行以外（見出しや合計など）は列数が少ないので飛ばします。
        if record.len() < 3 { continue; }
        
        let date_str = &record[0];
        // 1列目が正しい日付形式（YYYY/MM/DD）でない場合は飛ばします。
        let date = match NaiveDate::parse_from_str(date_str, "%Y/%m/%d") {
            Ok(d) => d.format("%Y-%m-%d").to_string(),
            Err(_) => continue,
        };

        // 3列目が金額です。クレジットカードなので、基本は支出（マイナス）として扱います。
        let amount: i32 = record[2].replace(",", "").parse().unwrap_or(0);
        let amount = -amount;
        let description = record[1].to_string(); // 2列目が利用店名です

        transactions.push(RawTransaction {
            date,
            amount,
            description,
            source: "visa".to_string(),
        });
    }
    Ok(transactions)
}

// ゆうちょ銀行のCSV（Shift-JIS形式）を読み取って変換する関数です。
pub fn parse_yucho(path: &str) -> Result<Vec<RawTransaction>, ParserError> {
    // 1. ファイルを日本語変換して読み込みます。
    let content = read_sjis_file(path)?;
    let mut rdr = get_csv_reader(&content);

    let mut transactions = Vec::new();
    let mut is_data_section = false;

    // 2. 1行ずつ読み取ります。
    for result in rdr.records() {
        let record = result?;
        
        // 「取引日」という見出しが出てくるまでは、データの始まりではないので飛ばします。
        if record.len() > 0 && &record[0] == "取引日" {
            is_data_section = true;
            continue;
        }

        // データの区間に入ったら解析を開始します。
        if is_data_section {
            // データが終わった（空行など）場合は終了します。
            if record.len() < 4 { break; }

            let date_str = &record[0];
            // ゆうちょは YYYYMMDD 形式（例: 20260517）なので、それを変換します。
            let date = match NaiveDate::parse_from_str(date_str, "%Y%m%d") {
                Ok(d) => d.format("%Y-%m-%d").to_string(),
                Err(_) => continue,
            };

            // 3列目が入金（受入）、4列目が出金（払出）です。
            let in_amt: i32 = record[2].replace(",", "").parse().unwrap_or(0);
            let out_amt: i32 = record[3].replace(",", "").parse().unwrap_or(0);
            // 出金があればマイナス、入金ならプラスにします。
            let amount = if out_amt > 0 { -out_amt } else { in_amt };
            
            // 5列目と6列目の情報を組み合わせて摘要（説明）を作ります。
            let d1 = record.get(4).unwrap_or("");
            let d2 = record.get(5).unwrap_or("");
            let description = format!("{} {}", d1, d2).trim().to_string();

            transactions.push(RawTransaction {
                date,
                amount,
                description,
                source: "yucho".to_string(),
            });
        }
    }
    Ok(transactions)
}

// ここからはテスト（プログラムが正しく動くか試すためのコード）です。
#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::NamedTempFile;

    #[test]
    fn test_parse_paypay() {
        // テスト用の仮想的なPayPayデータを作ります。
        let content = "取引日,出金金額（円）,入金金額（円）,海外出金金額,通貨,変換レート（円）,利用国,取引内容,取引先,取引方法,支払い区分,利用者,取引番号\n\
                       2026/04/30 15:58:33,-,220,-,-,-,JP,受け取った金額,クルミィ,PayPay残高,-,-,02257155754531168256\n\
                       2026/04/29 17:32:58,\"3,134\",-,-,-,-,-,支払い,Uber Eats,PayPay残高,-,-,04967610525522100224";
        
        let mut file = NamedTempFile::new().unwrap();
        file.write_all(content.as_bytes()).unwrap();
        
        // 実際に解析してみて、結果が正しいかチェックします。
        let result = parse_paypay(file.path().to_str().unwrap()).unwrap();
        assert_eq!(result.len(), 2);
        assert_eq!(result[0].date, "2026-04-30");
        assert_eq!(result[0].amount, 220); // 収入がプラスになっているか
        assert_eq!(result[1].amount, -3134); // 支出がマイナスになっているか
    }

    #[test]
    fn test_parse_visa_flexible() {
        // VISA特有の「明細以外の行がある」場合のテストです。
        let content = "テスト　太郎　様,4980-****,VISA\n\
                       2026/02/16,ＥＴＣ,220,1,1,220,メモ\n\
                       2026/02/26,ＡＢＩ,209000,3,2,71380\n\
                       ,,,,,192786";
        
        let mut rdr = get_csv_reader(content);
        let mut transactions = Vec::new();
        for result in rdr.records() {
            let record = result.unwrap();
            if record.len() < 3 { continue; }
            let date_str = &record[0];
            let date = match NaiveDate::parse_from_str(date_str, "%Y/%m/%d") {
                Ok(d) => d.format("%Y-%m-%d").to_string(),
                Err(_) => continue,
            };
            let amount: i32 = record[2].replace(",", "").parse().unwrap_or(0);
            transactions.push((date, -amount, record[1].to_string()));
        }

        assert_eq!(transactions.len(), 2);
        assert_eq!(transactions[0].1, -220);
        assert_eq!(transactions[1].1, -209000);
    }

    #[test]
    fn test_parse_yucho_flexible() {
        // ゆうちょ特有の見出しまでの余計な行がある場合のテストです。
        let content = "お客さま口座情報\n\
                       現在高：,\"339,260\",円,\n\
                       取引日,入出金明細ＩＤ,受入金額（円）,払出金額（円）,詳細１,詳細２,現在高\n\
                       20260401,ID001,349,,受取利子,,194968\n\
                       20260403,ID002,,5000,ＲＴ,(PAYPAY),189968";
        
        let mut rdr = get_csv_reader(content);
        let mut transactions = Vec::new();
        let mut is_data = false;
        for result in rdr.records() {
            let record = result.unwrap();
            if record.len() > 0 && &record[0] == "取引日" { is_data = true; continue; }
            if is_data {
                if record.len() < 4 { break; }
                let date = NaiveDate::parse_from_str(&record[0], "%Y%m%d").unwrap().format("%Y-%m-%d").to_string();
                let in_amt: i32 = record[2].replace(",", "").parse().unwrap_or(0);
                let out_amt: i32 = record[3].replace(",", "").parse().unwrap_or(0);
                transactions.push((date, if out_amt > 0 { -out_amt } else { in_amt }));
            }
        }
        assert_eq!(transactions.len(), 2);
        assert_eq!(transactions[0].1, 349);
        assert_eq!(transactions[1].1, -5000);
    }
}
