export type WordType = "word" | "spacing" | "audio_event";

export interface TranscriptWord {
  text: string;
  start: number;
  end: number;
  type: WordType;
  speakerId: string;
}

export interface Utterance {
  id: string;
  speakerId: string;
  speakerLabel: string;
  start: number;
  end: number;
  text: string;
}

export interface TranscribeResponse {
  languageCode: string;
  languageProbability: number;
  audioDurationSecs?: number;
  text: string;
  utterances: Utterance[];
  speakerNames: Record<string, string>;
}

export type ActionPriority = "high" | "medium" | "low";

export interface ActionItem {
  id: string;
  task: string;
  owner: string;
  dueDate: string | null;
  priority: ActionPriority;
  completed: boolean;
}

export interface SpeakerAlias {
  speakerId: string;
  suggestedName: string;
}

export interface MeetingAnalysis {
  title: string;
  summary: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: ActionItem[];
  speakerAliases: SpeakerAlias[];
}

export interface HealthStatus {
  hasElevenLabsKey: boolean;
  hasGeminiKey: boolean;
  hasFirebaseAdmin: boolean;
}

export interface MeetingSummaryItem {
  id: string;
  createdAt: string;
  fileName: string | null;
  durationSecs: number | null;
  languageCode: string;
  speakerCount: number;
  utteranceCount: number;
  analysis: MeetingAnalysis;
  speakerMap: Record<string, string>;
  source: "cloud" | "local";
}

export interface MeetingRecord {
  id: string;
  createdAt: string;
  fileName: string | null;
  durationSecs: number | null;
  transcript: TranscribeResponse;
  analysis: MeetingAnalysis;
  speakerMap: Record<string, string>;
}
