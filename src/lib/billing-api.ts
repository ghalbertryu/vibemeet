import type { User } from "firebase/auth";

export interface BillingStatusResponse {
  isPro: boolean;
  activeCycle: "monthly" | "yearly" | null;
  entitlement: {
    product: string;
    productId: string;
    status: string;
    grantedAt: string;
    expiresAt: string | null;
  } | null;
  configured: boolean;
}

async function authedBillingFetch<T>(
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

  const res = await fetch(url, { ...init, headers });
  const rawText = await res.text();
  let parsed: (T & { error?: string }) | null = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as T & { error?: string };
    } catch {
      throw new Error(`伺服器回傳非 JSON 格式（HTTP ${res.status}）`);
    }
  }

  if (!res.ok) {
    throw new Error(parsed?.error || `請求失敗（HTTP ${res.status}）`);
  }

  if (!parsed) {
    throw new Error(`伺服器回傳空白內容（HTTP ${res.status}）`);
  }

  return parsed;
}

export async function getBillingStatusApi(
  user: User,
): Promise<BillingStatusResponse> {
  return authedBillingFetch<BillingStatusResponse>(user, "/api/billing/status", {
    method: "GET",
  });
}

export async function createCheckoutSessionApi(
  user: User,
  cycle: "monthly" | "yearly",
): Promise<{ sessionId: string; url: string }> {
  return authedBillingFetch<{ sessionId: string; url: string }>(
    user,
    "/api/billing/checkout",
    {
      method: "POST",
      body: JSON.stringify({ cycle }),
    },
  );
}

export async function createCustomerPortalApi(
  user: User,
): Promise<{ url: string }> {
  return authedBillingFetch<{ url: string }>(user, "/api/billing/portal", {
    method: "POST",
  });
}
