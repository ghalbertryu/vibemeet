"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ClipboardList,
  ListChecks,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import type { ActionPriority, MeetingAnalysis } from "@/lib/types";

interface SummaryPanelProps {
  analysis: MeetingAnalysis;
  speakerMap: Record<string, string>;
  isRegenerating: boolean;
  onToggleActionItem: (id: string) => void;
  onAddActionItem: (task: string, owner: string, dueDate: string | null) => void;
  onRegenerate: () => void;
}

const PRIORITY_LABELS: Record<ActionPriority, { label: string; className: string }> = {
  high: {
    label: "高優先",
    className:
      "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200",
  },
  medium: {
    label: "中優先",
    className:
      "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200",
  },
  low: {
    label: "低優先",
    className:
      "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};

export function SummaryPanel({
  analysis,
  speakerMap,
  isRegenerating,
  onToggleActionItem,
  onAddActionItem,
  onRegenerate,
}: SummaryPanelProps) {
  const [newTask, setNewTask] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [newDue, setNewDue] = useState("");

  const completedCount = analysis.actionItems.filter((item) => item.completed).length;

  const handleAddSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!newTask.trim()) return;
    onAddActionItem(
      newTask.trim(),
      newOwner.trim() || "待確認",
      newDue.trim() || null,
    );
    setNewTask("");
    setNewOwner("");
    setNewDue("");
  };

  return (
    <section
      aria-labelledby="summary-panel-title"
      className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Google Gemini AI 會議紀要
          </div>
          <h2
            id="summary-panel-title"
            className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100"
          >
            {analysis.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onRegenerate}
          disabled={isRegenerating}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRegenerating ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {isRegenerating ? "重新整理中..." : "重新生成摘要"}
        </button>
      </div>

      {/* Summary */}
      <div>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <ClipboardList className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          會議摘要
        </h3>
        <p className="rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
          {analysis.summary}
        </p>
      </div>

      {/* Key Points */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          討論重點
        </h3>
        <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
          {analysis.keyPoints.map((point, index) => (
            <li key={index} className="flex items-start gap-2.5">
              <span
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500"
                aria-hidden="true"
              />
              <span className="leading-relaxed">{point}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Decisions */}
      {analysis.decisions.length > 0 && (
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            決議事項
          </h3>
          <ul className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 text-sm text-slate-800 dark:border-emerald-900/60 dark:bg-emerald-950/20 dark:text-slate-200">
            {analysis.decisions.map((decision, index) => (
              <li key={index} className="flex items-start gap-2">
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  ✓
                </span>
                <span className="leading-relaxed">{decision}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Action Items */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <ListChecks className="h-4 w-4 text-indigo-500" aria-hidden="true" />
            待辦事項
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            已完成 {completedCount} / {analysis.actionItems.length}
          </span>
        </div>

        <div className="space-y-2.5">
          {analysis.actionItems.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              本次會議未偵測到明確待辦事項，您可於下方手動新增。
            </p>
          ) : (
            analysis.actionItems.map((item) => {
              const priority = PRIORITY_LABELS[item.priority];
              const resolvedOwner = speakerMap[item.owner] || item.owner;

              return (
                <label
                  key={item.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                    item.completed
                      ? "border-slate-200 bg-slate-50/70 opacity-70 dark:border-slate-800 dark:bg-slate-800/40"
                      : "border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800/70 dark:hover:border-indigo-700"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.completed}
                    onChange={() => onToggleActionItem(item.id)}
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        item.completed
                          ? "line-through text-slate-500 dark:text-slate-400"
                          : "text-slate-900 dark:text-slate-100"
                      }`}
                    >
                      {item.task}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                        負責人：{resolvedOwner}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 font-medium ${priority.className}`}
                      >
                        {priority.label}
                      </span>
                      {item.dueDate && (
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          期限：{item.dueDate}
                        </span>
                      )}
                    </div>
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Add action item */}
        <form
          onSubmit={handleAddSubmit}
          className="mt-3 flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40 sm:flex-row"
        >
          <label htmlFor="new-task-input" className="sr-only">
            新增待辦事項
          </label>
          <input
            id="new-task-input"
            type="text"
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            placeholder="手動新增待辦事項..."
            className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <label htmlFor="new-owner-input" className="sr-only">
            負責人
          </label>
          <input
            id="new-owner-input"
            type="text"
            value={newOwner}
            onChange={(e) => setNewOwner(e.target.value)}
            placeholder="負責人"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:w-24"
          />
          <label htmlFor="new-due-input" className="sr-only">
            期限
          </label>
          <input
            id="new-due-input"
            type="text"
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            placeholder="期限"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:w-24"
          />
          <button
            type="submit"
            disabled={!newTask.trim()}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            新增
          </button>
        </form>
      </div>
    </section>
  );
}
