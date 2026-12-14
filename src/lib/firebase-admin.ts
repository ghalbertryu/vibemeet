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
    const parsed = JSON.parse(rawServiceAccountJson) as ServiceAccount;
    return initializeApp({
      credential: cert(parsed),
      projectId: parsed.projectId || PROJECT_ID,
    });
  }

  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(
    /\\n/g,
    "\n",
  );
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
