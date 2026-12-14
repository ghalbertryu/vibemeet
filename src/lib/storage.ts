import type { MeetingRecord } from "./types";

const STORAGE_KEY = "vibemeet-records-v1";
const RECORDS_CHANGE_EVENT = "vibemeet-records-change";
const EMPTY_RECORDS: MeetingRecord[] = [];

let cachedRaw: string | null = null;
let cachedRecords: MeetingRecord[] = EMPTY_RECORDS;

function notifyChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(RECORDS_CHANGE_EVENT));
  }
}

export function getRecordsSnapshot(): MeetingRecord[] {
  if (typeof window === "undefined") return EMPTY_RECORDS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedRecords;
    }
    cachedRaw = raw;
    if (!raw) {
      cachedRecords = EMPTY_RECORDS;
      return cachedRecords;
    }
    const parsed = JSON.parse(raw);
    cachedRecords = Array.isArray(parsed) ? (parsed as MeetingRecord[]) : EMPTY_RECORDS;
    return cachedRecords;
  } catch (err) {
    console.error("[storage] Failed to read meeting records:", err);
    return EMPTY_RECORDS;
  }
}

export function getRecordsServerSnapshot(): MeetingRecord[] {
  return EMPTY_RECORDS;
}

export function subscribeRecords(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(RECORDS_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(RECORDS_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function writeRecords(records: MeetingRecord[]) {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(records);
    localStorage.setItem(STORAGE_KEY, raw);
    cachedRaw = raw;
    cachedRecords = records;
    notifyChange();
  } catch (err) {
    console.error("[storage] Failed to save meeting records:", err);
  }
}

export function saveMeetingRecord(record: MeetingRecord) {
  const current = getRecordsSnapshot();
  const next = [record, ...current.filter((r) => r.id !== record.id)];
  writeRecords(next);
}

export function updateMeetingRecord(
  id: string,
  updater: (record: MeetingRecord) => MeetingRecord,
) {
  const current = getRecordsSnapshot();
  const next = current.map((r) => (r.id === id ? updater(r) : r));
  writeRecords(next);
}

export function deleteMeetingRecord(id: string) {
  const current = getRecordsSnapshot();
  const next = current.filter((r) => r.id !== id);
  writeRecords(next);
}
