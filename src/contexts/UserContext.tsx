import React, { createContext, useContext, useState, useEffect } from "react";
// Tauriを通じてRust側のプログラムを呼び出すための道具です。
import { invoke } from "@tauri-apps/api/core";

// ユーザー1人分のデータの形を定義します。
interface User {
  id: number;     // 識別番号
  name: string;   // 名前（自分、パートナーなど）
}

// 他のコンポーネント（画面パーツ）から利用できる「ユーザー情報の詰め合わせ」を定義します。
interface UserContextType {
  users: User[];                          // 全ユーザーのリスト
  activeUserId: number | null;            // 現在選択されているユーザーのID
  setActiveUserId: (id: number) => void;  // 現在のユーザーを切り替える関数
  refreshUsers: () => Promise<void>;      // ユーザー一覧を最新に更新する関数
}

// 共通データ（コンテキスト）の入れ物を新しく作成します。
const UserContext = createContext<UserContextType | undefined>(undefined);

// アプリ全体を包み込み、ユーザー情報を提供する「プロバイダー（供給者）」コンポーネントです。
export function UserProvider({ children }: { children: React.ReactNode }) {
  // 1. 状態の管理（ユーザー一覧と、現在選択中のユーザーID）
  const [users, setUsers] = useState<User[]>([]);
  const [activeUserId, setActiveUserId] = useState<number | null>(null);

  // 2. データベースからユーザー一覧を取得する関数
  const refreshUsers = async () => {
    try {
      // Rust側の「get_users」機能を呼び出してデータを取ってきます。
      const data = await invoke<User[]>("get_users");
      setUsers(data);
      
      // まだユーザーが選ばれていない場合、最初のユーザーを自動的に選択状態にします。
      if (data.length > 0 && !activeUserId) {
        setActiveUserId(data[0].id);
      }
    } catch (e) {
      console.error("ユーザー一覧の取得に失敗しました", e);
    }
  };

  // 3. 画面が表示された時に一度だけ、最新のユーザー一覧を読み込みます。
  useEffect(() => {
    refreshUsers();
  }, []);

  return (
    // 4. 下位のコンポーネントへ、管理しているデータと関数をまとめて渡します。
    <UserContext.Provider value={{ users, activeUserId, setActiveUserId, refreshUsers }}>
      {children}
    </UserContext.Provider>
  );
}

// 他のファイルから、簡単にユーザー情報を呼び出すための「カスタムフック」です。
export function useUser() {
  const context = useContext(UserContext);
  // UserProviderの外側（囲まれていない場所）で使おうとしたらエラーを出します。
  if (context === undefined) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
}
