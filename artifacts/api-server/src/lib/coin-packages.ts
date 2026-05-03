export const COIN_PACKAGES = [
  { id: "pkg_099",  usd: 0.99,  coins: 100,  bonusPct: 0,  label: "Starter" },
  { id: "pkg_199",  usd: 1.99,  coins: 210,  bonusPct: 5,  label: "Basic" },
  { id: "pkg_499",  usd: 4.99,  coins: 550,  bonusPct: 10, label: "Popular", badge: "Most Popular" },
  { id: "pkg_999",  usd: 9.99,  coins: 1150, bonusPct: 15, label: "Value" },
  { id: "pkg_1999", usd: 19.99, coins: 2400, bonusPct: 20, label: "Pro" },
] as const;

export type CoinPackage = (typeof COIN_PACKAGES)[number];

export const COIN_TO_USD = 0.01; // 1 coin = $0.01 (host payout rate)
