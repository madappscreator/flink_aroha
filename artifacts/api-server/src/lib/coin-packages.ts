export const COIN_PACKAGES = [
  { id: "pkg_49",  inr: 49,  paise: 4900,  coins: 50,   bonusPct: 0,  label: "Starter" },
  { id: "pkg_99",  inr: 99,  paise: 9900,  coins: 110,  bonusPct: 10, label: "Basic" },
  { id: "pkg_299", inr: 299, paise: 29900, coins: 360,  bonusPct: 20, label: "Popular", badge: "Most Popular" },
  { id: "pkg_499", inr: 499, paise: 49900, coins: 650,  bonusPct: 30, label: "Value" },
  { id: "pkg_999", inr: 999, paise: 99900, coins: 1400, bonusPct: 40, label: "Pro" },
] as const;

export type CoinPackage = (typeof COIN_PACKAGES)[number];

export const COIN_TO_INR    = 0.40; // ₹0.40 per coin (host payout rate)
export const PLATFORM_SHARE = 0.60; // platform keeps 60% of all coins earned
