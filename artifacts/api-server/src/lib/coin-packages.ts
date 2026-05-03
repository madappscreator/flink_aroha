export const COIN_PACKAGES = [
  { id: "pkg_49",  inr: 49,  coins: 50,   bonusPct: 0,  label: "Starter" },
  { id: "pkg_99",  inr: 99,  coins: 100,  bonusPct: 10, label: "Basic" },
  { id: "pkg_299", inr: 299, coins: 300,  bonusPct: 20, label: "Popular", badge: "Most Popular" },
  { id: "pkg_499", inr: 499, coins: 500,  bonusPct: 30, label: "Value" },
  { id: "pkg_999", inr: 999, coins: 1000, bonusPct: 40, label: "Pro" },
] as const;

export type CoinPackage = (typeof COIN_PACKAGES)[number];

export const COIN_TO_INR = 0.50; // ₹0.50 per coin (host payout rate)
