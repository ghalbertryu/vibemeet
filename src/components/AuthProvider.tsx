"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { FirebaseError } from "firebase/app";
import {
  getFirebaseAuth,
  googleProvider,
  isFirebaseConfigured,
} from "@/lib/firebase";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapFirebaseAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/popup-closed-by-user":
        return "已取消 Google 登入視窗。";
      case "auth/popup-blocked":
        return "瀏覽器封鎖了登入彈跳視窗，請允許彈出視窗後再試一次。";
      case "auth/unauthorized-domain":
        return "目前網域尚未加入 Firebase 授權網域（Authorized domains），請至 Firebase Console 確認包含 localhost。";
      case "auth/network-request-failed":
        return "網路連線異常，請確認網路狀態後再試一次。";
      default:
        return `登入失敗（${error.code}）：${error.message}`;
    }
  }
  return error instanceof Error ? error.message : "身分驗證發生未知錯誤。";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) return;

    const unsubscribe = onAuthStateChanged(
      auth,
      (nextUser) => {
        setUser(nextUser);
        setLoading(false);
      },
      (err) => {
        console.error("[AuthProvider] onAuthStateChanged error:", err);
        setAuthError(mapFirebaseAuthError(err));
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthError("尚未設定 Firebase 環境變數，請檢查 .env.local 後重啟伺服器。");
      return;
    }

    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("[AuthProvider] signInWithGoogle error:", error);
      setAuthError(mapFirebaseAuthError(error));
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;

    setAuthError(null);
    try {
      await signOut(auth);
    } catch (error) {
      console.error("[AuthProvider] signOut error:", error);
      setAuthError(mapFirebaseAuthError(error));
    }
  }, []);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isSigningIn,
      authError,
      isConfigured: isFirebaseConfigured,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
    }),
    [
      user,
      loading,
      isSigningIn,
      authError,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
