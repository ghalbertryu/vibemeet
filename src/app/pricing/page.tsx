import { Suspense } from "react";
import { PricingView } from "@/components/PricingView";

export default function PricingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
          載入訂閱方案中...
        </div>
      }
    >
      <PricingView />
    </Suspense>
  );
}
