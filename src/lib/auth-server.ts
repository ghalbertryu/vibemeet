import { NextResponse } from "next/server";
import { getAdminAuth } from "@/lib/firebase-admin";

export interface VerifiedUser {
  uid: string;
  email: string | null;
}

export class ApiAuthError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiAuthError";
    this.status = status;
  }
}

/**
 * Extracts and cryptographically verifies the Firebase Auth ID token
 * from the Authorization: Bearer <token> header using Firebase Admin SDK.
 */
export async function verifyRequestUser(
  request: Request,
): Promise<VerifiedUser> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new ApiAuthError(401, "未提供有效的登入憑證，請重新登入。");
  }

  const idToken = authHeader.slice("Bearer ".length).trim();
  if (!idToken) {
    throw new ApiAuthError(401, "登入憑證為空，請重新登入。");
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    if (!decoded.uid) {
      throw new ApiAuthError(401, "無法識別使用者身分，請重新登入。");
    }
    return {
      uid: decoded.uid,
      email: decoded.email ?? null,
    };
  } catch (error) {
    if (error instanceof ApiAuthError) throw error;
    console.error("[auth-server] verifyIdToken failed:", error);

    const errMsg = error instanceof Error ? error.message : String(error);
    if (
      errMsg.includes("Could not load the default credentials") ||
      errMsg.includes("Credential implementation provided") ||
      errMsg.includes("FIREBASE_ADMIN")
    ) {
      throw new ApiAuthError(
        500,
        "後端尚未設定 Firebase Admin SDK 憑證（請於 .env.local 設定 Service Account 金鑰或 GOOGLE_APPLICATION_CREDENTIALS）。",
      );
    }

    throw new ApiAuthError(401, "登入憑證無效或已過期，請重新登入。");
  }
}

export function authErrorResponse(error: unknown, endpoint: string): NextResponse {
  if (error instanceof ApiAuthError) {
    console.error(`[${endpoint}] Auth error (${error.status}):`, error.message);
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(`[${endpoint}] Unexpected server error:`, error);
  const rawMessage =
    error instanceof Error ? error.message : "伺服器處理請求時發生未知錯誤。";

  if (
    rawMessage.includes("Could not load the default credentials") ||
    rawMessage.includes("Credential implementation provided")
  ) {
    return NextResponse.json(
      {
        error:
          "後端尚未設定 Firebase Admin SDK 憑證（Service Account）。請至 Firebase Console 下載私密金鑰，並在 .env.local 設定 GOOGLE_APPLICATION_CREDENTIALS 或 FIREBASE_ADMIN_CLIENT_EMAIL / FIREBASE_ADMIN_PRIVATE_KEY 後重啟 npm run dev。",
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ error: rawMessage }, { status: 500 });
}
