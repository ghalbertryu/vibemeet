import { NextResponse } from "next/server";
import { authErrorResponse, verifyRequestUser } from "@/lib/auth-server";
import {
  getRecurServerClient,
  PRO_PLANS,
  type ProBillingCycle,
} from "@/lib/recur-server";

interface CheckoutRequestBody {
  cycle?: ProBillingCycle;
}

export async function POST(request: Request) {
  try {
    const { uid, email } = await verifyRequestUser(request);

    let body: CheckoutRequestBody = {};
    try {
      body = (await request.json()) as CheckoutRequestBody;
    } catch {
      return NextResponse.json({ error: "無效的 JSON 請求內容。" }, { status: 400 });
    }

    const cycle: ProBillingCycle =
      body.cycle === "yearly" ? "yearly" : "monthly";
    const plan = PRO_PLANS[cycle];

    const origin =
      request.headers.get("origin") ||
      new URL(request.url).origin ||
      "http://localhost:3000";

    const recur = getRecurServerClient();
    const session = await recur.checkoutSessions.create({
      productId: plan.productId,
      mode: "SUBSCRIPTION",
      successUrl: `${origin}/pricing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${origin}/pricing?checkout=cancelled`,
      externalCustomerId: uid,
      ...(email ? { customerEmail: email } : {}),
    });

    return NextResponse.json({
      sessionId: session.id,
      url: session.url,
    });
  } catch (error) {
    return authErrorResponse(error, "POST /api/billing/checkout");
  }
}
