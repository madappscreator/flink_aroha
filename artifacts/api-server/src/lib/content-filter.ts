export type BlockReason =
  | "phone_number"
  | "upi_id"
  | "whatsapp"
  | "instagram_handle"
  | "instagram_keyword"
  | "telegram";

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
  // WhatsApp variants
  {
    reason: "whatsapp",
    pattern: /\b(whatsapp|watsapp)\b|wa\.me/i,
  },
  // Instagram keywords
  {
    reason: "instagram_keyword",
    pattern: /\b(instagram|insta)\b/i,
  },
  // @handle pattern (catches social handles; min 3 chars to reduce false positives)
  {
    reason: "instagram_handle",
    pattern: /@[a-zA-Z0-9_.]{3,}/,
  },
  // Telegram
  {
    reason: "telegram",
    pattern: /\b(telegram)\b|t\.me\//i,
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
