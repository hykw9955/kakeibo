import { useEffect, useState } from "react";
// Material UIのデザイン部品を読み込みます。
import {
  Box,
  Typography,
  Paper,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Button,
  alpha,
} from "@mui/material";
import Grid from "@mui/material/Grid"; // 画面を分割するレイアウト用のパーツです。
import DialogActions from "@mui/material/DialogActions";
// アイコン（左向き、右向き）を読み込みます。
import {
  ChevronLeft as LeftIcon,
  ChevronRight as RightIcon,
} from "@mui/icons-material";
// 日付の計算を簡単に行うためのライブラリ（date-fns）を読み込みます。
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  addMonths,
  subMonths,
} from "date-fns";
import { ja } from "date-fns/locale"; // 日本語設定
import { invoke } from "@tauri-apps/api/core"; // Rust呼び出し用
import { useUser } from "../contexts/UserContext"; // ログインユーザー取得用

// 日別の収支サマリーの型を定義します。
interface DailySummary {
  date: string;    // 日付 (YYYY-MM-DD)
  income: number;  // その日の収入合計
  expense: number; // その日の支出合計
}

// 明細1件分の型を定義します。
interface Transaction {
  id: number;
  description: string;
  amount: number;
  source: string;
}

// カレンダー画面の本体です。
export default function CalendarView() {
  const { activeUserId } = useUser(); // 現在のユーザーIDを取得
  // 1. 現在表示しているカレンダーの月を管理します（初期値は「今月」）。
  const [currentDate, setCurrentDate] = useState(new Date());
  // 2. その月の各日の収支データを保存する箱です。
  const [dailyData, setDailySummary] = useState<DailySummary[]>([]);
  // 3. 日付をクリックした時に表示する詳細データの管理。
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dayTransactions, setDayTransactions] = useState<Transaction[]>([]);
  const [openDetail, setOpenAdd] = useState(false);

  // 月やユーザーが切り替わった時に、その月の集計データを読み込みます。
  useEffect(() => {
    if (activeUserId) {
      loadMonthlyData();
    }
  }, [currentDate, activeUserId]);

  // Rust側のプログラムを呼び出して、月間の日別収支を取得する関数です。
  const loadMonthlyData = async () => {
    try {
      const yearMonth = format(currentDate, "yyyy-MM");
      const data = await invoke<DailySummary[]>("get_daily_summary", { 
        yearMonth,
        userId: activeUserId,
      });
      setDailySummary(data);
    } catch (e) {
      console.error("データの取得に失敗しました", e);
    }
  };

  // カレンダーの日付マスをクリックした時に、その日の全明細を取得する関数です。
  const handleDateClick = async (dateStr: string) => {
    try {
      const data = await invoke<Transaction[]>("get_transactions_by_date", { 
        date: dateStr,
        userId: activeUserId,
      });
      setDayTransactions(data); // 取得したデータを保存
      setSelectedDate(dateStr); // クリックされた日付を記憶
      setOpenAdd(true);        // 詳細窓を開く
    } catch (e) {
      console.error("明細の取得に失敗しました", e);
    }
  };

  // --- カレンダーのマス目を計算して作成する処理 ---
  const monthStart = startOfMonth(currentDate); // 今月の1日
  const monthEnd = endOfMonth(monthStart);     // 今月の末日
  const startDate = startOfWeek(monthStart);   // 最初のマスの日付（先月末が含まれる場合あり）
  const endDate = endOfWeek(monthEnd);         // 最後のマスの日付（来月初めが含まれる場合あり）
  // 始まりから終わりまでの全日付のリストを作ります。
  const calendarDays = eachDayOfInterval({ start: startDate, end: endDate });

  // 特定の日付（date）に対応する収支データを探してくる補助関数です。
  const getDayData = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return dailyData.find((d) => d.date === dateStr);
  };

  return (
    <Box>
      {/* ページタイトルと月移動ボタンのエリア */}
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 800 }}>カレンダー</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          {/* 1ヶ月戻るボタン */}
          <IconButton onClick={() => setCurrentDate(subMonths(currentDate, 1))}>
            <LeftIcon />
          </IconButton>
          <Typography variant="h5" sx={{ fontWeight: 600 }}>
            {format(currentDate, "yyyy年 M月", { locale: ja })}
          </Typography>
          {/* 1ヶ月進むボタン */}
          <IconButton onClick={() => setCurrentDate(addMonths(currentDate, 1))}>
            <RightIcon />
          </IconButton>
        </Box>
      </Box>

      {/* カレンダー本体のエリア */}
      <Paper sx={{ p: 0, overflow: "hidden", borderRadius: 4 }}>
        {/* columns=7に設定して、1週間を7列に分割します */}
        <Grid container columns={7}>
          {/* 曜日のヘッダー行 */}
          {["日", "月", "火", "水", "木", "金", "土"].map((day) => (
            <Grid key={day} item xs={1} sx={{ textAlign: "center", fontWeight: "bold", py: 2, bgcolor: alpha("#10b981", 0.05) }}>
              {day}
            </Grid>
          ))}
          {/* 各日付のマスの描画 */}
          {calendarDays.map((day, i) => {
            const data = getDayData(day); // その日の収支データを取得
            const isCurrentMonth = isSameMonth(day, monthStart); // 今月の日にちかどうか
            return (
              <Grid
                key={i}
                item xs={1}
                sx={{
                  height: 120, // マスの高さ
                  border: "0.5px solid",
                  borderColor: "divider",
                  p: 1,
                  // 今月以外の日付は少しグレーにします
                  bgcolor: isCurrentMonth ? "background.paper" : alpha("#000", 0.02),
                  cursor: "pointer",
                  "&:hover": { bgcolor: alpha("#10b981", 0.05) }, // マウスを乗せると少し緑に
                }}
                onClick={() => handleDateClick(format(day, "yyyy-MM-dd"))}
              >
                {/* 日付の数字 */}
                <Typography variant="body2" color={isCurrentMonth ? "text.primary" : "text.disabled"} sx={{ fontWeight: 600 }}>
                  {format(day, "d")}
                </Typography>
                
                {/* その日に収支データがあれば表示します */}
                {data && (
                  <Box sx={{ mt: 1 }}>
                    {data.income > 0 && (
                      <Typography variant="caption" sx={{ color: "success.main", display: "block", fontWeight: "bold" }}>
                        +{data.income.toLocaleString()}
                      </Typography>
                    )}
                    {data.expense > 0 && (
                      <Typography variant="caption" sx={{ color: "error.main", display: "block", fontWeight: "bold" }}>
                        -{data.expense.toLocaleString()}
                      </Typography>
                    )}
                  </Box>
                )}
              </Grid>
            );
          })}
        </Grid>
      </Paper>

      {/* --- 日付クリック時に開く「詳細明細」ダイアログ --- */}
      <Dialog open={openDetail} onClose={() => setOpenAdd(false)} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontWeight: 800 }}>{selectedDate} の明細</DialogTitle>
        <DialogContent dividers>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>摘要・支出先</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>金額</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>ソース</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {/* 明細がない場合 */}
                {dayTransactions.length === 0 ? (
                  <TableRow><TableCell colSpan={3} align="center">データがありません</TableCell></TableRow>
                ) : (
                  // 明細がある場合は1件ずつ表示
                  dayTransactions.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell>{tx.description}</TableCell>
                      <TableCell align="right" sx={{ color: tx.amount < 0 ? "error.main" : "success.main", fontWeight: "bold" }}>
                        {tx.amount.toLocaleString()}円
                      </TableCell>
                      <TableCell><Chip label={tx.source} size="small" variant="outlined" /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setOpenAdd(false)} variant="outlined">閉じる</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
