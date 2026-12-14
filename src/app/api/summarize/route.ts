import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";
import { formatTimestamp } from "@/lib/transcript";
import type { ActionPriority, MeetingAnalysis, Utterance } from "@/lib/types";

export const maxDuration = 120;

interface SummarizeRequestBody {
  utterances?: Utterance[];
  fullText?: string;
  meetingContext?: string;
  speakerMap?: Record<string, string>;
}

const VALID_PRIORITIES = new Set<ActionPriority>(["high", "medium", "low"]);

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.error("[POST /api/summarize] Missing GEMINI_API_KEY in environment.");
    return NextResponse.json(
      { error: "尚未設定 GEMINI_API_KEY，請先在 .env.local 填入並重啟開發伺服器。" },
      { status: 500 },
    );
  }

  let body: SummarizeRequestBody;
  try {
    body = (await request.json()) as SummarizeRequestBody;
  } catch (err) {
    console.error("[POST /api/summarize] Invalid JSON request body:", err);
    return NextResponse.json({ error: "無效的 JSON 請求內容。" }, { status: 400 });
  }

  const utterances = Array.isArray(body.utterances) ? body.utterances : [];
  const fullText = typeof body.fullText === "string" ? body.fullText.trim() : "";

  if (utterances.length === 0 && !fullText) {
    console.error("[POST /api/summarize] Missing utterances and fullText.");
    return NextResponse.json(
      { error: "缺少逐字稿內容，無法進行會議摘要。" },
      { status: 400 },
    );
  }

  const speakerMap = body.speakerMap ?? {};
  const formattedTranscript =
    utterances.length > 0
      ? utterances
          .map((u) => {
            const label = speakerMap[u.speakerId] || u.speakerLabel;
            return `[${formatTimestamp(u.start)}] (${u.speakerId} / ${label}): ${u.text}`;
          })
          .join("\n")
      : fullText;

  const contextSection =
    typeof body.meetingContext === "string" && body.meetingContext.trim()
      ? `\n\n【使用者補充的會議背景與與會者資訊】\n${body.meetingContext.trim()}`
      : "";

  try {
    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `請分析以下會議逐字稿，並整理出結構化的繁體中文會議紀要與待辦事項。${contextSection}\n\n【會議逐字稿】\n${formattedTranscript}`,
      config: {
        systemInstruction: [
          "你是一位專業的繁體中文（台灣職場用語）會議秘書與專案經理。",
          "請嚴格根據提供的逐字稿內容整理會議紀要，不可憑空捏造逐字稿未提及的決議或任務。",
          "若對話中有人自我介紹或被點名（例如「Alex 你負責...」、「我是 Bella」），請在 speakerAliases 中推斷該 speakerId（例如 speaker_0）對應的真實姓名或角色；若無法確定，則保留原名稱或不要猜測。",
          "actionItems 的 owner 若能對應到具體人名請填人名，否則填對應講者名稱或「待確認」；dueDate 若逐字稿有提到期限請寫出（例如「本週五」、「12/18」），沒有提到則回傳 null。",
          "即使原始逐字稿中夾雜英文術語或簡體字，請統一以流暢自然的台灣繁體中文輸出（保留必要的英文專有名詞）。",
        ].join("\n"),
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: "簡潔明確的會議主題（繁體中文）",
            },
            summary: {
              type: Type.STRING,
              description: "2 到 4 句話的會議總結，涵蓋核心目的與結論",
            },
            keyPoints: {
              type: Type.ARRAY,
              description: "3 到 8 點核心討論重點",
              items: { type: Type.STRING },
            },
            decisions: {
              type: Type.ARRAY,
              description: "會議中明確達成的共識或決議事項（若無則回傳空陣列）",
              items: { type: Type.STRING },
            },
            actionItems: {
              type: Type.ARRAY,
              description: "具體可執行的待辦事項清單",
              items: {
                type: Type.OBJECT,
                properties: {
                  task: { type: Type.STRING, description: "待辦任務內容" },
                  owner: { type: Type.STRING, description: "負責人姓名或講者" },
                  dueDate: {
                    type: Type.STRING,
                    nullable: true,
                    description: "期限（未提及時為 null）",
                  },
                  priority: {
                    type: Type.STRING,
                    enum: ["high", "medium", "low"],
                    description: "優先順序：high / medium / low",
                  },
                },
                required: ["task", "owner", "priority"],
              },
            },
            speakerAliases: {
              type: Type.ARRAY,
              description: "從對話上下文推斷出的講者 speakerId 與人名對應",
              items: {
                type: Type.OBJECT,
                properties: {
                  speakerId: { type: Type.STRING },
                  suggestedName: { type: Type.STRING },
                },
                required: ["speakerId", "suggestedName"],
              },
            },
          },
          required: [
            "title",
            "summary",
            "keyPoints",
            "decisions",
            "actionItems",
            "speakerAliases",
          ],
        },
      },
    });

    if (!response.text) {
      console.error("[POST /api/summarize] Gemini returned empty response.text:", response);
      return NextResponse.json(
        { error: "Gemini 未回傳有效內容，請稍後重試。" },
        { status: 502 },
      );
    }

    const parsed = JSON.parse(response.text) as {
      title?: string;
      summary?: string;
      keyPoints?: string[];
      decisions?: string[];
      actionItems?: Array<{
        task?: string;
        owner?: string;
        dueDate?: string | null;
        priority?: string;
      }>;
      speakerAliases?: Array<{ speakerId?: string; suggestedName?: string }>;
    };

    const analysis: MeetingAnalysis = {
      title: parsed.title?.trim() || "會議紀錄",
      summary: parsed.summary?.trim() || "",
      keyPoints: Array.isArray(parsed.keyPoints)
        ? parsed.keyPoints.filter((x) => typeof x === "string" && x.trim())
        : [],
      decisions: Array.isArray(parsed.decisions)
        ? parsed.decisions.filter((x) => typeof x === "string" && x.trim())
        : [],
      actionItems: Array.isArray(parsed.actionItems)
        ? parsed.actionItems
            .filter((item) => typeof item.task === "string" && item.task.trim())
            .map((item, idx) => ({
              id: `action-${Date.now()}-${idx + 1}`,
              task: item.task!.trim(),
              owner: item.owner?.trim() || "待確認",
              dueDate:
                typeof item.dueDate === "string" && item.dueDate.trim()
                  ? item.dueDate.trim()
                  : null,
              priority: VALID_PRIORITIES.has(item.priority as ActionPriority)
                ? (item.priority as ActionPriority)
                : "medium",
              completed: false,
            }))
        : [],
      speakerAliases: Array.isArray(parsed.speakerAliases)
        ? parsed.speakerAliases
            .filter(
              (alias) =>
                typeof alias.speakerId === "string" &&
                alias.speakerId.trim() &&
                typeof alias.suggestedName === "string" &&
                alias.suggestedName.trim(),
            )
            .map((alias) => ({
              speakerId: alias.speakerId!.trim(),
              suggestedName: alias.suggestedName!.trim(),
            }))
        : [],
    };

    return NextResponse.json(analysis);
  } catch (error) {
    console.error("[POST /api/summarize] Gemini error:", error);
    const message =
      error instanceof Error ? error.message : "呼叫 Gemini API 時發生未知錯誤。";
    return NextResponse.json(
      { error: `會議摘要失敗：${message}` },
      { status: 502 },
    );
  }
}
