"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  ChevronRight,
  Clock,
  Cloud,
  FolderOpen,
  HardDrive,
  ListChecks,
  Loader2,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { formatTimestamp } from "@/lib/transcript";
import type { MeetingSummaryItem } from "@/lib/types";

interface RecentMeetingsPanelProps {
  records: MeetingSummaryItem[];
  isCloudSynced: boolean;
  isLoadingList?: boolean;
  openingRecordId?: string | null;
  onSelectRecord: (record: MeetingSummaryItem) => void;
  onDeleteRecord: (id: string) => void;
}

function formatRecordDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    return new Intl.DateTimeFormat("zh-TW", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return isoString;
  }
}

export function RecentMeetingsPanel({
  records,
  isCloudSynced,
  isLoadingList = false,
  openingRecordId = null,
  onSelectRecord,
  onDeleteRecord,
}: RecentMeetingsPanelProps) {
  const [query, setQuery] = useState("");

  const filteredRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.analysis.title.toLowerCase().includes(q) ||
        r.analysis.summary.toLowerCase().includes(q) ||
        (r.fileName?.toLowerCase().includes(q) ?? false),
    );
  }, [records, query]);

  return (
    <section
      aria-labelledby="recent-meetings-title"
      className="flex h-full flex-col rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="border-b border-slate-200/80 p-5 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2
              id="recent-meetings-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              最近的會議記錄
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              點擊任一紀錄即可重新檢視逐字稿與待辦清單
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                isCloudSynced
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {isCloudSynced ? (
                <>
                  <Cloud className="h-3 w-3" aria-hidden="true" />
                  雲端
                </>
              ) : (
                <>
                  <HardDrive className="h-3 w-3" aria-hidden="true" />
                  本機
                </>
              )}
            </span>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {records.length}
            </span>
          </div>
        </div>

        {records.length > 0 && (
          <div className="relative mt-3.5">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="recent-meetings-search" className="sr-only">
              搜尋會議記錄
            </label>
            <input
              id="recent-meetings-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋會議標題或摘要..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-2 focus:outline-indigo-500/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:focus:bg-slate-800"
            />
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {isLoadingList ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-500" aria-hidden="true" />
            <span>正在載入您的雲端會議紀錄...</span>
          </div>
        ) : records.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
              <FolderOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">
              尚無會議記錄
            </p>
            <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              在左側上傳會議錄音檔，或點擊「載入範例會議」體驗 AI 摘要與待辦整理。
            </p>
          </div>
        ) : filteredRecords.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            找不到符合「{query}」的會議記錄。
          </p>
        ) : (
          <ul className="space-y-2">
            {filteredRecords.map((record) => {
              const speakerCount = record.speakerCount;
              const totalTasks = record.analysis.actionItems.length;
              const doneTasks = record.analysis.actionItems.filter(
                (i) => i.completed,
              ).length;
              const isOpening = openingRecordId === record.id;

              return (
                <li
                  key={record.id}
                  className="group flex items-stretch gap-1 rounded-xl border border-slate-200/80 bg-slate-50/50 transition hover:border-indigo-300 hover:bg-indigo-50/30 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-indigo-800 dark:hover:bg-indigo-950/20"
                >
                  <button
                    type="button"
                    disabled={isOpening}
                    onClick={() => onSelectRecord(record)}
                    className="flex min-w-0 flex-1 flex-col items-start p-3.5 text-left focus-visible:rounded-xl focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-60"
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-300">
                        {record.analysis.title}
                      </span>
                      {isOpening ? (
                        <Loader2
                          className="h-4 w-4 shrink-0 animate-spin text-indigo-500"
                          aria-hidden="true"
                        />
                      ) : (
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-500"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    {record.analysis.summary && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {record.analysis.summary}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3" aria-hidden="true" />
                        {formatRecordDate(record.createdAt)}
                      </span>
                      {typeof record.durationSecs === "number" && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatTimestamp(record.durationSecs)}
                        </span>
                      )}
                      {speakerCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" aria-hidden="true" />
                          {speakerCount} 人
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400">
                        <ListChecks className="h-3 w-3" aria-hidden="true" />
                        待辦 {doneTasks}/{totalTasks}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-start p-2">
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(record.id)}
                      aria-label={`刪除「${record.analysis.title}」`}
                      title="刪除此筆紀錄"
                      className="rounded-lg p-1.5 text-slate-400 opacity-70 transition hover:bg-rose-50 hover:text-rose-600 hover:opacity-100 focus-visible:opacity-100 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
