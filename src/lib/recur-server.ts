import { Recur } from "recur-tw/server";

export type ProBillingCycle = "monthly" | "yearly";

export const PRO_PLANS: Record<
  ProBillingCycle,
  {
    productId: string;
    slug: string;
    name: string;
    price: number;
    intervalLabel: string;
  }
> = {
  monthly: {
    productId:
      process.env.NEXT_PUBLIC_RECUR_PRO_MONTHLY_ID?.trim() ||
      "varpgxd5h4h7t645268606jh",
    slug: "vibemeet-pro-monthly",
    name: "VibeMeet Pro 月費方案",
    price: 100,
    intervalLabel: "月",
  },
  yearly: {
    productId:
      process.env.NEXT_PUBLIC_RECUR_PRO_YEARLY_ID?.trim() ||
      "h354huh5mtwm2bv4t5nrfm2c",
    slug: "vibemeet-pro-yearly",
    name: "VibeMeet Pro 年費方案",
    price: 1000,
    intervalLabel: "年",
  },
};

export function getRecurServerClient(): Recur {
  const secretKey = process.env.RECUR_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error(
      "尚未設定 RECUR_SECRET_KEY，請先在 .env.local 填入後重啟伺服器。",
    );
  }
  return new Recur(secretKey);
}
