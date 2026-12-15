import { NextResponse } from "next/server";
import { authErrorResponse, verifyRequestUser } from "@/lib/auth-server";
import { getRecurServerClient } from "@/lib/recur-server";

export async function POST(request: Request) {
  try {
    const { uid, email } = await verifyRequestUser(request);

    const origin =
      request.headers.get("origin") ||
      new URL(request.url).origin ||
      "http://localhost:3000";

    const recur = getRecurServerClient();
    const session = await recur.portal.sessions.create({
      externalId: uid,
      ...(email ? { email } : {}),
      returnUrl: `${origin}/pricing`,
      locale: "zh-TW",
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    return authErrorResponse(error, "POST /api/billing/portal");
  }
}
