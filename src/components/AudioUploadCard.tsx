"use client";

import { useState, type DragEvent } from "react";
import { FileAudio, Sparkles, UploadCloud, Users, Languages } from "lucide-react";
import { formatFileSize } from "@/lib/transcript";

export interface UploadConfig {
  file: File;
  languageCode: string;
  numSpeakers: string;
  meetingContext: string;
}

interface AudioUploadCardProps {
  selectedFile: File | null;
  audioPreviewUrl: string | null;
  languageCode: string;
  numSpeakers: string;
  meetingContext: string;
  isProcessing: boolean;
  canRunSample: boolean;
  onFileSelect: (file: File | null) => void;
  onLanguageChange: (value: string) => void;
  onNumSpeakersChange: (value: string) => void;
  onMeetingContextChange: (value: string) => void;
  onSubmit: () => void;
  onRunSample: () => void;
}

export function AudioUploadCard({
  selectedFile,
  audioPreviewUrl,
  languageCode,
  numSpeakers,
  meetingContext,
  isProcessing,
  canRunSample,
  onFileSelect,
  onLanguageChange,
  onNumSpeakersChange,
  onMeetingContextChange,
  onSubmit,
  onRunSample,
}: AudioUploadCardProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isProcessing) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isProcessing) return;
    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) {
      onFileSelect(droppedFile);
    }
  };

  return (
    <section
      aria-labelledby="upload-section-title"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-8"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="upload-section-title"
            className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100"
          >
            上傳會議錄音
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            支援 MP3、WAV、M4A、OGG、WEBM、MP4 等格式，由 ElevenLabs Scribe 進行語者分離轉錄。
          </p>
        </div>
        <button
          type="button"
          onClick={onRunSample}
          disabled={isProcessing || !canRunSample}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Sparkles className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          載入範例會議測試摘要
        </button>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-6 transition ${
          isDragging
            ? "border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30"
            : "border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-950/40"
        }`}
      >
        <div className="flex flex-col items-center justify-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
            {selectedFile ? (
              <FileAudio className="h-6 w-6" aria-hidden="true" />
            ) : (
              <UploadCloud className="h-6 w-6" aria-hidden="true" />
            )}
          </div>

          {selectedFile ? (
            <div className="space-y-1">
              <p className="font-medium text-slate-900 dark:text-slate-100">
                {selectedFile.name}
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                檔案大小：{formatFileSize(selectedFile.size)}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="font-medium text-slate-800 dark:text-slate-200">
                將錄音或影片檔案拖曳至此處
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                或點擊下方按鈕從本機選取檔案
              </p>
            </div>
          )}

          <div className="mt-2">
            <label htmlFor="meeting-audio-input" className="sr-only">
              選擇會議錄音檔案
            </label>
            <input
              id="meeting-audio-input"
              type="file"
              accept="audio/*,video/*,.m4a,.mp3,.wav,.aac,.flac,.ogg,.opus,.webm,.mp4,.mov"
              disabled={isProcessing}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                onFileSelect(file);
              }}
              className="vibe-file-input text-sm text-slate-700 dark:text-slate-300"
            />
          </div>

          {audioPreviewUrl && (
            <div className="mt-3 w-full max-w-lg">
              <audio
                controls
                src={audioPreviewUrl}
                preload="metadata"
                className="w-full"
              />
            </div>
          )}
        </div>
      </div>

      {/* Options */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="language-select"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            <Languages className="h-4 w-4 text-slate-500" aria-hidden="true" />
            會議主要語言
          </label>
          <select
            id="language-select"
            value={languageCode}
            disabled={isProcessing}
            onChange={(e) => onLanguageChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="auto">自動偵測（推薦中英夾雜會議）</option>
            <option value="zh">繁體中文 / 華語 (zh)</option>
            <option value="en">英文 (en)</option>
            <option value="ja">日文 (ja)</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="speakers-select"
            className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
            預估參與人數（語者分離）
          </label>
          <select
            id="speakers-select"
            value={numSpeakers}
            disabled={isProcessing}
            onChange={(e) => onNumSpeakersChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">自動判斷</option>
            <option value="2">2 人</option>
            <option value="3">3 人</option>
            <option value="4">4 人</option>
            <option value="5">5 人</option>
            <option value="6">6 人</option>
            <option value="8">8 人</option>
            <option value="10">10 人以上（最多 10）</option>
          </select>
        </div>
      </div>

      <div className="mt-4">
        <label
          htmlFor="meeting-context"
          className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
        >
          補充背景資訊（選填，可提升 Gemini 摘要與人名對應準確度）
        </label>
        <textarea
          id="meeting-context"
          rows={2}
          disabled={isProcessing}
          value={meetingContext}
          onChange={(e) => onMeetingContextChange(e.target.value)}
          placeholder="例如：Q4 產品週會，參與者有 PM Alex、前端 Bella、後端 Kevin。"
          className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onSubmit}
          disabled={!selectedFile || isProcessing}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {isProcessing ? "處理中..." : "開始轉錄並整理摘要"}
        </button>
      </div>
    </section>
  );
}
