export type BlockReason =
  | "phone_number"
  | "upi_id"
  | "whatsapp"
  | "instagram"
  | "telegram"
  | "snapchat";

export interface FilterResult {
  blocked: false;
}
export interface FilterBlocked {
  blocked: true;
  reason: BlockReason;
  matchedText: string;
}
export type ContentFilterResult = FilterResult | FilterBlocked;

// Patterns checked in order — first match wins.
const RULES: Array<{ reason: BlockReason; pattern: RegExp }> = [
  // Indian mobile numbers: optional +91 / 0 prefix, then 6-9 start, 9 more digits.
  {
    reason: "phone_number",
    pattern: /(\+91[\s\-]?|0[\s\-]?)?[6-9]\d{9}/,
  },
  // UPI IDs: anything@<known-upi-handle>
  {
    reason: "upi_id",
    pattern:
      /[\w.\-]+@(paytm|upi|ybl|okaxis|okicici|okhdfcbank|oksbi|ibl|axisbank|sbi|hdfcbank|icici|apl|gpay|freecharge|mobikwik|airtelpaymentsbank|airtel|postbank|indus|waicici|idfcbank|federal|kotak|bob|pnb|ubi|jiomoney)\b/i,
  },
  // WhatsApp — name variants, wa.me short-link, whats.app domain
  {
    reason: "whatsapp",
    pattern: /\b(whatsapp|watsapp)\b|wa\.me|whats\.app/i,
  },
  // Instagram — keyword, handle shorthand (ig: / ig= / ig@), or @handle
  {
    reason: "instagram",
    pattern: /\b(instagram|insta(gram)?)\b|ig\s*[:=@]|@[a-zA-Z0-9_.]{3,}/i,
  },
  // Telegram — keyword or t.me/ link
  {
    reason: "telegram",
    pattern: /\b(telegram)\b|t\.me\//i,
  },
  // Snapchat — keyword or snap: / snap= / snap@ shorthands
  {
    reason: "snapchat",
    pattern: /\b(snapchat)\b|snap\s*[:=@]/i,
  },
];

export function filterContent(text: string): ContentFilterResult {
  for (const { reason, pattern } of RULES) {
    const match = pattern.exec(text);
    if (match) {
      return { blocked: true, reason, matchedText: match[0] };
    }
  }
  return { blocked: false };
}

export const BLOCK_MESSAGE =
  "Sharing personal contact information is not allowed on this platform.";
