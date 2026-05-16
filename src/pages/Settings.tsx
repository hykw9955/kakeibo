import { useEffect, useState } from "react";
// Material UIの各種部品を読み込みます。
import {
  Box,
  Typography,
  Paper,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Stack,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from "@mui/material";
// ゴミ箱アイコンとプラスアイコンを読み込みます。
import {
  Delete as DeleteIcon,
  Add as AddIcon,
} from "@mui/icons-material";
import { invoke } from "@tauri-apps/api/core"; // Rust呼び出し用
import { useUser } from "../contexts/UserContext"; // ユーザー情報取得用

// カテゴリデータの型を定義します。
interface Category {
  id: number;
  name: string;
  category_type: string;
}

// 設定画面の本体です。
export default function Settings() {
  // ユーザー情報のコンテキストから、ユーザー一覧と更新関数を取得します。
  const { users, refreshUsers } = useUser();
  // 1. 「カテゴリ管理」タブか「ユーザー管理」タブかを管理します。
  const [tabValue, setTabValue] = useState(0);
  // 2. データベースから取得したカテゴリ一覧を保存します。
  const [categories, setCategories] = useState<Category[]>([]);

  // 3. カテゴリ追加ダイアログの状態と入力内容を管理します。
  const [openCat, setOpenCat] = useState(false);
  const [newCat, setNewCat] = useState({ name: "", type: "variable_expense" });

  // 4. ユーザー追加ダイアログの状態と入力内容を管理します。
  const [openUser, setOpenUser] = useState(false);
  const [newUserName, setNewUserName] = useState("");

  // 画面が表示された時に、カテゴリ一覧を読み込みます。
  useEffect(() => {
    loadCategories();
  }, []);

  // Rust側からカテゴリ一覧を取得する関数です。
  const loadCategories = async () => {
    try {
      const catData = await invoke<Category[]>("get_categories");
      setCategories(catData);
    } catch (e) {
      console.error("カテゴリの取得に失敗しました", e);
    }
  };

  // 新しいカテゴリをデータベースに保存する関数です。
  const handleAddCategory = async () => {
    try {
      await invoke("add_category", { name: newCat.name, categoryType: newCat.type });
      setOpenCat(false); // 窓を閉じる
      setNewCat({ name: "", type: "variable_expense" }); // 入力をリセット
      loadCategories(); // 一覧を更新
    } catch (e) {
      console.error("カテゴリの追加に失敗しました", e);
    }
  };

  // カテゴリを削除する関数です。
  const handleDeleteCategory = async (id: number) => {
    if (!confirm("このカテゴリを削除しますか？")) return;
    try {
      await invoke("delete_category", { id });
      loadCategories(); // 一覧を更新
    } catch (e) {
      // 既にそのカテゴリを使っている明細がある場合はエラーになります。
      alert("削除できませんでした（明細で使用されている可能性があります）");
    }
  };

  // 新しいユーザーを追加する関数です。
  const handleAddUser = async () => {
    try {
      await invoke("add_user", { name: newUserName });
      setOpenUser(false); // 窓を閉じる
      setNewUserName(""); // 入力をリセット
      refreshUsers();    // アプリ全体のユーザー情報を更新（サイドバーなどに反映される）
    } catch (e) {
      console.error("ユーザーの追加に失敗しました", e);
    }
  };

  // ユーザーを削除する関数です。
  const handleDeleteUser = async (id: number) => {
    // ユーザーが一人もいなくなると困るので制限をかけます。
    if (users.length <= 1) {
      alert("最後のユーザーは削除できません。");
      return;
    }
    if (!confirm("このユーザーを削除しますか？")) return;
    try {
      await invoke("delete_user", { id });
      refreshUsers(); // ユーザー情報を更新
    } catch (e) {
      alert("削除できませんでした（明細がある可能性があります）");
    }
  };

  return (
    <Box>
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 4 }}>Settings</Typography>

      {/* タブの切り替え部分 */}
      <Tabs value={tabValue} onChange={(_, val) => setTabValue(val)} sx={{ mb: 4 }}>
        <Tab label="カテゴリ管理" sx={{ fontWeight: 700 }} />
        <Tab label="ユーザー管理" sx={{ fontWeight: 700 }} />
      </Tabs>

      {/* --- タブ0: カテゴリ管理の表示エリア --- */}
      {tabValue === 0 ? (
        <Box>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>カテゴリ一覧</Typography>
            <Button startIcon={<AddIcon />} variant="contained" onClick={() => setOpenCat(true)}>
              新しいカテゴリを追加
            </Button>
          </Box>
          <TableContainer component={Paper} sx={{ borderRadius: 4 }}>
            <Table>
              <TableHead sx={{ bgcolor: "action.hover" }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>カテゴリ名</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>種類</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 700 }}>操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {categories.map((cat) => (
                  <TableRow key={cat.id}>
                    <TableCell>{cat.name}</TableCell>
                    <TableCell>
                      {/* 内部的な名前（英語）を日本語に変換して表示します */}
                      {cat.category_type === "income" && "収入"}
                      {cat.category_type === "fixed_expense" && "固定費"}
                      {cat.category_type === "variable_expense" && "変動費"}
                      {cat.category_type === "exclude" && "集計除外"}
                    </TableCell>
                    <TableCell align="center">
                      <IconButton color="error" onClick={() => handleDeleteCategory(cat.id)} size="small">
                        <DeleteIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      ) : (
        // --- タブ1: ユーザー管理の表示エリア ---
        <Box>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>ユーザー一覧</Typography>
            <Button startIcon={<AddIcon />} variant="contained" onClick={() => setOpenUser(true)}>
              新しいユーザーを追加
            </Button>
          </Box>
          <TableContainer component={Paper} sx={{ borderRadius: 4 }}>
            <Table>
              <TableHead sx={{ bgcolor: "action.hover" }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>名前</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 700 }}>操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>{u.name}</TableCell>
                    <TableCell align="center">
                      <IconButton color="error" onClick={() => handleDeleteUser(u.id)} size="small">
                        <DeleteIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      {/* --- カテゴリ追加用のポップアップ窓 --- */}
      <Dialog open={openCat} onClose={() => setOpenCat(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>カテゴリの追加</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={4} sx={{ mt: 1 }}>
            <TextField
              label="カテゴリ名（例: 本、衣服など）"
              value={newCat.name}
              onChange={(e) => setNewCat({ ...newCat, name: e.target.value })}
              fullWidth
              variant="filled"
            />
            <FormControl fullWidth variant="filled">
              <InputLabel>種類</InputLabel>
              <Select
                value={newCat.type}
                label="種類"
                onChange={(e) => setNewCat({ ...newCat, type: e.target.value })}
              >
                <MenuItem value="income">収入</MenuItem>
                <MenuItem value="fixed_expense">固定費</MenuItem>
                <MenuItem value="variable_expense">変動費</MenuItem>
                <MenuItem value="exclude">集計除外</MenuItem>
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setOpenCat(false)}>キャンセル</Button>
          <Button variant="contained" onClick={handleAddCategory} disabled={!newCat.name}>保存する</Button>
        </DialogActions>
      </Dialog>

      {/* --- ユーザー追加用のポップアップ窓 --- */}
      <Dialog open={openUser} onClose={() => setOpenUser(false)} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 800 }}>ユーザーの追加</DialogTitle>
        <DialogContent dividers>
          <Box sx={{ mt: 1 }}>
            <TextField
              label="ユーザー名（例: 自分、パートナーなど）"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              fullWidth
              variant="filled"
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ p: 3 }}>
          <Button onClick={() => setOpenUser(false)}>キャンセル</Button>
          <Button variant="contained" onClick={handleAddUser} disabled={!newUserName}>保存する</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
