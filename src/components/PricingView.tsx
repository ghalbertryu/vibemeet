"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  ExternalLink,
  Loader2,
  Sparkles,
} from "lucide-react";
import { AuthControls } from "@/components/AuthControls";
import { useAuth } from "@/components/AuthProvider";
import {
  createCheckoutSessionApi,
  createCustomerPortalApi,
  getBillingStatusApi,
  type BillingStatusResponse,
} from "@/lib/billing-api";

export function PricingView() {
  const searchParams = useSearchParams();
  const checkoutState = searchParams.get("checkout");
  const sessionId = searchParams.get("session_id");

  const { user, loading: authLoading, signInWithGoogle } = useAuth();
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [statusState, setStatusState] = useState<{
    uid: string | null;
    data: BillingStatusResponse | null;
  }>({ uid: null, data: null });
  const [submitting, setSubmitting] = useState(false);
  const [openingPortal, setOpeningPortal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const uid = user.uid;

    getBillingStatusApi(user)
      .then((res) => {
        if (!cancelled) setStatusState({ uid, data: res });
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("[PricingView] getBillingStatusApi failed:", err);
          setStatusState({ uid, data: null });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, checkoutState]);

  const status = user && statusState.uid === user.uid ? statusState.data : null;
  const loadingStatus = Boolean(user) && statusState.uid !== user?.uid;

  const handleCheckout = async (cycle: "monthly" | "yearly") => {
    setError(null);
    if (!user) {
      await signInWithGoogle();
      return;
    }

    setSubmitting(true);
    try {
      const { url } = await createCheckoutSessionApi(user, cycle);
      window.location.href = url;
    } catch (err) {
      console.error("[PricingView] Checkout error:", err);
      setError(
        err instanceof Error ? err.message : "無法建立結帳頁面，請稍後再試。",
      );
      setSubmitting(false);
    }
  };

  const handleOpenPortal = async () => {
    if (!user) return;
    setError(null);
    setOpeningPortal(true);
    try {
      const { url } = await createCustomerPortalApi(user);
      window.location.href = url;
    } catch (err) {
      console.error("[PricingView] Portal error:", err);
      setError(
        err instanceof Error ? err.message : "無法開啟訂閱管理頁面，請稍後再試。",
      );
      setOpeningPortal(false);
    }
  };

  const isPro = Boolean(status?.isPro);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg text-sm font-medium text-slate-700 transition hover:text-indigo-600 dark:text-slate-200 dark:hover:text-indigo-400"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            返回 VibeMeet 工作台
          </Link>

          <AuthControls />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
            Recur 台灣訂閱金流整合
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            選擇適合您的 VibeMeet 方案
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-400">
            升級 Pro 方案解鎖完整會議逐字稿、AI 摘要、雲端歷史保存與無限專案同步。
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="mt-6 inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setBillingCycle("monthly")}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                billingCycle === "monthly"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              月費 NT$100 / 月
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("yearly")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                billingCycle === "yearly"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              }`}
            >
              <span>年費 NT$1,000 / 年</span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                省 NT$200
              </span>
            </button>
          </div>
        </div>

        {/* Checkout Result Banners */}
        {checkoutState === "success" && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">付款成功！歡迎加入 VibeMeet Pro</p>
              <p className="mt-0.5 text-xs opacity-90">
                您的訂閱權益已啟用。
                {sessionId && (
                  <span className="ml-1 font-mono">（Session: {sessionId}）</span>
                )}
              </p>
            </div>
          </div>
        )}

        {checkoutState === "cancelled" && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">已取消結帳流程</p>
              <p className="mt-0.5 text-xs opacity-90">
                本次未進行任何扣款，您隨時可以再次選擇方案訂閱。
              </p>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">操作失敗</p>
              <p className="mt-0.5 text-xs">{error}</p>
            </div>
          </div>
        )}

        {/* Plan Cards */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Free Tier */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
            <div>
              <h2 className="text-lg font-semibold">Free 體驗方案</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                適合個人體驗與短會議測試
              </p>
              <div className="mt-5 flex items-baseline gap-1">
                <span className="text-3xl font-bold">NT$0</span>
                <span className="text-xs text-slate-500">/ 永久免費</span>
              </div>

              <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  基本會議錄音上傳與轉錄
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  Google Gemini 會議摘要與待辦事項
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                  Markdown 筆記一鍵匯出
                </li>
              </ul>
            </div>

            <Link
              href="/"
              className="mt-8 inline-flex w-full items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {isPro ? "返回工作台" : "目前方案"}
            </Link>
          </div>

          {/* Pro Tier */}
          <div className="relative flex flex-col justify-between rounded-2xl border-2 border-indigo-500 bg-white p-6 shadow-sm dark:border-indigo-400 dark:bg-slate-900 sm:p-8">
            <span className="absolute -top-3 right-6 inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-0.5 text-xs font-semibold text-white">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              推薦方案
            </span>

            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-indigo-700 dark:text-indigo-300">
                  VibeMeet Pro
                </h2>
                {isPro && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    使用中（{status?.activeCycle === "yearly" ? "年費" : "月費"}）
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                完整解放跨裝置雲端會議管理與進階分析
              </p>

              <div className="mt-5 flex items-baseline gap-1.5">
                <span className="text-3xl font-bold">
                  {billingCycle === "monthly" ? "NT$100" : "NT$1,000"}
                </span>
                <span className="text-xs text-slate-500">
                  / {billingCycle === "monthly" ? "月" : "年（相當於 NT$83/月）"}
                </span>
              </div>

              <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                  支援超長會議錄音與最多 32 位語者分離
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                  雲端 Firestore 跨裝置歷史紀錄保存
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                  AI 講者人名自動推斷與無限次重新摘要
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                  優先處理與專屬客戶訂閱管理中心
                </li>
              </ul>
            </div>

            <div className="mt-8 space-y-2.5">
              {loadingStatus || authLoading ? (
                <button
                  type="button"
                  disabled
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white opacity-60"
                >
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  檢查訂閱狀態中...
                </button>
              ) : isPro ? (
                <button
                  type="button"
                  onClick={handleOpenPortal}
                  disabled={openingPortal}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                >
                  {openingPortal ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  )}
                  管理我的 Pro 訂閱
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleCheckout(billingCycle)}
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      正在前往 Recur 結帳頁面...
                    </>
                  ) : !user ? (
                    <>
                      <CreditCard className="h-4 w-4" aria-hidden="true" />
                      先登入 Google 帳號並訂閱
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-4 w-4" aria-hidden="true" />
                      立即訂閱（{billingCycle === "monthly" ? "NT$100/月" : "NT$1,000/年"}）
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sandbox Testing Info */}
        <div className="rounded-2xl border border-slate-200 bg-slate-100/70 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
          <p className="font-semibold text-slate-800 dark:text-slate-200">
            Recur Sandbox 測試卡號提示
          </p>
          <p className="mt-1 leading-relaxed">
            目前為沙盒測試環境，前往結帳頁時可使用測試卡號：
            <code className="mx-1 rounded bg-white px-1.5 py-0.5 font-mono text-slate-900 dark:bg-slate-800 dark:text-slate-100">
              4147-6310-0000-0001
            </code>
            （VISA）或
            <code className="mx-1 rounded bg-white px-1.5 py-0.5 font-mono text-slate-900 dark:bg-slate-800 dark:text-slate-100">
              3560-5110-0000-0001
            </code>
            （JCB），效期填任意未來日期、安全碼填任意 3 碼即可完成授權測試。
          </p>
        </div>
      </main>
    </div>
  );
}
