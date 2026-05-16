import { useNavigate, useLocation } from "react-router-dom"; // ページ移動と現在地取得のためのツールです
import {
  Box,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  AppBar,
  CssBaseline,
  FormControl,
  Select,
  MenuItem,
  alpha,
} from "@mui/material"; // Material UIのデザイン部品を読み込みます
import {
  Dashboard as DashboardIcon,
  ListAlt as ListIcon,
  FileUpload as ImportIcon,
  Settings as SettingsIcon,
  CalendarMonth as CalendarIcon,
  Person as UserIcon,
} from "@mui/icons-material"; // メニューに使うアイコンを読み込みます
import { useUser } from "../contexts/UserContext"; // ユーザー情報（誰がログインしているか）を取得します

// サイドバー（メニュー）の横幅を定義します。
const drawerWidth = 260;

// アプリ全体の「共通の枠組み」を作るコンポーネントです。
export default function Layout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate(); // プログラムからページを移動させるための道具
  const location = useLocation(); // 今どのページにいるかの情報
  const { users, activeUserId, setActiveUserId } = useUser(); // ユーザー一覧と、現在選択中のユーザー情報

  // メニューに並べる項目（名前、アイコン、移動先）を定義します。
  const menuItems = [
    { text: "ダッシュボード", icon: <DashboardIcon />, path: "/" },
    { text: "カレンダー", icon: <CalendarIcon />, path: "/calendar" },
    { text: "明細管理", icon: <ListIcon />, path: "/transactions" },
    { text: "CSVインポート", icon: <ImportIcon />, path: "/import" },
    { text: "設定", icon: <SettingsIcon />, path: "/settings" },
  ];

  return (
    // Boxはレイアウトを整えるための万能な箱です。
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
      <CssBaseline />

      {/* 1. 上部のバー (AppBar) */}
      <AppBar position="fixed" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}>
        <Toolbar>
          {/* ロゴ。太字でモダンな印象にします。 */}
          <Typography 
            variant="h6" 
            noWrap 
            component="div" 
            sx={{ 
              fontWeight: 800, 
              color: "primary.main",
              letterSpacing: "-0.03em" 
            }}
          >
            KAKEIBO
          </Typography>
        </Toolbar>
      </AppBar>

      {/* 2. サイドメニュー (Drawer) */}
      <Drawer
        variant="permanent"
        sx={{
          width: drawerWidth,
          flexShrink: 0,
          [`& .MuiDrawer-paper`]: { 
            width: drawerWidth, 
            boxSizing: "border-box",
            bgcolor: "background.paper",
            borderRight: "1px solid #e5e7eb",
          },
        }}
      >
        {/* 上部のバーと重ならないようにスペースを空けます */}
        <Toolbar />

        <Box sx={{ overflow: "auto", p: 2 }}>
          {/* --- ユーザー切り替えエリア --- */}
          <Typography variant="overline" sx={{ px: 2, mb: 1, display: "block", color: "text.secondary", fontWeight: 700 }}>
            User Account
          </Typography>
          <FormControl fullWidth size="small" sx={{ mb: 3, px: 1 }}>
            <Select
              value={activeUserId || ""}
              onChange={(e) => setActiveUserId(e.target.value as number)}
              // ユーザーアイコンを表示
              startAdornment={<UserIcon sx={{ mr: 1, color: "primary.main", fontSize: 20 }} />}
              sx={{ 
                borderRadius: 2,
                bgcolor: alpha("#10b981", 0.05), // 薄い緑色の背景
                "& .MuiOutlinedInput-notchedOutline": { border: "none" } // 枠線を消してスッキリ見せます
              }}
            >
              {/* 登録されているユーザーをリスト表示 */}
              {users.map((u) => (
                <MenuItem key={u.id} value={u.id}>
                  {u.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          
          {/* --- メインメニューエリア --- */}
          <Typography variant="overline" sx={{ px: 2, mb: 1, display: "block", color: "text.secondary", fontWeight: 700 }}>
            Main Menu
          </Typography>
          <List sx={{ px: 1 }}>
            {menuItems.map((item) => {
              // 今いるページ（パス）と一致するかどうかを判定します
              const isActive = location.pathname === item.path;
              return (
                <ListItem key={item.text} disablePadding sx={{ mb: 0.5 }}>
                  <ListItemButton 
                    onClick={() => navigate(item.path)} // クリックで移動
                    sx={{
                      borderRadius: 3,
                      // アクティブな場合は緑色の背景に、そうでない場合は透明にします
                      bgcolor: isActive ? alpha("#10b981", 0.1) : "transparent",
                      color: isActive ? "primary.main" : "text.secondary",
                      "&:hover": {
                        bgcolor: isActive ? alpha("#10b981", 0.15) : alpha("#000", 0.04),
                      },
                      transition: "all 0.2s ease-in-out", // アニメーションを滑らかにします
                    }}
                  >
                    <ListItemIcon sx={{ 
                      color: isActive ? "primary.main" : "text.secondary",
                      minWidth: 40,
                    }}>
                      {item.icon}
                    </ListItemIcon>
                    <ListItemText 
                      primary={
                        <Typography 
                          variant="body2" 
                          sx={{ 
                            fontWeight: isActive ? 700 : 500, // アクティブな場合は太字に
                            fontSize: "0.95rem"
                          }}
                        >
                          {item.text}
                        </Typography>
                      } 
                    />
                  </ListItemButton>
                </ListItem>
              );
            })}
          </List>
        </Box>
      </Drawer>

      {/* 3. メインコンテンツ表示エリア */}
      <Box component="main" sx={{ flexGrow: 1, p: 4 }}>
        {/* 上部のバーと重ならないようにスペースを空けます */}
        <Toolbar />
        {/* childrenの中に、各ページ（Dashboard, CalendarViewなど）の内容が表示されます */}
        {children}
      </Box>
    </Box>
  );
}
