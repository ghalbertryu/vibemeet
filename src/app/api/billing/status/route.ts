import { connection, NextResponse } from "next/server";
import { authErrorResponse, verifyRequestUser } from "@/lib/auth-server";
import { getRecurServerClient, PRO_PLANS } from "@/lib/recur-server";

export async function GET(request: Request) {
  await connection();
  try {
    const { uid, email } = await verifyRequestUser(request);

    if (!process.env.RECUR_SECRET_KEY?.trim()) {
      return NextResponse.json({
        isPro: false,
        activeCycle: null,
        entitlement: null,
        configured: false,
      });
    }

    const recur = getRecurServerClient();
    const { entitlements } = await recur.entitlements.list({
      customer: {
        externalId: uid,
        ...(email ? { email } : {}),
      },
    });

    const proEntitlement = entitlements.find(
      (e) =>
        (e.product === PRO_PLANS.monthly.slug ||
          e.product === PRO_PLANS.yearly.slug ||
          e.productId === PRO_PLANS.monthly.productId ||
          e.productId === PRO_PLANS.yearly.productId) &&
        (e.status === "active" ||
          e.status === "trialing" ||
          e.status === "past_due" ||
          e.status === "canceled"),
    );

    const activeCycle = proEntitlement
      ? proEntitlement.product === PRO_PLANS.yearly.slug ||
        proEntitlement.productId === PRO_PLANS.yearly.productId
        ? "yearly"
        : "monthly"
      : null;

    return NextResponse.json({
      isPro: Boolean(proEntitlement),
      activeCycle,
      entitlement: proEntitlement ?? null,
      configured: true,
    });
  } catch (error) {
    return authErrorResponse(error, "GET /api/billing/status");
  }
}
