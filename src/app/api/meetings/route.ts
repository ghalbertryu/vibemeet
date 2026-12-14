import { FieldValue, type Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { authErrorResponse, verifyRequestUser } from "@/lib/auth-server";
import { getAdminDb } from "@/lib/firebase-admin";
import type {
  ActionItem,
  MeetingAnalysis,
  MeetingSummaryItem,
  TranscribeResponse,
} from "@/lib/types";

interface FirestoreMeetingDoc {
  title: string;
  fileName: string | null;
  durationSecs: number | null;
  languageCode: string;
  summary: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: ActionItem[];
  speakerMap: Record<string, string>;
  speakerCount: number;
  utteranceCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

interface CreateMeetingBody {
  fileName?: string | null;
  transcript?: TranscribeResponse;
  analysis?: MeetingAnalysis;
  speakerMap?: Record<string, string>;
}

function toIsoString(ts: Timestamp | null | undefined): string {
  if (ts && typeof ts.toDate === "function") {
    return ts.toDate().toISOString();
  }
  return new Date().toISOString();
}

function clampStringMap(
  input: Record<string, string> | undefined,
  maxEntries = 64,
): Record<string, string> {
  if (!input || typeof input !== "object") return {};
  return Object.fromEntries(
    Object.entries(input)
      .filter(([k, v]) => typeof k === "string" && typeof v === "string")
      .slice(0, maxEntries),
  );
}

function clampNonNegativeNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  return null;
}

export async function GET(request: Request) {
  try {
    const { uid } = await verifyRequestUser(request);
    const db = getAdminDb();

    const snapshot = await db
      .collection("users")
      .doc(uid)
      .collection("meetings")
      .orderBy("createdAt", "desc")
      .get();

    const items: MeetingSummaryItem[] = snapshot.docs.map((docSnap) => {
      const data = docSnap.data() as FirestoreMeetingDoc;
      return {
        id: docSnap.id,
        createdAt: toIsoString(data.createdAt),
        fileName: data.fileName ?? null,
        durationSecs:
          typeof data.durationSecs === "number" ? data.durationSecs : null,
        languageCode: data.languageCode || "zh",
        speakerCount:
          typeof data.speakerCount === "number" ? data.speakerCount : 0,
        utteranceCount:
          typeof data.utteranceCount === "number" ? data.utteranceCount : 0,
        analysis: {
          title: data.title || "會議紀錄",
          summary: data.summary || "",
          keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints : [],
          decisions: Array.isArray(data.decisions) ? data.decisions : [],
          actionItems: Array.isArray(data.actionItems) ? data.actionItems : [],
          speakerAliases: [],
        },
        speakerMap: data.speakerMap ?? {},
        source: "cloud",
      };
    });

    return NextResponse.json({ items });
  } catch (error) {
    return authErrorResponse(error, "GET /api/meetings");
  }
}

export async function POST(request: Request) {
  try {
    const { uid } = await verifyRequestUser(request);

    let body: CreateMeetingBody;
    try {
      body = (await request.json()) as CreateMeetingBody;
    } catch (err) {
      console.error("[POST /api/meetings] Invalid JSON body:", err);
      return NextResponse.json({ error: "無效的 JSON 請求內容。" }, { status: 400 });
    }

    if (!body.analysis || !body.transcript) {
      console.error("[POST /api/meetings] Missing analysis or transcript.");
      return NextResponse.json(
        { error: "缺少會議摘要或逐字稿資料，無法儲存。" },
        { status: 400 },
      );
    }

    const db = getAdminDb();
    const meetingsCol = db.collection("users").doc(uid).collection("meetings");
    const meetingRef = meetingsCol.doc();
    const transcriptRef = meetingRef.collection("transcripts").doc("main");

    const utterances = Array.isArray(body.transcript.utterances)
      ? body.transcript.utterances.slice(0, 5000)
      : [];
    const speakerCount = Math.min(
      64,
      new Set(utterances.map((u) => u.speakerId)).size,
    );
    const durationSecs = clampNonNegativeNumber(body.transcript.audioDurationSecs);
    const languageCode = (body.transcript.languageCode || "zh").slice(0, 32);
    const languageProbability =
      typeof body.transcript.languageProbability === "number" &&
      Number.isFinite(body.transcript.languageProbability)
        ? Math.min(1, Math.max(0, body.transcript.languageProbability))
        : 1;

    const title =
      (body.analysis.title || "會議紀錄").trim().slice(0, 300) || "會議紀錄";
    const fileName =
      typeof body.fileName === "string" && body.fileName.trim()
        ? body.fileName.trim().slice(0, 300)
        : null;
    const summary = (body.analysis.summary || "").slice(0, 10000);
    const keyPoints = Array.isArray(body.analysis.keyPoints)
      ? body.analysis.keyPoints.slice(0, 50)
      : [];
    const decisions = Array.isArray(body.analysis.decisions)
      ? body.analysis.decisions.slice(0, 50)
      : [];
    const actionItems = Array.isArray(body.analysis.actionItems)
      ? body.analysis.actionItems.slice(0, 100)
      : [];
    const speakerMap = clampStringMap(body.speakerMap, 64);

    const batch = db.batch();

    batch.set(meetingRef, {
      title,
      fileName,
      durationSecs,
      languageCode,
      summary,
      keyPoints,
      decisions,
      actionItems,
      speakerMap,
      speakerCount,
      utteranceCount: utterances.length,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    batch.set(transcriptRef, {
      text: (body.transcript.text || "").slice(0, 500000),
      languageCode,
      languageProbability,
      audioDurationSecs: durationSecs,
      utterances,
      speakerNames: clampStringMap(body.transcript.speakerNames, 64),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    await batch.commit();

    const createdItem: MeetingSummaryItem = {
      id: meetingRef.id,
      createdAt: new Date().toISOString(),
      fileName,
      durationSecs,
      languageCode,
      speakerCount,
      utteranceCount: utterances.length,
      analysis: {
        title,
        summary,
        keyPoints,
        decisions,
        actionItems,
        speakerAliases: body.analysis.speakerAliases ?? [],
      },
      speakerMap,
      source: "cloud",
    };

    return NextResponse.json(
      { id: meetingRef.id, item: createdItem },
      { status: 201 },
    );
  } catch (error) {
    return authErrorResponse(error, "POST /api/meetings");
  }
}
