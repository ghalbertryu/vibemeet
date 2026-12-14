import { connection, NextResponse } from "next/server";
import { hasAdminCredentialsConfigured } from "@/lib/firebase-admin";
import type { HealthStatus } from "@/lib/types";

export async function GET() {
  await connection();

  const status: HealthStatus = {
    hasElevenLabsKey: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    hasFirebaseAdmin: hasAdminCredentialsConfigured(),
  };

  return NextResponse.json(status);
}
