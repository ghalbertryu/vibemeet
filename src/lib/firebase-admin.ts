import {
  applicationDefault,
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

const PROJECT_ID =
  process.env.FIREBASE_ADMIN_PROJECT_ID?.trim() ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
  "vibemeet-be8bf";

function buildAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const rawServiceAccountJson =
    process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON?.trim();
  if (rawServiceAccountJson) {
    const normalizedJson =
      (rawServiceAccountJson.startsWith('"') && rawServiceAccountJson.endsWith('"')) ||
      (rawServiceAccountJson.startsWith("'") && rawServiceAccountJson.endsWith("'"))
        ? rawServiceAccountJson.slice(1, -1)
        : rawServiceAccountJson;

    let parsed: ServiceAccount & { project_id?: string };
    try {
      parsed = JSON.parse(normalizedJson) as ServiceAccount & {
        project_id?: string;
      };
    } catch (err) {
      throw new Error(
        `FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON 解析失敗，請確認貼上的是完整 JSON 內容：${err instanceof Error ? err.message : String(err)}`,
      );
    }

    return initializeApp({
      credential: cert(parsed),
      projectId: parsed.projectId || parsed.project_id || PROJECT_ID,
    });
  }

  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.trim();
  const unquotedPrivateKey =
    rawPrivateKey &&
    ((rawPrivateKey.startsWith('"') && rawPrivateKey.endsWith('"')) ||
      (rawPrivateKey.startsWith("'") && rawPrivateKey.endsWith("'")))
      ? rawPrivateKey.slice(1, -1)
      : rawPrivateKey;
  const privateKey = unquotedPrivateKey?.replace(/\\n/g, "\n");
  if (clientEmail && privateKey) {
    return initializeApp({
      credential: cert({
        projectId: PROJECT_ID,
        clientEmail,
        privateKey,
      }),
      projectId: PROJECT_ID,
    });
  }

  // Fallback to Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS or GCP/Firebase App Hosting)
  return initializeApp({
    credential: applicationDefault(),
    projectId: PROJECT_ID,
  });
}

export function getAdminAuth(): Auth {
  return getAuth(buildAdminApp());
}

export function getAdminDb(): Firestore {
  return getFirestore(buildAdminApp());
}

export function hasAdminCredentialsConfigured(): boolean {
  return Boolean(
    process.env.FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON?.trim() ||
      (process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim() &&
        process.env.FIREBASE_ADMIN_PRIVATE_KEY?.trim()) ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim(),
  );
}
