import type { MeetingAnalysis, TranscriptWord, Utterance } from "./types";

const MAX_PAUSE_SECONDS = 2.5;
const MAX_UTTERANCE_CHARS = 260;
const SENTENCE_END_REGEX = /[。！？.!?]$/;

/**
 * Formats seconds into mm:ss or hh:mm:ss for clickable timestamps.
 */
export function formatTimestamp(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;

  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * Formats byte sizes into a human-readable string.
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

/**
 * Builds a clean fallback label such as "講者 1" from an ElevenLabs speakerId ("speaker_0").
 */
export function defaultSpeakerLabel(speakerId: string): string {
  const match = /^speaker_(\d+)$/i.exec(speakerId);
  if (match) {
    return `講者 ${Number(match[1]) + 1}`;
  }
  return speakerId || "講者";
}

/**
 * Merges ElevenLabs word-level tokens into readable speaker utterances.
 * Splits long monologues at natural pauses or sentence boundaries for readability.
 */
export function mergeWordsToUtterances(
  words: TranscriptWord[],
  inferredNames: Record<string, string> = {},
): Utterance[] {
  const utterances: Utterance[] = [];
  let current: {
    speakerId: string;
    start: number;
    end: number;
    parts: string[];
    charCount: number;
  } | null = null;

  const flush = () => {
    if (!current) return;
    const text = current.parts.join("").trim();
    if (text.length > 0) {
      utterances.push({
        id: `utt-${utterances.length + 1}`,
        speakerId: current.speakerId,
        speakerLabel:
          inferredNames[current.speakerId] ||
          defaultSpeakerLabel(current.speakerId),
        start: current.start,
        end: current.end,
        text,
      });
    }
    current = null;
  };

  for (const token of words) {
    const speakerId = token.speakerId || "speaker_0";
    const text =
      token.type === "audio_event" ? ` [${token.text}] ` : token.text;

    if (!current) {
      if (token.type === "spacing") continue;
      current = {
        speakerId,
        start: token.start,
        end: token.end,
        parts: [text],
        charCount: text.length,
      };
      continue;
    }

    const speakerChanged = current.speakerId !== speakerId;
    const longPause =
      token.type !== "spacing" && token.start - current.end > MAX_PAUSE_SECONDS;
    const isTooLongAtSentenceEnd =
      current.charCount >= MAX_UTTERANCE_CHARS &&
      SENTENCE_END_REGEX.test(current.parts[current.parts.length - 1] ?? "");

    if (speakerChanged || longPause || isTooLongAtSentenceEnd) {
      flush();
      if (token.type === "spacing") continue;
      current = {
        speakerId,
        start: token.start,
        end: token.end,
        parts: [text],
        charCount: text.length,
      };
      continue;
    }

    current.parts.push(text);
    if (token.end > current.end) {
      current.end = token.end;
    }
    current.charCount += text.length;
  }

  flush();
  return utterances;
}

/**
 * Generates a downloadable Markdown report from meeting analysis and transcript.
 */
export function buildMarkdownReport(
  analysis: MeetingAnalysis,
  utterances: Utterance[],
  speakerMap: Record<string, string>,
): string {
  const resolveSpeaker = (u: Utterance) =>
    speakerMap[u.speakerId] || u.speakerLabel;

  const lines: string[] = [
    `# ${analysis.title || "會議紀錄"}`,
    "",
    "## 會議摘要",
    analysis.summary,
    "",
    "## 討論重點",
    ...analysis.keyPoints.map((point) => `- ${point}`),
    "",
    "## 決議事項",
    ...(analysis.decisions.length > 0
      ? analysis.decisions.map((decision) => `- ${decision}`)
      : ["- （本次會議未記錄明確決議）"]),
    "",
    "## 待辦事項",
    ...(analysis.actionItems.length > 0
      ? analysis.actionItems.map((item) => {
          const check = item.completed ? "x" : " ";
          const due = item.dueDate ? ` | 期限：${item.dueDate}` : "";
          const owner = speakerMap[item.owner] || item.owner || "待指定";
          return `- [${check}] **${item.task}**（負責人：${owner}｜優先度：${item.priority}${due}）`;
        })
      : ["- （無待辦事項）"]),
    "",
    "## 完整逐字稿",
    ...utterances.map(
      (u) => `- **[${formatTimestamp(u.start)}] ${resolveSpeaker(u)}**：${u.text}`,
    ),
    "",
  ];

  return lines.join("\n");
}

export const SAMPLE_MEETING_UTTERANCES: Utterance[] = [
  {
    id: "utt-1",
    speakerId: "speaker_0",
    speakerLabel: "講者 1",
    start: 2,
    end: 18,
    text: "大家好，今天我們主要是對 VibeMeet MVP 的上線時程跟 API 串接細節做最後確認。Alex，ElevenLabs Scribe v3 的測試結果目前怎麼樣？",
  },
  {
    id: "utt-2",
    speakerId: "speaker_1",
    speakerLabel: "講者 2",
    start: 19,
    end: 41,
    text: "測試起來繁體中文跟中英夾雜的辨識度都很不錯，speaker diarization 也能正確切出不同講者。不過長會議回傳的是逐詞 array，我會先寫一個 merge helper 把相鄰同語者的詞合併成段落再交給 Gemini。",
  },
  {
    id: "utt-3",
    speakerId: "speaker_2",
    speakerLabel: "講者 3",
    start: 42,
    end: 63,
    text: "同意，我是 Bella。那 Gemini 這邊我會用 gemini-2.5-flash 搭配 Structured Output，強制輸出會議摘要、決議跟 action items JSON。這樣前端可以直接 render 成可勾選的待辦清單，不用擔心格式跑掉。",
  },
  {
    id: "utt-4",
    speakerId: "speaker_0",
    speakerLabel: "講者 1",
    start: 64,
    end: 88,
    text: "太好了。那我們定一下時間：請 Alex 這週五前完成檔案上傳跟 ElevenLabs API 串接；Bella 下週一前把 Gemini 摘要跟 Markdown 匯出接上。下週二早上十點我們再做一次內部 demo。",
  },
];
