"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Download,
  FileText,
  Mic,
  Moon,
  Sun,
  X,
} from "lucide-react";
import { AudioUploadCard } from "@/components/AudioUploadCard";
import { AuthControls } from "@/components/AuthControls";
import { useAuth } from "@/components/AuthProvider";
import { DashboardStats } from "@/components/DashboardStats";
import { RecentMeetingsPanel } from "@/components/RecentMeetingsPanel";
import { SummaryPanel } from "@/components/SummaryPanel";
import { TranscriptPanel } from "@/components/TranscriptPanel";
import {
  deleteMeetingRecord,
  getRecordsServerSnapshot,
  getRecordsSnapshot,
  saveMeetingRecord,
  subscribeRecords,
  updateMeetingRecord,
} from "@/lib/storage";
import {
  buildMarkdownReport,
  formatTimestamp,
  SAMPLE_MEETING_UTTERANCES,
} from "@/lib/transcript";
import type {
  HealthStatus,
  MeetingAnalysis,
  MeetingRecord,
  TranscribeResponse,
  Utterance,
} from "@/lib/types";

type PipelineStage = "idle" | "transcribing" | "summarizing" | "done" | "error";

const THEME_STORAGE_KEY = "vibemeet-theme";
const THEME_CHANGE_EVENT = "vibemeet-theme-change";

function subscribeTheme(callback: () => void) {
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getThemeSnapshot(): "light" | "dark" {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function getThemeServerSnapshot(): "light" | "dark" {
  return "light";
}

async function parseApiResponse<T>(res: Response, endpoint: string): Promise<T> {
  const rawText = await res.text();
  let parsed: (T & { error?: string }) | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as T & { error?: string };
    } catch (parseErr) {
      console.error(`[${endpoint}] Non-JSON response (HTTP ${res.status}):`, {
        status: res.status,
        rawText,
        parseErr,
      });
      throw new Error(`伺服器回傳非 JSON 格式（HTTP ${res.status}）`);
    }
  }

  if (!res.ok) {
    console.error(`[${endpoint}] Request failed (HTTP ${res.status}):`, parsed ?? rawText);
    throw new Error(parsed?.error || `請求失敗（HTTP ${res.status}）`);
  }

  if (!parsed) {
    console.error(`[${endpoint}] Empty response body (HTTP ${res.status})`);
    throw new Error(`伺服器回傳空白內容（HTTP ${res.status}）`);
  }

  return parsed;
}

function computeInitialSpeakerMap(
  utterances: Utterance[],
  elevenLabsNames: Record<string, string>,
  geminiAnalysis: MeetingAnalysis,
): Record<string, string> {
  const nextMap: Record<string, string> = {};
  for (const u of utterances) {
    if (!nextMap[u.speakerId]) {
      nextMap[u.speakerId] = elevenLabsNames[u.speakerId] || u.speakerLabel;
    }
  }
  for (const alias of geminiAnalysis.speakerAliases) {
    if (alias.speakerId && alias.suggestedName && !elevenLabsNames[alias.speakerId]) {
      nextMap[alias.speakerId] = alias.suggestedName;
    }
  }
  return nextMap;
}

export function MeetingWorkspace() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [languageCode, setLanguageCode] = useState("auto");
  const [numSpeakers, setNumSpeakers] = useState("");
  const [meetingContext, setMeetingContext] = useState("");

  const [stage, setStage] = useState<PipelineStage>("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [transcriptData, setTranscriptData] = useState<TranscribeResponse | null>(
    null,
  );
  const [analysis, setAnalysis] = useState<MeetingAnalysis | null>(null);
  const [speakerMap, setSpeakerMap] = useState<Record<string, string>>({});
  const [isRegenerating, setIsRegenerating] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const [activeTime, setActiveTime] = useState(0);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const { user, authError, clearAuthError } = useAuth();

  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getThemeServerSnapshot,
  );
  const records = useSyncExternalStore(
    subscribeRecords,
    getRecordsSnapshot,
    getRecordsServerSnapshot,
  );

  const handleToggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  };

  useEffect(() => {
    fetch("/api/health")
      .then((res) => parseApiResponse<HealthStatus>(res, "/api/health"))
      .then((data) => setHealth(data))
      .catch((err) => {
        console.error("[MeetingWorkspace] /api/health failed:", err);
        setHealth(null);
      });
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const handleFileSelect = (file: File | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setSelectedFile(file);
    if (file) {
      const nextUrl = URL.createObjectURL(file);
      previewUrlRef.current = nextUrl;
      setAudioPreviewUrl(nextUrl);
    } else {
      setAudioPreviewUrl(null);
    }
  };

  const callSummarizeApi = async (
    utterances: Utterance[],
    fullText: string,
    currentMap: Record<string, string>,
  ): Promise<MeetingAnalysis> => {
    const res = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        utterances,
        fullText,
        meetingContext,
        speakerMap: currentMap,
      }),
    });

    return parseApiResponse<MeetingAnalysis>(res, "/api/summarize");
  };

  const handleProcessAudio = async () => {
    if (!selectedFile) return;
    setErrorMessage(null);
    setStage("transcribing");
    setStatusMessage("步驟 1/2：正在上傳音檔並透過 ElevenLabs Scribe 轉錄逐字稿...");

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("languageCode", languageCode);
      if (numSpeakers) formData.append("numSpeakers", numSpeakers);

      const sttRes = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });

      const sttData = await parseApiResponse<TranscribeResponse>(
        sttRes,
        "/api/transcribe",
      );

      setTranscriptData(sttData);
      setStage("summarizing");
      setStatusMessage("步驟 2/2：正在使用 Google Gemini 整理會議摘要與待辦事項...");

      const geminiData = await callSummarizeApi(
        sttData.utterances,
        sttData.text,
        sttData.speakerNames,
      );

      const initialSpeakerMap = computeInitialSpeakerMap(
        sttData.utterances,
        sttData.speakerNames,
        geminiData,
      );

      const recordId = `meeting-${Date.now()}`;
      const record: MeetingRecord = {
        id: recordId,
        createdAt: new Date().toISOString(),
        fileName: selectedFile.name,
        durationSecs: sttData.audioDurationSecs ?? null,
        transcript: sttData,
        analysis: geminiData,
        speakerMap: initialSpeakerMap,
      };
      saveMeetingRecord(record);

      setActiveRecordId(recordId);
      setAnalysis(geminiData);
      setSpeakerMap(initialSpeakerMap);
      setStage("done");
      setStatusMessage("處理完成！已產出逐字稿、會議摘要與待辦事項。");
    } catch (error) {
      console.error("[MeetingWorkspace] handleProcessAudio error:", error);
      const message =
        error instanceof Error ? error.message : "處理過程發生未預期錯誤。";
      setErrorMessage(message);
      setStage("error");
      setStatusMessage("");
    }
  };

  const handleRunSample = async () => {
    setErrorMessage(null);
    handleFileSelect(null);
    const sampleTranscript: TranscribeResponse = {
      languageCode: "zh",
      languageProbability: 0.99,
      audioDurationSecs: 90,
      text: SAMPLE_MEETING_UTTERANCES.map((u) => u.text).join("\n"),
      utterances: SAMPLE_MEETING_UTTERANCES,
      speakerNames: {},
    };

    setTranscriptData(sampleTranscript);
    setStage("summarizing");
    setStatusMessage("正在使用 Google Gemini 分析範例會議逐字稿...");

    try {
      const geminiData = await callSummarizeApi(
        sampleTranscript.utterances,
        sampleTranscript.text,
        {},
      );
      const initialSpeakerMap = computeInitialSpeakerMap(
        sampleTranscript.utterances,
        {},
        geminiData,
      );

      const recordId = `meeting-${Date.now()}`;
      const record: MeetingRecord = {
        id: recordId,
        createdAt: new Date().toISOString(),
        fileName: "範例會議",
        durationSecs: sampleTranscript.audioDurationSecs ?? 90,
        transcript: sampleTranscript,
        analysis: geminiData,
        speakerMap: initialSpeakerMap,
      };
      saveMeetingRecord(record);

      setActiveRecordId(recordId);
      setAnalysis(geminiData);
      setSpeakerMap(initialSpeakerMap);
      setStage("done");
      setStatusMessage("範例會議摘要已完成！");
    } catch (error) {
      console.error("[MeetingWorkspace] handleRunSample error:", error);
      const message =
        error instanceof Error ? error.message : "呼叫 Gemini API 失敗。";
      setErrorMessage(message);
      setStage("error");
      setStatusMessage("");
    }
  };

  const handleSelectRecord = (record: MeetingRecord) => {
    handleFileSelect(null);
    setErrorMessage(null);
    setStatusMessage("");
    setActiveTime(0);
    setActiveRecordId(record.id);
    setTranscriptData(record.transcript);
    setAnalysis(record.analysis);
    setSpeakerMap(record.speakerMap);
    setStage("done");
  };

  const handleDeleteRecord = (id: string) => {
    deleteMeetingRecord(id);
    if (activeRecordId === id) {
      handleBackToDashboard();
    }
  };

  const handleRegenerateSummary = async () => {
    if (!transcriptData) return;
    setIsRegenerating(true);
    setErrorMessage(null);

    try {
      const geminiData = await callSummarizeApi(
        transcriptData.utterances,
        transcriptData.text,
        speakerMap,
      );
      setAnalysis(geminiData);
      if (activeRecordId) {
        updateMeetingRecord(activeRecordId, (rec) => ({
          ...rec,
          analysis: geminiData,
        }));
      }
    } catch (error) {
      console.error("[MeetingWorkspace] handleRegenerateSummary error:", error);
      const message =
        error instanceof Error ? error.message : "重新生成摘要失敗。";
      setErrorMessage(message);
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleRenameSpeaker = (speakerId: string, newName: string) => {
    const previousName = speakerMap[speakerId];
    const nextSpeakerMap = { ...speakerMap, [speakerId]: newName };
    setSpeakerMap(nextSpeakerMap);

    let nextAnalysis = analysis;
    if (analysis && previousName) {
      nextAnalysis = {
        ...analysis,
        actionItems: analysis.actionItems.map((item) =>
          item.owner === previousName || item.owner === speakerId
            ? { ...item, owner: newName }
            : item,
        ),
      };
      setAnalysis(nextAnalysis);
    }

    if (activeRecordId) {
      updateMeetingRecord(activeRecordId, (rec) => ({
        ...rec,
        speakerMap: nextSpeakerMap,
        ...(nextAnalysis ? { analysis: nextAnalysis } : {}),
      }));
    }
  };

  const handleSeekAudio = (seconds: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = seconds;
    el.play().catch((err) => {
      console.warn("[MeetingWorkspace] Audio play() failed:", err);
    });
  };

  const handleToggleActionItem = (id: string) => {
    if (!analysis) return;
    const nextAnalysis: MeetingAnalysis = {
      ...analysis,
      actionItems: analysis.actionItems.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item,
      ),
    };
    setAnalysis(nextAnalysis);
    if (activeRecordId) {
      updateMeetingRecord(activeRecordId, (rec) => ({
        ...rec,
        analysis: nextAnalysis,
      }));
    }
  };

  const handleAddActionItem = (
    task: string,
    owner: string,
    dueDate: string | null,
  ) => {
    if (!analysis) return;
    const nextAnalysis: MeetingAnalysis = {
      ...analysis,
      actionItems: [
        ...analysis.actionItems,
        {
          id: `manual-${Date.now()}`,
          task,
          owner,
          dueDate,
          priority: "medium",
          completed: false,
        },
      ],
    };
    setAnalysis(nextAnalysis);
    if (activeRecordId) {
      updateMeetingRecord(activeRecordId, (rec) => ({
        ...rec,
        analysis: nextAnalysis,
      }));
    }
  };

  const handleDownloadMarkdown = () => {
    if (!analysis || !transcriptData) return;
    const md = buildMarkdownReport(analysis, transcriptData.utterances, speakerMap);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${analysis.title || "meeting-notes"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = async () => {
    if (!analysis || !transcriptData) return;
    const md = buildMarkdownReport(analysis, transcriptData.utterances, speakerMap);
    await navigator.clipboard.writeText(md);
    setCopiedMarkdown(true);
    setTimeout(() => setCopiedMarkdown(false), 2000);
  };

  const handleBackToDashboard = () => {
    setStage("idle");
    setActiveRecordId(null);
    setTranscriptData(null);
    setAnalysis(null);
    setSpeakerMap({});
    setErrorMessage(null);
    setStatusMessage("");
    setActiveTime(0);
    handleFileSelect(null);
  };

  const isProcessing = stage === "transcribing" || stage === "summarizing";
  const progressValue =
    stage === "transcribing" ? undefined : stage === "summarizing" ? 72 : 100;
  const isDetailView = Boolean(analysis && transcriptData);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBackToDashboard}
              className="flex items-center gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                <Mic className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight sm:text-lg">
                  VibeMeet
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  AI 會議逐字稿與待辦事項工作台
                </p>
              </div>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === "dark" ? "切換為亮色主題" : "切換為深色主題"}
              title={theme === "dark" ? "切換為亮色主題" : "切換為深色主題"}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>亮色</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  <span>深色</span>
                </>
              )}
            </button>

            {health && (
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs dark:border-slate-800 dark:bg-slate-900">
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      health.hasElevenLabsKey ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                    aria-hidden="true"
                  />
                  ElevenLabs
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      health.hasGeminiKey ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                    aria-hidden="true"
                  />
                  Gemini
                </span>
              </div>
            )}

            {isDetailView && (
              <>
                <button
                  type="button"
                  onClick={handleBackToDashboard}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  返回總覽
                </button>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {copiedMarkdown ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                      已複製 Markdown
                    </>
                  ) : (
                    <>
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                      複製 Markdown
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  匯出 .md
                </button>
              </>
            )}

            <AuthControls />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Missing API Key Warning */}
        {health && (!health.hasElevenLabsKey || !health.hasGeminiKey) && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">尚未完成 API Key 設定</p>
              <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                請編輯專案根目錄的{" "}
                <code className="rounded bg-amber-200/60 px-1 py-0.5 font-mono dark:bg-amber-900/60">
                  .env.local
                </code>
                ，填入{" "}
                {!health.hasElevenLabsKey && <code>ELEVENLABS_API_KEY</code>}
                {!health.hasElevenLabsKey && !health.hasGeminiKey && " 與 "}
                {!health.hasGeminiKey && <code>GEMINI_API_KEY</code>}
                ，儲存後重新啟動{" "}
                <code className="rounded bg-amber-200/60 px-1 py-0.5 font-mono dark:bg-amber-900/60">
                  npm run dev
                </code>
                。
              </p>
            </div>
          </div>
        )}

        {/* Auth Error Alert */}
        {authError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">帳號登入提示</p>
                <p className="mt-0.5 text-xs leading-relaxed">{authError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearAuthError}
              aria-label="關閉登入錯誤提示"
              className="rounded-lg p-1 text-rose-700 transition hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Error Alert */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">處理失敗</p>
              <p className="mt-0.5 text-xs leading-relaxed">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* Progress Banner */}
        {isProcessing && (
          <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs dark:border-indigo-900/60 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between text-sm font-medium">
              <span role="status" aria-live="polite">
                {statusMessage}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {stage === "transcribing" ? "語音辨識中" : "AI 整理中"}
              </span>
            </div>
            <progress
              className="vibe-progress"
              aria-label="會議音檔處理進度"
              max={100}
              {...(progressValue !== undefined ? { value: progressValue } : {})}
            />
          </div>
        )}

        {/* Dashboard View */}
        {!isDetailView && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {user
                  ? `歡迎回來，${user.displayName || user.email}`
                  : "會議總覽"}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                掌握所有會議統計與待辦進度，或立即上傳新錄音產出逐字稿與摘要。
              </p>
            </div>

            <DashboardStats records={records} />

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <AudioUploadCard
                  selectedFile={selectedFile}
                  audioPreviewUrl={audioPreviewUrl}
                  languageCode={languageCode}
                  numSpeakers={numSpeakers}
                  meetingContext={meetingContext}
                  isProcessing={isProcessing}
                  canRunSample={Boolean(health?.hasGeminiKey ?? true)}
                  onFileSelect={handleFileSelect}
                  onLanguageChange={setLanguageCode}
                  onNumSpeakersChange={setNumSpeakers}
                  onMeetingContextChange={setMeetingContext}
                  onSubmit={handleProcessAudio}
                  onRunSample={handleRunSample}
                />
              </div>
              <div className="lg:col-span-5">
                <RecentMeetingsPanel
                  records={records}
                  onSelectRecord={handleSelectRecord}
                  onDeleteRecord={handleDeleteRecord}
                />
              </div>
            </div>
          </div>
        )}

        {/* Meeting Detail View */}
        {isDetailView && analysis && transcriptData && (
          <div className="space-y-6">
            {/* Audio Player & Metadata Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
                <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  偵測語言：{transcriptData.languageCode}
                </span>
                {typeof transcriptData.audioDurationSecs === "number" && (
                  <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                    音訊長度：{formatTimestamp(transcriptData.audioDurationSecs)}
                  </span>
                )}
                {!audioPreviewUrl && (
                  <span className="text-slate-400 dark:text-slate-500">
                    （歷史紀錄不含原始音檔，僅供檢視文字與待辦）
                  </span>
                )}
              </div>

              {audioPreviewUrl && (
                <audio
                  ref={audioRef}
                  controls
                  src={audioPreviewUrl}
                  onTimeUpdate={(e) => setActiveTime(e.currentTarget.currentTime)}
                  className="h-10 w-full max-w-md"
                />
              )}
            </div>

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <TranscriptPanel
                  utterances={transcriptData.utterances}
                  speakerMap={speakerMap}
                  activeTime={activeTime}
                  hasAudio={Boolean(audioPreviewUrl)}
                  onSeekAudio={handleSeekAudio}
                  onRenameSpeaker={handleRenameSpeaker}
                />
              </div>
              <div className="lg:col-span-6">
                <SummaryPanel
                  analysis={analysis}
                  speakerMap={speakerMap}
                  isRegenerating={isRegenerating}
                  onToggleActionItem={handleToggleActionItem}
                  onAddActionItem={handleAddActionItem}
                  onRegenerate={handleRegenerateSummary}
                />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
