"use client";

import { Clock, FileAudio, ListTodo } from "lucide-react";
import type { MeetingSummaryItem } from "@/lib/types";

interface DashboardStatsProps {
  records: MeetingSummaryItem[];
  isCloudSynced: boolean;
}

function formatTotalDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe === 0) return "0 分鐘";
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs} 小時 ${mins} 分`;
  }
  if (mins > 0) {
    return secs > 0 ? `${mins} 分 ${secs} 秒` : `${mins} 分鐘`;
  }
  return `${secs} 秒`;
}

export function DashboardStats({ records, isCloudSynced }: DashboardStatsProps) {
  const totalMeetings = records.length;

  let totalActions = 0;
  let completedActions = 0;
  let totalDurationSecs = 0;

  for (const record of records) {
    totalActions += record.analysis.actionItems.length;
    completedActions += record.analysis.actionItems.filter(
      (item) => item.completed,
    ).length;
    if (typeof record.durationSecs === "number") {
      totalDurationSecs += record.durationSecs;
    }
  }

  const pendingActions = totalActions - completedActions;

  return (
    <section
      aria-label="會議數據總覽"
      className="grid grid-cols-1 gap-4 sm:grid-cols-3"
    >
      {/* Total Meetings */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            會議總數
          </p>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <FileAudio className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {totalMeetings}
          </span>
          <span className="text-sm text-slate-500 dark:text-slate-400">場</span>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {totalMeetings > 0
            ? isCloudSynced
              ? "已加密隔離並雲端同步至您的 Firestore"
              : "目前保存在本機瀏覽器（登入可雲端同步）"
            : isCloudSynced
              ? "上傳錄音即可自動儲存至您的雲端空間"
              : "上傳錄音即可建立第一筆紀錄"}
        </p>
      </div>

      {/* Action Items */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            待處理事項
          </p>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
            <ListTodo className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {pendingActions}
          </span>
          <span className="text-sm text-slate-500 dark:text-slate-400">項</span>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          已完成 {completedActions} / 共 {totalActions} 項待辦
        </p>
      </div>

      {/* Total Duration */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            累計轉錄時長
          </p>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
            {formatTotalDuration(totalDurationSecs)}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          ElevenLabs Scribe 語者分離轉錄
        </p>
      </div>
    </section>
  );
}
