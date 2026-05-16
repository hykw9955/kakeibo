import { useEffect, useState } from "react";
// Material UIからデザインパーツを読み込みます。
import {
  Box,
  Typography,
  Card,
  CardContent,
  FormControl,
  Select,
  MenuItem,
  Paper,
  alpha,
} from "@mui/material";
import Grid from "@mui/material/Grid"; // 画面を分割するレイアウト用のパーツです。
// グラフを表示するためのライブラリ（recharts）を読み込みます。
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip as RechartsTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
// アイコンを読み込みます（上昇、下降、財布）。
import {
  TrendingUp,
  TrendingDown,
  AccountBalanceWallet,
} from "@mui/icons-material";
import { invoke } from "@tauri-apps/api/core"; // Rust呼び出し用
import { useUser } from "../contexts/UserContext"; // ログインユーザー取得用

// 月別の集計データの形を定義します。
interface MonthlySummary {
  income: number;           // 収入
  fixed_expense: number;    // 固定費
  variable_expense: number; // 変動費
}

// カテゴリ別の支出データの形を定義します。
interface CategorySummary {
  category_name: string; // カテゴリ名（食費など）
  amount: number;        // 金額
}

// グラフに使うモダンなカラーパレットです。
const CHART_COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];

// ダッシュボード画面の本体です。
export default function Dashboard() {
  const { activeUserId } = useUser(); // 現在のユーザーIDを取得
  const [yearMonth, setYearMonth] = useState("2026-04"); // 表示対象の月
  // 集計データを保存する箱です。
  const [summary, setSummary] = useState<MonthlySummary>({ income: 0, fixed_expense: 0, variable_expense: 0 });
  // カテゴリ別の支出リストを保存する箱です。
  const [breakdown, setBreakdown] = useState<CategorySummary[]>([]);

  // ユーザーや対象月が変わるたびに、最新の集計データを読み込みます。
  useEffect(() => {
    if (activeUserId) {
      loadData();
    }
  }, [activeUserId, yearMonth]);

  // Rust側のプログラムを呼び出して、集計データを取得する関数です。
  const loadData = async () => {
    try {
      // 1. 月別の全体サマリー（収入・支出）を取得します。
      const summaryData = await invoke<MonthlySummary>("get_monthly_summary", {
        yearMonth,
        userId: activeUserId,
      });
      setSummary(summaryData);

      // 2. カテゴリ別の内訳を取得します。
      const breakdownData = await invoke<CategorySummary[]>("get_category_breakdown", {
        yearMonth,
        userId: activeUserId,
      });
      setBreakdown(breakdownData);
    } catch (e) {
      console.error("データの取得に失敗しました", e);
    }
  };

  // 円グラフ（PieChart）に渡すためのデータを作成します。
  const pieData = [
    { name: "固定費", value: summary.fixed_expense },
    { name: "変動費", value: summary.variable_expense },
  ].filter(d => d.value > 0); // 金額が0より大きいものだけ表示します。

  // 今月の収支残高を計算します。
  const balance = summary.income - (summary.fixed_expense + summary.variable_expense);

  return (
    <Box>
      {/* ページタイトルと月選択のヘッダーエリア */}
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 4 }}>
        <Typography variant="h4" sx={{ fontWeight: 800 }}>
          Dashboard
        </Typography>

        <FormControl size="small" sx={{ minWidth: 160 }}>
          <Select
            value={yearMonth}
            onChange={(e) => setYearMonth(e.target.value)}
            sx={{ borderRadius: 3, bgcolor: "background.paper" }}
          >
            <MenuItem value="2026-04">2026年4月</MenuItem>
            <MenuItem value="2026-05">2026年5月</MenuItem>
            <MenuItem value="2026-06">2026年6月</MenuItem>
          </Select>
        </FormControl>
      </Box>

      {/* 収入・支出・残高を表示する3つのカードエリア */}
      <Grid container spacing={3} sx={{ mb: 5 }}>
        {/* --- 収入カード --- */}
        <Grid size={{ xs: 12, md: 4 }}>
          <Card sx={{ 
            background: "linear-gradient(135deg, #10b981 0%, #059669 100%)", // 鮮やかな緑のグラデーション
            color: "white",
            boxShadow: "0 10px 15px -3px rgba(16, 185, 129, 0.3)",
            position: "relative",
            overflow: "hidden"
          }}>
            <CardContent sx={{ p: 3 }}>
              {/* 背景に大きなアイコンを薄く配置しておしゃれにします */}
              <TrendingUp sx={{ position: "absolute", right: -10, bottom: -10, fontSize: 100, opacity: 0.1 }} />
              <Typography variant="subtitle2" sx={{ opacity: 0.8, fontWeight: 600 }}>収入</Typography>
              <Typography variant="h4" sx={{ fontWeight: 800, mt: 1 }}>
                ¥{summary.income.toLocaleString()}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* --- 支出合計カード --- */}
        <Grid size={{ xs: 12, md: 4 }}>
          <Card sx={{ 
            background: "linear-gradient(135deg, #ef4444 0%, #dc2626 100%)", // 情熱的な赤のグラデーション
            color: "white",
            boxShadow: "0 10px 15px -3px rgba(239, 68, 68, 0.3)",
            position: "relative",
            overflow: "hidden"
          }}>
            <CardContent sx={{ p: 3 }}>
              <TrendingDown sx={{ position: "absolute", right: -10, bottom: -10, fontSize: 100, opacity: 0.1 }} />
              <Typography variant="subtitle2" sx={{ opacity: 0.8, fontWeight: 600 }}>支出合計</Typography>
              <Typography variant="h4" sx={{ fontWeight: 800, mt: 1 }}>
                ¥{(summary.fixed_expense + summary.variable_expense).toLocaleString()}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* --- 収支残高カード --- */}
        <Grid size={{ xs: 12, md: 4 }}>
          <Card sx={{ 
            // 黒字なら青、赤字ならグレーのグラデーションにします
            background: balance >= 0 
              ? "linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)"
              : "linear-gradient(135deg, #6b7280 0%, #374151 100%)", 
            color: "white",
            boxShadow: balance >= 0
              ? "0 10px 15px -3px rgba(59, 130, 246, 0.3)"
              : "0 10px 15px -3px rgba(107, 114, 128, 0.3)",
            position: "relative",
            overflow: "hidden"
          }}>
            <CardContent sx={{ p: 3 }}>
              <AccountBalanceWallet sx={{ position: "absolute", right: -10, bottom: -10, fontSize: 100, opacity: 0.1 }} />
              <Typography variant="subtitle2" sx={{ opacity: 0.8, fontWeight: 600 }}>収支残高</Typography>
              <Typography variant="h4" sx={{ fontWeight: 800, mt: 1 }}>
                ¥{balance.toLocaleString()}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* グラフを表示するエリア */}
      <Grid container spacing={4}>
        {/* --- 左側: 支出の内訳（円グラフ） --- */}
        <Grid size={{ xs: 12, lg: 5 }}>
          <Paper sx={{ p: 4, borderRadius: 4, height: 450, display: "flex", flexDirection: "column" }}>
            <Typography variant="h6" sx={{ mb: 3, fontWeight: 700 }}>
              支出の内訳
            </Typography>
            <Box sx={{ flexGrow: 1 }}>
              {/* ResponsiveContainerを使うことで、画面サイズに合わせてグラフが伸び縮みします */}
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70} // ドーナツグラフのように真ん中を抜きます
                    outerRadius={100}
                    paddingAngle={8}
                    dataKey="value"
                    stroke="none" // 枠線を消してスッキリ見せます
                  >
                    {/* データごとに色を塗り分けます */}
                    {pieData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  {/* マウスを乗せた時に詳細を表示する吹き出しの設定 */}
                  <RechartsTooltip 
                    contentStyle={{ borderRadius: 12, border: "none", boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)" }}
                  />
                  <Legend verticalAlign="bottom" height={36}/>
                </PieChart>
              </ResponsiveContainer>
            </Box>
          </Paper>
        </Grid>

        {/* --- 右側: カテゴリ別支出（棒グラフ） --- */}
        <Grid size={{ xs: 12, lg: 7 }}>
          <Paper sx={{ p: 4, borderRadius: 4, height: 450, display: "flex", flexDirection: "column" }}>
            <Typography variant="h6" sx={{ mb: 3, fontWeight: 700 }}>
              カテゴリ別支出
            </Typography>
            <Box sx={{ flexGrow: 1 }}>
              <ResponsiveContainer width="100%" height="100%">
                {/* 横向きの棒グラフ（layout="vertical"） */}
                <BarChart data={breakdown} layout="vertical" margin={{ left: 20, right: 20 }}>
                  {/* 背景の網目模様の設定 */}
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={alpha("#000", 0.05)} />
                  <XAxis type="number" hide /> {/* X軸の数字は隠してスッキリさせます */}
                  <YAxis 
                    dataKey="category_name" 
                    type="category" 
                    width={100} 
                    axisLine={false}
                    tickLine={false}
                    style={{ fontWeight: 600, fontSize: "0.85rem" }}
                  />
                  <RechartsTooltip 
                    cursor={{ fill: alpha("#10b981", 0.05) }}
                    contentStyle={{ borderRadius: 12, border: "none", boxShadow: "0 10px 15px -3px rgba(0,0,0,0.1)" }}
                  />
                  {/* 棒の色をメインカラー（緑）にし、角を丸めます */}
                  <Bar dataKey="amount" fill="#10b981" radius={[0, 10, 10, 0]} barSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
}
