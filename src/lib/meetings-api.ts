import type { User } from "firebase/auth";
import type {
  MeetingAnalysis,
  MeetingSummaryItem,
  TranscribeResponse,
} from "./types";

async function authedFetch<T>(
  user: User,
  url: string,
  init?: RequestInit,
): Promise<T> {
  const idToken = await user.getIdToken();
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${idToken}`);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    ...init,
    headers,
  });

  const rawText = await res.text();
  let parsed: (T & { error?: string }) | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as T & { error?: string };
    } catch (parseErr) {
      console.error(`[${url}] Non-JSON response (HTTP ${res.status}):`, {
        status: res.status,
        rawText,
        parseErr,
      });
      throw new Error(`伺服器回傳非 JSON 格式（HTTP ${res.status}）`);
    }
  }

  if (!res.ok) {
    console.error(`[${url}] Request failed (HTTP ${res.status}):`, parsed ?? rawText);
    throw new Error(parsed?.error || `請求失敗（HTTP ${res.status}）`);
  }

  if (!parsed) {
    throw new Error(`伺服器回傳空白內容（HTTP ${res.status}）`);
  }

  return parsed;
}

export async function listUserMeetingsApi(
  user: User,
): Promise<MeetingSummaryItem[]> {
  const data = await authedFetch<{ items: MeetingSummaryItem[] }>(
    user,
    "/api/meetings",
    { method: "GET" },
  );
  return data.items;
}

export async function createUserMeetingApi(
  user: User,
  params: {
    fileName: string | null;
    transcript: TranscribeResponse;
    analysis: MeetingAnalysis;
    speakerMap: Record<string, string>;
  },
): Promise<{ id: string; item: MeetingSummaryItem }> {
  return authedFetch<{ id: string; item: MeetingSummaryItem }>(
    user,
    "/api/meetings",
    {
      method: "POST",
      body: JSON.stringify(params),
    },
  );
}

export async function getUserMeetingDetailApi(
  user: User,
  meetingId: string,
): Promise<{ meeting: MeetingSummaryItem; transcript: TranscribeResponse | null }> {
  return authedFetch<{
    meeting: MeetingSummaryItem;
    transcript: TranscribeResponse | null;
  }>(user, `/api/meetings/${encodeURIComponent(meetingId)}`, {
    method: "GET",
  });
}

export async function updateUserMeetingApi(
  user: User,
  meetingId: string,
  updates: {
    analysis?: MeetingAnalysis;
    speakerMap?: Record<string, string>;
  },
): Promise<void> {
  await authedFetch<{ ok: boolean }>(
    user,
    `/api/meetings/${encodeURIComponent(meetingId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(updates),
    },
  );
}

export async function deleteUserMeetingApi(
  user: User,
  meetingId: string,
): Promise<void> {
  await authedFetch<{ ok: boolean }>(
    user,
    `/api/meetings/${encodeURIComponent(meetingId)}`,
    {
      method: "DELETE",
    },
  );
}
