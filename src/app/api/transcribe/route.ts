import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { NextResponse } from "next/server";
import { mergeWordsToUtterances } from "@/lib/transcript";
import type { TranscribeResponse, TranscriptWord } from "@/lib/types";

export const maxDuration = 300;

const EXTENSION_MIME_MAP: Record<string, string> = {
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".ogg": "audio/ogg",
  ".opus": "audio/opus",
  ".webm": "audio/webm",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
};

function resolveAudioContentType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  const matchedExt = Object.keys(EXTENSION_MIME_MAP).find((ext) =>
    lower.endsWith(ext),
  );
  return matchedExt ? EXTENSION_MIME_MAP[matchedExt] : "application/octet-stream";
}

export async function POST(request: Request) {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    console.error("[POST /api/transcribe] Missing ELEVENLABS_API_KEY in environment.");
    return NextResponse.json(
      { error: "尚未設定 ELEVENLABS_API_KEY，請先在 .env.local 填入並重啟開發伺服器。" },
      { status: 500 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (err) {
    console.error("[POST /api/transcribe] Failed to parse formData:", err);
    return NextResponse.json(
      { error: "無法解析上傳的表單資料，請確認檔案格式與大小是否正確。" },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    console.error("[POST /api/transcribe] Missing or empty file field in formData.");
    return NextResponse.json(
      { error: "請選擇有效的會議錄音或影片檔案。" },
      { status: 400 },
    );
  }

  const rawLanguage = formData.get("languageCode");
  const languageCode =
    typeof rawLanguage === "string" && rawLanguage.trim() && rawLanguage !== "auto"
      ? rawLanguage.trim()
      : undefined;

  const rawNumSpeakers = formData.get("numSpeakers");
  const parsedSpeakers =
    typeof rawNumSpeakers === "string" && rawNumSpeakers.trim()
      ? Number(rawNumSpeakers)
      : NaN;
  const numSpeakers =
    Number.isInteger(parsedSpeakers) && parsedSpeakers >= 1 && parsedSpeakers <= 32
      ? parsedSpeakers
      : undefined;

  const rawModelId = formData.get("modelId");
  const modelId =
    typeof rawModelId === "string" && rawModelId.trim()
      ? rawModelId.trim()
      : "scribe_v3";

  try {
    const client = new ElevenLabsClient({ apiKey });
    const audioBuffer = Buffer.from(await file.arrayBuffer());

    const result = await client.speechToText.convert({
      file: {
        data: audioBuffer,
        filename: file.name || "meeting-recording.mp3",
        contentType: resolveAudioContentType(file),
      },
      modelId,
      diarize: true,
      timestampsGranularity: "word",
      ...(languageCode ? { languageCode } : {}),
      ...(numSpeakers ? { numSpeakers } : {}),
      ...(modelId === "scribe_v3" ? { inferSpeakerNames: true } : {}),
    });

    if (!("words" in result)) {
      console.error("[POST /api/transcribe] Unexpected response shape (missing words):", result);
      return NextResponse.json(
        { error: "ElevenLabs 回傳非預期的多聲道或非同步格式，MVP 目前僅支援單軌同步回傳。" },
        { status: 502 },
      );
    }

    const cleanSpeakerNames: Record<string, string> = {};
    if (result.speakerNames) {
      for (const [id, name] of Object.entries(result.speakerNames)) {
        if (typeof name === "string" && name.trim()) {
          cleanSpeakerNames[id] = name.trim();
        }
      }
    }

    const words: TranscriptWord[] = (result.words ?? []).map((w) => ({
      text: w.text,
      start: w.start ?? 0,
      end: w.end ?? w.start ?? 0,
      type: w.type,
      speakerId: w.speakerId ?? "speaker_0",
    }));

    const utterances = mergeWordsToUtterances(words, cleanSpeakerNames);

    const payload: TranscribeResponse = {
      languageCode: result.languageCode,
      languageProbability: result.languageProbability,
      audioDurationSecs: result.audioDurationSecs,
      text: result.text,
      utterances,
      speakerNames: cleanSpeakerNames,
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("[POST /api/transcribe] ElevenLabs error:", {
      filename: file.name,
      size: file.size,
      contentType: resolveAudioContentType(file),
      modelId,
      error,
    });
    const message =
      error instanceof Error ? error.message : "呼叫 ElevenLabs API 時發生未知錯誤。";
    return NextResponse.json(
      { error: `語音轉文字失敗：${message}` },
      { status: 502 },
    );
  }
}
