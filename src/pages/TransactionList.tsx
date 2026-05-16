import { useEffect, useState, useMemo } from "react";
// Material UIというデザイン集から、必要な部品（ボタン、テーブル、入力欄など）を読み込みます。
import {
  Box,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Select,
  MenuItem,
  FormControl,
  Tabs,
  Tab,
  TextField,
  InputAdornment,
  TableSortLabel,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Stack,
  InputLabel,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
// アイコン集から、虫眼鏡、追加、ゴミ箱のアイコンを読み込みます。
import {
  Search as SearchIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
} from "@mui/icons-material";
// Tauriを通じてRust側のプログラムを呼び出すための道具を読み込みます。
import { invoke } from "@tauri-apps/api/core";
// 誰がログインしているかの情報を共有するための仕組みを読み込みます。
import { useUser } from "../contexts/UserContext";

// 明細1件分のデータの形を定義します。
interface Transaction {
  id: number;              // ID
  user_id: number;         // ユーザーID
  category_id: number | null; // カテゴリID（空でもOK）
  transaction_date: string; // 取引日
  amount: number;          // 金額
  description: string;     // 支出先・内容
  source: string;          // どこから来たデータか（manual, visaなど）
}

// 支出先ごとに集約したデータの形を定義します。
interface GroupedTransaction {
  description: string;
  source: string;
  category_id: number | null;
  count: number;
  total_amount: number;
}

// カテゴリ（食費、家賃など）のデータの形を定義します。
interface Category {
  id: number;
  name: string;
  category_type: string;
}

// 並び替えの状態（昇順、降順、なし）を表す言葉を定義します。
type SortOrder = "asc" | "desc" | null;

// 明細管理ページの本体です。
export default function TransactionList() {
  // 現在選択されているユーザーのIDを取得します。
  const { activeUserId } = useUser();
  // 画面の「タブ（明細一覧 or 支払先まとめ）」のどちらが開いているかを管理します。
  const [tabValue, setTabValue] = useState(0);
  // 画面に表示する明細データを保存する箱です。
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  // まとめ表示用のデータを保存する箱です。
  const [groupedTransactions, setGroupedTransactions] = useState<GroupedTransaction[]>([]);
  // 全カテゴリのリストを保存する箱です。
  const [categories, setCategories] = useState<Category[]>([]);
  
  // 検索窓に入力された文字を管理します。
  const [searchQuery, setSearchQuery] = useState("");
  // どの項目で並び替えているかを管理します（日付、金額など）。
  const [sortKey, setSortKey] = useState<string | null>(null);
  // 並び替えの向き（上から順か下から順か）を管理します。
  const [sortOrder, setSortOrder] = useState<SortOrder>(null);

  // 手動入力の窓（ダイアログ）が開いているかどうかを管理します。
  const [openAdd, setOpenAdd] = useState(false);
  // 新しく追加する明細の入力内容を一時的に保存します。
  const [newTx, setNewTx] = useState({
    categoryId: "" as number | "",
    date: new Date().toISOString().split("T")[0], // 初期値は今日の日付
    amount: "",
    description: "",
    type: "expense" as "income" | "expense", // 支出か収入か
  });

  // 削除しようとしている明細のIDを保存します。
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  // 削除の最終確認ダイアログが開いているかどうかを管理します。
  const [openDeleteConfirm, setOpenDeleteConfirm] = useState(false);

  // ページが表示された時や、ユーザー、タブが切り替わった時に、最新のデータを読み込みます。
  useEffect(() => {
    if (activeUserId) {
      loadData();
    }
  }, [tabValue, activeUserId]);

  // Rust側のプログラムを呼び出して、最新のデータを取得する関数です。
  const loadData = async () => {
    try {
      // 1. カテゴリ一覧を取得します。
      const catData = await invoke<Category[]>("get_categories");
      setCategories(catData);

      // 2. 現在のタブに応じて、明細または集約データを取得します。
      if (tabValue === 0) {
        const txData = await invoke<Transaction[]>("get_transactions", { userId: activeUserId });
        setTransactions(txData);
      } else {
        const groupedData = await invoke<GroupedTransaction[]>("get_grouped_transactions", { userId: activeUserId });
        setGroupedTransactions(groupedData);
      }
    } catch (e) {
      console.error("データの取得に失敗しました", e);
    }
  };

  // まとめ表示タブで、その店名に紐付く明細のカテゴリを一括変更する関数です。
  const handleGroupCategoryChange = async (description: string, source: string, categoryId: number) => {
    try {
      await invoke("update_category_by_description", { description, source, categoryId });
      loadData(); // 変更が終わったら画面を更新します。
    } catch (e) {
      console.error("一括更新に失敗しました", e);
    }
  };

  // 手動入力した明細を保存する関数です。
  const handleAddTransaction = async () => {
    try {
      const amount = parseInt(newTx.amount);
      if (isNaN(amount) || !activeUserId) return; // 金額が数字でない場合は何もしません。

      // Rust側の「add_transaction」を呼び出します。
      await invoke("add_transaction", {
        userId: activeUserId,
        categoryId: newTx.categoryId === "" ? null : newTx.categoryId,
        date: newTx.date,
        // 支出の場合はマイナスの金額として保存します。
        amount: newTx.type === "expense" ? -amount : amount,
        description: newTx.description,
      });

      // 窓を閉じて、入力をリセットし、一覧を再読み込みします。
      setOpenAdd(false);
      setNewTx({ ...newTx, amount: "", description: "" });
      loadData();
    } catch (e) {
      console.error("追加に失敗しました", e);
    }
  };

  // 確認ダイアログで「削除する」を押した時に実行される関数です。
  const handleDeleteTransaction = async () => {
    if (deleteTargetId === null) return;
    try {
      // Rust側の削除機能を呼び出します。
      await invoke("delete_transaction", { id: deleteTargetId });
      // 窓を閉じて、対象を空にし、一覧を再読み込みします。
      setOpenDeleteConfirm(false);
      setDeleteTargetId(null);
      loadData();
    } catch (e) {
      console.error("削除に失敗しました", e);
    }
  };

  // テーブルのヘッダーをクリックした時に、並び替えの状態を切り替える関数です。
  const handleSort = (key: string) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortOrder("asc");
    } else {
      // 同じ場所を押すごとに「昇順 → 降順 → 解除 → 昇順...」と回ります。
      if (sortOrder === "asc") setSortOrder("desc");
      else if (sortOrder === "desc") {
        setSortOrder(null);
        setSortKey(null);
      }
      else setSortOrder("asc");
    }
  };

  // 検索文字や並び替えの設定に基づいて、表示する明細を計算します。
  const filteredTransactions = useMemo(() => {
    // 1. 検索文字で絞り込みます（支出先名か金額に一致するもの）。
    let result = transactions.filter((t) =>
      t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.amount.toString().includes(searchQuery)
    );

    // 2. 並び替えの設定があれば、その通りに並べ替えます。
    if (sortKey && sortOrder) {
      result.sort((a, b) => {
        const valA = (a as any)[sortKey];
        const valB = (b as any)[sortKey];
        if (valA < valB) return sortOrder === "asc" ? -1 : 1;
        if (valA > valB) return sortOrder === "asc" ? 1 : -1;
        return 0;
      });
    }
    return result;
  }, [transactions, searchQuery, sortKey, sortOrder]);

  // まとめ表示タブ用の絞り込み・並び替え計算です。
  const filteredGrouped = useMemo(() => {
    let result = groupedTransactions.filter((g) =>
      g.description.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (sortKey && sortOrder) {
      result.sort((a, b) => {
        const valA = (a as any)[sortKey];
        const valB = (b as any)[sortKey];
        if (valA < valB) return sortOrder === "asc" ? -1 : 1;
        if (valA > valB) return sortOrder === "asc" ? 1 : -1;
        return 0;
      });
    }
    return result;
  }, [groupedTransactions, searchQuery, sortKey, sortOrder]);

  // 画面の見た目（HTML）を組み立てます。
  return (
    <Box>
      {/* ページタイトルと「手動入力」ボタンのエリア */}
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 800 }}>明細管理</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setOpenAdd(true)}
        >
          手動入力
        </Button>
      </Box>

      {/* タブ切り替えと検索窓のエリア */}
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", mb: 3 }}>
        <Tabs value={tabValue} onChange={(_, val) => {
          setTabValue(val);
          setSortKey(null); // タブを切り替えたら並び替えをリセットします。
          setSortOrder(null);
        }}>
          <Tab label="明細一覧" />
          <Tab label="支払先ごとにまとめる" />
        </Tabs>

        <TextField
          size="small"
          placeholder="支出先や金額で検索..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          sx={{ width: 300 }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>

      {/* 選択されているタブの内容を表示します */}
      {tabValue === 0 ? (
        // --- タブ1: 明細一覧のテーブル ---
        <TableContainer component={Paper}>
          <Table sx={{ minWidth: 650 }}>
            <TableHead>
              <TableRow>
                <TableCell>
                  <TableSortLabel
                    active={sortKey === "transaction_date"}
                    direction={sortOrder || "asc"}
                    onClick={() => handleSort("transaction_date")}
                  >
                    日付
                  </TableSortLabel>
                </TableCell>
                <TableCell>
                  <TableSortLabel
                    active={sortKey === "description"}
                    direction={sortOrder || "asc"}
                    onClick={() => handleSort("description")}
                  >
                    摘要・支出先
                  </TableSortLabel>
                </TableCell>
                <TableCell align="right">
                  <TableSortLabel
                    active={sortKey === "amount"}
                    direction={sortOrder || "asc"}
                    onClick={() => handleSort("amount")}
                  >
                    金額
                  </TableSortLabel>
                </TableCell>
                <TableCell>種類</TableCell>
                <TableCell>
                  <TableSortLabel
                    active={sortKey === "source"}
                    direction={sortOrder || "asc"}
                    onClick={() => handleSort("source")}
                  >
                    ソース
                  </TableSortLabel>
                </TableCell>
                <TableCell align="center">操作</TableCell>
              </TableRow> head
            </TableHead>
            <TableBody>
              {/* 計算済みの明細リストを1行ずつループして表示します */}
              {filteredTransactions.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>{row.transaction_date}</TableCell>
                  <TableCell>{row.description}</TableCell>
                  {/* 金額がプラスなら緑、マイナスなら赤で表示します */}
                  <TableCell align="right" sx={{ fontWeight: "bold", color: row.amount < 0 ? "error.main" : "success.main" }}>
                    {row.amount > 0 ? "+" : ""}{row.amount.toLocaleString()}円
                  </TableCell>
                  <TableCell>
                    <Chip 
                      label={row.amount < 0 ? "支出" : "入金"} 
                      size="small" 
                      color={row.amount < 0 ? "error" : "success"}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>
                    <Chip label={row.source} size="small" />
                  </TableCell>
                  <TableCell align="center">
                    {/* 手入力(manual)の明細のみ、削除ボタンを表示します */}
                    {row.source === "manual" && (
                      <Button
                        size="small"
                        color="error"
                        onClick={() => {
                          setDeleteTargetId(row.id);
                          setOpenDeleteConfirm(true);
                        }}
                        sx={{ minWidth: "auto", p: 0.5 }}
                      >
                        <DeleteIcon fontSize="small" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        // --- タブ2: まとめ表示のテーブル ---
        <TableContainer component={Paper}>
          <Table sx={{ minWidth: 650 }}>
            <TableHead>
              <TableRow>
                <TableCell>支払先・摘要</TableCell>
                <TableCell>ソース</TableCell>
                <TableCell align="right">件数</TableCell>
                <TableCell align="right">合計金額</TableCell>
                <TableCell>カテゴリ（この支払先を一括分類）</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredGrouped.map((row, index) => (
                <TableRow key={`${row.description}-${index}`}>
                  <TableCell>{row.description}</TableCell>
                  <TableCell>
                    <Chip label={row.source} size="small" variant="outlined" />
                  </TableCell>
                  <TableCell align="right">{row.count} 件</TableCell>
                  <TableCell align="right" sx={{ fontWeight: "bold", color: row.total_amount < 0 ? "error.main" : "success.main" }}>
                    {row.total_amount > 0 ? "+" : ""}{row.total_amount.toLocaleString()}円
                  </TableCell>
                  <TableCell>
                    <FormControl size="small" fullWidth>
                      <Select
                        value={row.category_id || ""}
                        displayEmpty
                        onChange={(e) => handleGroupCategoryChange(row.description, row.source, e.target.value as number)}
                      >
                        <MenuItem value="" disabled>
                          <em>未分類</em>
                        </MenuItem>
                        {categories.map((cat) => (
                          <MenuItem key={cat.id} value={cat.id}>
                            {cat.name}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* --- 手動入力用のポップアップ窓 --- */}
      <Dialog open={openAdd} onClose={() => setOpenAdd(false)} fullWidth maxWidth="sm">
        <DialogTitle>手動入力</DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ mt: 1 }}>
            {/* 支出か収入かを選ぶボタン */}
            <ToggleButtonGroup
              value={newTx.type}
              exclusive
              onChange={(_, val) => val && setNewTx({ ...newTx, type: val })}
              fullWidth
              color={newTx.type === "expense" ? "error" : "success"}
            >
              <ToggleButton value="expense">支出</ToggleButton>
              <ToggleButton value="income">入金</ToggleButton>
            </ToggleButtonGroup>

            <TextField
              label="日付"
              type="date"
              value={newTx.date}
              onChange={(e) => setNewTx({ ...newTx, date: e.target.value })}
              fullWidth
              slotProps={{ inputLabel: { shrink: true } }}
            />

            <TextField
              label="金額"
              type="number"
              value={newTx.amount}
              onChange={(e) => setNewTx({ ...newTx, amount: e.target.value })}
              fullWidth
              slotProps={{
                input: {
                  endAdornment: <InputAdornment position="end">円</InputAdornment>,
                },
              }}
            />

            <TextField
              label="摘要・支出先"
              value={newTx.description}
              onChange={(e) => setNewTx({ ...newTx, description: e.target.value })}
              fullWidth
              placeholder="例: 現金での買い物"
            />

            <FormControl fullWidth>
              <InputLabel>カテゴリ（任意）</InputLabel>
              <Select
                value={newTx.categoryId}
                label="カテゴリ（任意）"
                onChange={(e) => setNewTx({ ...newTx, categoryId: e.target.value as number | "" })}
                displayEmpty
              >
                <MenuItem value=""><em>未分類</em></MenuItem>
                {categories.map((cat) => (
                  <MenuItem key={cat.id} value={cat.id}>{cat.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setOpenAdd(false)}>キャンセル</Button>
          <Button variant="contained" onClick={handleAddTransaction} disabled={!newTx.amount || !newTx.description}>
            保存する
          </Button>
        </DialogActions>
      </Dialog>

      {/* --- 削除の最終確認用のポップアップ窓 --- */}
      <Dialog
        open={openDeleteConfirm}
        onClose={() => setOpenDeleteConfirm(false)}
      >
        <DialogTitle>明細の削除</DialogTitle>
        <DialogContent>
          この明細を削除してもよろしいですか？この操作は取り消せません。
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setOpenDeleteConfirm(false)}>キャンセル</Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteTransaction}
          >
            削除する
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
