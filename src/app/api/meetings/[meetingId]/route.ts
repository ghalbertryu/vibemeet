import { FieldValue, type Timestamp } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { authErrorResponse, verifyRequestUser } from "@/lib/auth-server";
import { getAdminDb } from "@/lib/firebase-admin";
import type {
  ActionItem,
  MeetingAnalysis,
  MeetingSummaryItem,
  TranscribeResponse,
  Utterance,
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

interface FirestoreTranscriptDoc {
  text: string;
  languageCode: string;
  languageProbability: number;
  audioDurationSecs: number | null;
  utterances: Utterance[];
  speakerNames: Record<string, string>;
}

interface PatchMeetingBody {
  analysis?: MeetingAnalysis;
  speakerMap?: Record<string, string>;
}

function isValidMeetingId(meetingId: string): boolean {
  return (
    typeof meetingId === "string" &&
    meetingId.length >= 1 &&
    meetingId.length <= 128 &&
    !meetingId.includes("/") &&
    meetingId !== "." &&
    meetingId !== ".."
  );
}

function toIsoString(ts: Timestamp | null | undefined): string {
  if (ts && typeof ts.toDate === "function") {
    return ts.toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function GET(
  request: Request,
  ctx: RouteContext<"/api/meetings/[meetingId]">,
) {
  try {
    const { uid } = await verifyRequestUser(request);
    const { meetingId } = await ctx.params;

    if (!isValidMeetingId(meetingId)) {
      return NextResponse.json({ error: "無效的會議 ID。" }, { status: 400 });
    }

    const db = getAdminDb();
    // Ownership is strictly enforced by scoping the path to the verified token uid.
    const meetingRef = db
      .collection("users")
      .doc(uid)
      .collection("meetings")
      .doc(meetingId);

    const [meetingSnap, transcriptSnap] = await Promise.all([
      meetingRef.get(),
      meetingRef.collection("transcripts").doc("main").get(),
    ]);

    if (!meetingSnap.exists) {
      return NextResponse.json(
        { error: "找不到該會議紀錄或您無存取權限。" },
        { status: 404 },
      );
    }

    const data = meetingSnap.data() as FirestoreMeetingDoc;
    const meeting: MeetingSummaryItem = {
      id: meetingSnap.id,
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

    let transcript: TranscribeResponse | null = null;
    if (transcriptSnap.exists) {
      const tData = transcriptSnap.data() as FirestoreTranscriptDoc;
      transcript = {
        text: tData.text || "",
        languageCode: tData.languageCode || meeting.languageCode,
        languageProbability:
          typeof tData.languageProbability === "number"
            ? tData.languageProbability
            : 1,
        audioDurationSecs:
          typeof tData.audioDurationSecs === "number"
            ? tData.audioDurationSecs
            : undefined,
        utterances: Array.isArray(tData.utterances) ? tData.utterances : [],
        speakerNames: tData.speakerNames ?? {},
      };
    }

    return NextResponse.json({ meeting, transcript });
  } catch (error) {
    return authErrorResponse(error, "GET /api/meetings/[meetingId]");
  }
}

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/meetings/[meetingId]">,
) {
  try {
    const { uid } = await verifyRequestUser(request);
    const { meetingId } = await ctx.params;

    if (!isValidMeetingId(meetingId)) {
      return NextResponse.json({ error: "無效的會議 ID。" }, { status: 400 });
    }

    let body: PatchMeetingBody;
    try {
      body = (await request.json()) as PatchMeetingBody;
    } catch (err) {
      console.error("[PATCH /api/meetings/[meetingId]] Invalid JSON body:", err);
      return NextResponse.json({ error: "無效的 JSON 請求內容。" }, { status: 400 });
    }

    const db = getAdminDb();
    const meetingRef = db
      .collection("users")
      .doc(uid)
      .collection("meetings")
      .doc(meetingId);

    const existing = await meetingRef.get();
    if (!existing.exists) {
      return NextResponse.json(
        { error: "找不到該會議紀錄或您無修改權限。" },
        { status: 404 },
      );
    }

    const updates: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (body.analysis) {
      updates.title =
        (body.analysis.title || "會議紀錄").trim().slice(0, 300) || "會議紀錄";
      updates.summary = (body.analysis.summary || "").slice(0, 10000);
      updates.keyPoints = Array.isArray(body.analysis.keyPoints)
        ? body.analysis.keyPoints.slice(0, 50)
        : [];
      updates.decisions = Array.isArray(body.analysis.decisions)
        ? body.analysis.decisions.slice(0, 50)
        : [];
      updates.actionItems = Array.isArray(body.analysis.actionItems)
        ? body.analysis.actionItems.slice(0, 100)
        : [];
    }

    if (body.speakerMap && typeof body.speakerMap === "object") {
      updates.speakerMap = Object.fromEntries(
        Object.entries(body.speakerMap)
          .filter(([k, v]) => typeof k === "string" && typeof v === "string")
          .slice(0, 64),
      );
    }

    await meetingRef.update(updates);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error, "PATCH /api/meetings/[meetingId]");
  }
}

export async function DELETE(
  request: Request,
  ctx: RouteContext<"/api/meetings/[meetingId]">,
) {
  try {
    const { uid } = await verifyRequestUser(request);
    const { meetingId } = await ctx.params;

    if (!isValidMeetingId(meetingId)) {
      return NextResponse.json({ error: "無效的會議 ID。" }, { status: 400 });
    }

    const db = getAdminDb();
    const meetingRef = db
      .collection("users")
      .doc(uid)
      .collection("meetings")
      .doc(meetingId);

    const existing = await meetingRef.get();
    if (!existing.exists) {
      return NextResponse.json(
        { error: "找不到該會議紀錄或您無刪除權限。" },
        { status: 404 },
      );
    }

    const transcriptRef = meetingRef.collection("transcripts").doc("main");
    const batch = db.batch();
    batch.delete(transcriptRef);
    batch.delete(meetingRef);
    await batch.commit();

    return NextResponse.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error, "DELETE /api/meetings/[meetingId]");
  }
}
