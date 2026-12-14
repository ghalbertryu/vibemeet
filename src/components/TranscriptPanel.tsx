"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Pencil, Search, UserCheck } from "lucide-react";
import { formatTimestamp } from "@/lib/transcript";
import type { Utterance } from "@/lib/types";

interface TranscriptPanelProps {
  utterances: Utterance[];
  speakerMap: Record<string, string>;
  activeTime: number;
  hasAudio: boolean;
  onSeekAudio: (seconds: number) => void;
  onRenameSpeaker: (speakerId: string, newName: string) => void;
}

const SPEAKER_BADGE_STYLES = [
  "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-800",
  "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-800",
  "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-800",
  "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-800",
  "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-950/70 dark:text-cyan-200 dark:border-cyan-800",
  "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/70 dark:text-purple-200 dark:border-purple-800",
];

export function TranscriptPanel({
  utterances,
  speakerMap,
  activeTime,
  hasAudio,
  onSeekAudio,
  onRenameSpeaker,
}: TranscriptPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingSpeakerId, setEditingSpeakerId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [copied, setCopied] = useState(false);

  const uniqueSpeakers = useMemo(() => {
    const seen = new Map<string, string>();
    for (const u of utterances) {
      if (!seen.has(u.speakerId)) {
        seen.set(u.speakerId, speakerMap[u.speakerId] || u.speakerLabel);
      }
    }
    return Array.from(seen.entries());
  }, [utterances, speakerMap]);

  const speakerStyleMap = useMemo(() => {
    const map: Record<string, string> = {};
    uniqueSpeakers.forEach(([id], idx) => {
      map[id] = SPEAKER_BADGE_STYLES[idx % SPEAKER_BADGE_STYLES.length];
    });
    return map;
  }, [uniqueSpeakers]);

  const filteredUtterances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return utterances;
    return utterances.filter((u) => {
      const label = (speakerMap[u.speakerId] || u.speakerLabel).toLowerCase();
      return u.text.toLowerCase().includes(q) || label.includes(q);
    });
  }, [utterances, searchQuery, speakerMap]);

  const handleCopyTranscript = async () => {
    const formatted = utterances
      .map((u) => {
        const label = speakerMap[u.speakerId] || u.speakerLabel;
        return `[${formatTimestamp(u.start)}] ${label}：${u.text}`;
      })
      .join("\n");
    await navigator.clipboard.writeText(formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const commitRename = () => {
    if (editingSpeakerId && draftName.trim()) {
      onRenameSpeaker(editingSpeakerId, draftName.trim());
    }
    setEditingSpeakerId(null);
    setDraftName("");
  };

  return (
    <section
      aria-labelledby="transcript-panel-title"
      className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="border-b border-slate-200 p-5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="transcript-panel-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              會議逐字稿
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              共 {utterances.length} 段對話 · 點擊講者標籤可批次改名
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyTranscript}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                已複製逐字稿
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                複製逐字稿
              </>
            )}
          </button>
        </div>

        {/* Speaker chips with inline rename */}
        {uniqueSpeakers.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {uniqueSpeakers.map(([speakerId, label]) => {
              const badgeClass =
                speakerStyleMap[speakerId] || SPEAKER_BADGE_STYLES[0];
              if (editingSpeakerId === speakerId) {
                return (
                  <form
                    key={speakerId}
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename();
                    }}
                    className="inline-flex items-center gap-1"
                  >
                    <label htmlFor={`rename-${speakerId}`} className="sr-only">
                      修改講者名稱
                    </label>
                    <input
                      id={`rename-${speakerId}`}
                      type="text"
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={commitRename}
                      className="w-28 rounded-md border border-indigo-400 bg-white px-2 py-0.5 text-xs text-slate-900 focus:outline-none dark:bg-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      aria-label="確認改名"
                      className="rounded bg-indigo-600 p-1 text-white hover:bg-indigo-700"
                    >
                      <UserCheck className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </form>
                );
              }

              return (
                <button
                  key={speakerId}
                  type="button"
                  onClick={() => {
                    setEditingSpeakerId(speakerId);
                    setDraftName(label);
                  }}
                  title="點擊更改講者名稱"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:opacity-85 ${badgeClass}`}
                >
                  <span>{label}</span>
                  <Pencil className="h-3 w-3 opacity-70" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}

        {/* Search input */}
        <div className="relative mt-4">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="transcript-search" className="sr-only">
            搜尋逐字稿關鍵字
          </label>
          <input
            id="transcript-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜尋逐字稿關鍵字或講者名稱..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-2 focus:outline-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
          />
        </div>
      </div>

      {/* Utterance list */}
      <div className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto p-2 dark:divide-slate-800/80">
        {filteredUtterances.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            找不到符合的逐字稿內容。
          </p>
        ) : (
          filteredUtterances.map((utterance) => {
            const label =
              speakerMap[utterance.speakerId] || utterance.speakerLabel;
            const badgeClass =
              speakerStyleMap[utterance.speakerId] || SPEAKER_BADGE_STYLES[0];
            const isPlaying =
              hasAudio &&
              activeTime >= utterance.start &&
              activeTime <= utterance.end + 0.3;

            return (
              <article
                key={utterance.id}
                className={`rounded-xl p-3.5 transition ${
                  isPlaying
                    ? "bg-indigo-50/90 ring-1 ring-indigo-300 dark:bg-indigo-950/40 dark:ring-indigo-700"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                }`}
              >
                <div className="mb-1.5 flex items-center gap-2">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${badgeClass}`}
                  >
                    {label}
                  </span>
                  {hasAudio ? (
                    <button
                      type="button"
                      onClick={() => onSeekAudio(utterance.start)}
                      className="rounded px-1.5 py-0.5 font-mono text-xs text-slate-500 transition hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
                      title="跳轉至此時間點播放"
                    >
                      {formatTimestamp(utterance.start)}
                    </button>
                  ) : (
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {formatTimestamp(utterance.start)}
                    </span>
                  )}
                </div>
                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {utterance.text}
                </p>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
