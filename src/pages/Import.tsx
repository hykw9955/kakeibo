import { useState, useEffect } from "react";
// Material UIの各種デザインパーツを読み込みます。
import {
  Box,
  Button,
  Typography,
  Paper,
  Alert,
  Snackbar,
  CircularProgress,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Tooltip,
  alpha,
} from "@mui/material";
// アイコンを読み込みます。
import {
  FileUpload as ImportIcon,
  Delete as DeleteIcon,
  History as HistoryIcon,
} from "@mui/icons-material";
import { invoke } from "@tauri-apps/api/core"; // Rust側の機能を呼び出すツール
import { open } from "@tauri-apps/plugin-dialog"; // ファイル選択画面（ダイアログ）を開くツール
import { useUser } from "../contexts/UserContext"; // ユーザー情報（誰がログインしているか）

// インポート履歴データの型を定義します。
interface ImportHistory {
  file_name: string;   // 取り込んだファイルの名前
  source: string;      // 取り込み元（paypay, visaなど）
  imported_at: string; // 取り込んだ日時
  count: number;       // 取り込んだ件数
}

// CSVインポート画面の本体です。
export default function Import() {
  const { activeUserId } = useUser(); // 現在のユーザーIDを取得
  // 1. 処理中かどうか（くるくる回るアイコンを出すか）を管理します。
  const [loading, setLoading] = useState(false);
  // 2. 画面下部に出すメッセージ（成功した、失敗したなど）の内容を管理します。
  const [message, setMessage] = useState<{ text: string; severity: "success" | "error" } | null>(null);
  // 3. 現在選んでいるデータソース（PayPay、VISA、ゆうちょなど）を管理します。
  const [sourceType, setSourceType] = useState("paypay");
  // 4. 過去に取り込んだ履歴のリストを保存します。
  const [history, setHistory] = useState<ImportHistory[]>([]);

  // ユーザーが切り替わった時に、その人のインポート履歴を読み直します。
  useEffect(() => {
    if (activeUserId) {
      loadHistory();
    }
  }, [activeUserId]);

  // Rust側からインポート履歴を取得する関数です。
  const loadHistory = async () => {
    try {
      const data = await invoke<ImportHistory[]>("get_import_history", { userId: activeUserId });
      setHistory(data);
    } catch (e) {
      console.error("履歴の取得に失敗しました", e);
    }
  };

  // ファイルを選択してインポートを実行する関数です。
  const handleImport = async () => {
    try {
      if (!activeUserId) return; // ユーザーが選ばれていない場合は何もしません。

      // 1. OSのファイル選択画面を開きます（CSVファイルのみ表示）。
      const selected = await open({
        multiple: false,
        filters: [{ name: "CSV", extensions: ["csv"] }],
      });

      // ファイルが選ばれなかった場合は終了します。
      if (!selected || Array.isArray(selected)) return;

      setLoading(true); // 処理中モードを開始
      // 2. Rust側の「import_csv」機能を呼び出し、解析とデータベース保存を依頼します。
      const count = await invoke<number>("import_csv", {
        path: selected,
        sourceType: sourceType,
        userId: activeUserId,
      });

      // 成功メッセージを表示し、履歴を更新します。
      setMessage({
        text: `${count}件の明細をインポート（上書き）しました。`,
        severity: "success",
      });
      loadHistory();
    } catch (e) {
      // エラーが起きた場合はエラーメッセージを表示します。
      console.error(e);
      setMessage({
        text: `インポートに失敗しました: ${e}`,
        severity: "error",
      });
    } finally {
      setLoading(false); // 処理中モードを終了
    }
  };

  // 履歴一覧から特定のファイルデータを取り消す（削除する）関数です。
  const handleDelete = async (fileName: string) => {
    // ユーザーに確認をとります。
    if (!confirm(`${fileName} のデータをすべて削除しますか？`)) return;
    if (!activeUserId) return;

    try {
      // Rust側の「delete_import」機能を呼び出します。
      await invoke("delete_import", { fileName, userId: activeUserId });
      setMessage({ text: "データを削除しました。", severity: "success" });
      loadHistory(); // 履歴を更新
    } catch (e) {
      console.error(e);
      setMessage({ text: "削除に失敗しました。", severity: "error" });
    }
  };

  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 4 }}>CSVインポート</Typography>

      <Stack spacing={5}>
        {/* --- 新規インポートのカードエリア --- */}
        <Paper sx={{ p: 4, maxWidth: 700, borderRadius: 4 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
            新規インポート
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
            銀行やカード会社からダウンロードしたCSVファイルを選択してください。
          </Typography>
          
          <Stack direction="row" spacing={3} sx={{ alignItems: "flex-end" }}>
            {/* データソースを選ぶプルダウンメニュー */}
            <FormControl sx={{ minWidth: 240 }}>
              <InputLabel>データソース</InputLabel>
              <Select
                value={sourceType}
                label="データソース"
                onChange={(e) => setSourceType(e.target.value)}
                sx={{ borderRadius: 3 }}
              >
                <MenuItem value="paypay">PayPay</MenuItem>
                <MenuItem value="visa">VISA (三井住友カード)</MenuItem>
                <MenuItem value="yucho">ゆうちょ銀行</MenuItem>
              </Select>
            </FormControl>

            {/* ファイル選択・実行ボタン */}
            <Button
              variant="contained"
              startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <ImportIcon />}
              onClick={handleImport}
              disabled={loading}
              sx={{ height: 56, px: 4, borderRadius: 3 }}
            >
              {loading ? "解析中..." : "ファイルを選択して取り込む"}
            </Button>
          </Stack>
        </Paper>

        {/* --- インポート履歴のテーブルエリア --- */}
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 2, display: "flex", alignItems: "center", gap: 1 }}>
            <HistoryIcon color="primary" /> 最近の履歴（選択中のユーザー）
          </Typography>
          <TableContainer component={Paper} sx={{ borderRadius: 4, overflow: "hidden" }}>
            <Table>
              <TableHead sx={{ bgcolor: alpha("#10b981", 0.05) }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>ファイル名</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>ソース</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>取り込み日時</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>件数</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 700 }}>操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {/* 履歴が空の場合 */}
                {history.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center">
                      <Typography variant="body2" color="text.secondary" sx={{ py: 4 }}>
                        履歴がありません。新しいファイルを取り込んでみましょう。
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  // 履歴がある場合は1件ずつ表示
                  history.map((item) => (
                    <TableRow key={item.file_name}>
                      <TableCell>{item.file_name}</TableCell>
                      <TableCell>{item.source}</TableCell>
                      <TableCell>{item.imported_at}</TableCell>
                      <TableCell align="right">{item.count} 件</TableCell>
                      <TableCell align="center">
                        <Tooltip title="このファイルのデータをすべて削除">
                          <IconButton
                            color="error"
                            onClick={() => handleDelete(item.file_name)}
                            size="small"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      </Stack>

      {/* --- 成功・失敗を通知するポップアップ（スナックバー） --- */}
      <Snackbar
        open={!!message}
        autoHideDuration={6000}
        onClose={() => setMessage(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        {message ? (
          <Alert onClose={() => setMessage(null)} severity={message.severity} sx={{ borderRadius: 3, boxShadow: 3 }}>
            {message.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Box>
  );
}
