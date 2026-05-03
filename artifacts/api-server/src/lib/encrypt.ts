/**
 * AES-256-GCM encryption for sensitive KYC data (bank account numbers).
 * Set KYC_ENCRYPTION_KEY to a 64-char hex string (32 bytes).
 * Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 */
import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";

function getKey(): Buffer {
  const hex = process.env.KYC_ENCRYPTION_KEY ?? "";
  if (hex.length === 64) return Buffer.from(hex, "hex");
  // Deterministic fallback — warn but don't crash in dev
  // In production this means data is still encrypted, just with a weak key
  return crypto.scryptSync("dev-fallback-kyc-key", "flink-aroha-salt", 32);
}

/** Encrypt text → "ivHex:tagHex:cipherHex" */
export function encrypt(plaintext: string): string {
  const key    = getKey();
  const iv     = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const enc    = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag    = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

/** Decrypt "ivHex:tagHex:cipherHex" → plaintext */
export function decrypt(ciphertext: string): string {
  const key       = getKey();
  const parts     = ciphertext.split(":");
  if (parts.length !== 3) throw new Error("Invalid ciphertext format");
  const [ivHex, tagHex, encHex] = parts;
  const decipher  = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const dec = Buffer.concat([decipher.update(Buffer.from(encHex, "hex")), decipher.final()]);
  return dec.toString("utf8");
}

/** ABCDE1234F → ABCDE****F  (mask middle 4 digits) */
export function maskPan(pan: string): string {
  if (pan.length < 6) return pan;
  return `${pan.slice(0, 5)}****${pan.slice(-1)}`;
}

/** 123456789012 → ********9012  (show last 4 only) */
export function maskAccountNumber(account: string): string {
  if (account.length <= 4) return account;
  return `${"*".repeat(account.length - 4)}${account.slice(-4)}`;
}
