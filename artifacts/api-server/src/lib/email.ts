/**
 * Email notifications — uses Nodemailer with any SMTP provider (Gmail default).
 *
 * Required env vars:
 *   ADMIN_EMAIL   — where withdrawal alerts are delivered
 *   SMTP_USER     — SMTP login / sender address
 *   SMTP_PASS     — SMTP password or Gmail App Password
 *
 * Optional env vars (defaults to Gmail STARTTLS):
 *   SMTP_HOST     — default: smtp.gmail.com
 *   SMTP_PORT     — default: 587
 */

import nodemailer from "nodemailer";
import { logger } from "./logger";

function createTransport() {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) return null;

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: { user, pass },
  });
}

// ── Withdrawal request notification ──────────────────────────────────────────

export interface WithdrawalEmailParams {
  requestId:          string;
  requestedAt:        Date;
  // Host
  displayName:        string;
  email:              string | null;
  firebaseUid:        string;
  // KYC
  legalName:          string;
  bankAccountMasked:  string;
  bankIfsc:           string;
  bankName:           string | null;
  bankBranch:         string | null;
  bankCity:           string | null;
  accountType:        string;
  // Amount
  coins:              number;
  amountInr:          number;
}

function formatINR(n: number): string {
  return new Intl.NumberFormat("en-IN", {
    style:    "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(n);
}

function buildWithdrawalHtml(p: WithdrawalEmailParams): string {
  const dateStr = p.requestedAt.toLocaleString("en-IN", {
    timeZone:    "Asia/Kolkata",
    dateStyle:   "full",
    timeStyle:   "medium",
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Withdrawal Request — Flink Aroha</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 12px rgba(0,0,0,.08);">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#d946ef 0%,#f97316 100%);padding:28px 32px;">
              <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:2px;color:rgba(255,255,255,.75);text-transform:uppercase;">Flink Aroha · Admin Alert</p>
              <h1 style="margin:8px 0 0;font-size:22px;color:#ffffff;">💸 New Withdrawal Request</h1>
            </td>
          </tr>

          <!-- Amount highlight -->
          <tr>
            <td style="padding:28px 32px 0;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#fdf4ff;border:1px solid #e879f9;border-radius:10px;padding:20px;">
                <tr>
                  <td>
                    <p style="margin:0 0 4px;font-size:12px;color:#a21caf;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Amount Requested</p>
                    <p style="margin:0;font-size:36px;font-weight:700;color:#7e22ce;">${formatINR(p.amountInr)}</p>
                    <p style="margin:4px 0 0;font-size:14px;color:#9333ea;">${p.coins.toLocaleString("en-IN")} coins × ₹0.40 per coin</p>
                  </td>
                  <td align="right" style="vertical-align:top;">
                    <p style="margin:0;font-size:11px;color:#a21caf;">Request ID</p>
                    <p style="margin:2px 0 0;font-size:13px;font-weight:700;font-family:monospace;color:#6b21a8;">#${p.requestId}</p>
                    <p style="margin:8px 0 0;font-size:11px;color:#a21caf;">Requested at</p>
                    <p style="margin:2px 0 0;font-size:11px;color:#6b21a8;">${dateStr} IST</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Host details -->
          <tr>
            <td style="padding:24px 32px 0;">
              <p style="margin:0 0 12px;font-size:12px;font-weight:700;color:#71717a;text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid #f4f4f5;padding-bottom:8px;">👤 Host Details</p>
              <table width="100%" cellpadding="4" cellspacing="0">
                <tr>
                  <td width="40%" style="font-size:13px;color:#71717a;">Display Name</td>
                  <td style="font-size:13px;font-weight:600;color:#18181b;">${escHtml(p.displayName)}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#71717a;">Legal Name (KYC)</td>
                  <td style="font-size:13px;font-weight:600;color:#18181b;">${escHtml(p.legalName)}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#71717a;">Email</td>
                  <td style="font-size:13px;color:#18181b;">${p.email ? `<a href="mailto:${escHtml(p.email)}" style="color:#9333ea;">${escHtml(p.email)}</a>` : "—"}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#71717a;">Firebase UID</td>
                  <td style="font-size:12px;font-family:monospace;color:#52525b;">${escHtml(p.firebaseUid)}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Bank details -->
          <tr>
            <td style="padding:24px 32px 0;">
              <p style="margin:0 0 12px;font-size:12px;font-weight:700;color:#71717a;text-transform:uppercase;letter-spacing:1px;border-bottom:1px solid #f4f4f5;padding-bottom:8px;">🏦 Bank Details — Pay via RTGS / NEFT / IMPS</p>
              <table width="100%" cellpadding="4" cellspacing="0">
                <tr>
                  <td width="40%" style="font-size:13px;color:#71717a;">Account Number</td>
                  <td style="font-size:15px;font-weight:700;font-family:monospace;color:#18181b;letter-spacing:1px;">${escHtml(p.bankAccountMasked)}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#71717a;">IFSC Code</td>
                  <td style="font-size:15px;font-weight:700;font-family:monospace;color:#18181b;">${escHtml(p.bankIfsc)}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#71717a;">Bank</td>
                  <td style="font-size:13px;font-weight:600;color:#18181b;">${p.bankName ? escHtml(p.bankName) : "—"}${p.bankBranch ? ` &mdash; ${escHtml(p.bankBranch)}` : ""}${p.bankCity ? `, ${escHtml(p.bankCity)}` : ""}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#71717a;">Account Type</td>
                  <td style="font-size:13px;color:#18181b;text-transform:capitalize;">${escHtml(p.accountType)}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#71717a;">Beneficiary Name</td>
                  <td style="font-size:13px;font-weight:600;color:#18181b;">${escHtml(p.legalName)}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Action reminder -->
          <tr>
            <td style="padding:24px 32px;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#fefce8;border:1px solid #fde047;border-radius:10px;padding:16px 20px;">
                <tr>
                  <td>
                    <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#854d0e;">⚠️ Action Required</p>
                    <p style="margin:0;font-size:13px;color:#713f12;line-height:1.6;">
                      1. Transfer <strong>${formatINR(p.amountInr)}</strong> to the bank account above via RTGS / NEFT / IMPS from your net banking.<br />
                      2. Add the Narration / Remarks: <strong>Flink Aroha Payout #${p.requestId}</strong><br />
                      3. After transfer, go to <strong>Admin → Withdrawals</strong> and mark this request as <em>Completed</em>.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:0 32px 28px;">
              <p style="margin:0;font-size:11px;color:#a1a1aa;text-align:center;">
                This is an automated notification from Flink Aroha. Do not reply to this email.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildWithdrawalText(p: WithdrawalEmailParams): string {
  const dateStr = p.requestedAt.toLocaleString("en-IN", {
    timeZone:  "Asia/Kolkata",
    dateStyle: "full",
    timeStyle: "medium",
  });
  return [
    "FLINK AROHA — NEW WITHDRAWAL REQUEST",
    "=".repeat(44),
    "",
    `Request ID  : #${p.requestId}`,
    `Requested   : ${dateStr} IST`,
    "",
    "AMOUNT",
    `  ${formatINR(p.amountInr)}  (${p.coins.toLocaleString("en-IN")} coins × ₹0.40)`,
    "",
    "HOST DETAILS",
    `  Display Name  : ${p.displayName}`,
    `  Legal Name    : ${p.legalName}`,
    `  Email         : ${p.email ?? "—"}`,
    `  Firebase UID  : ${p.firebaseUid}`,
    "",
    "BANK DETAILS — pay via RTGS / NEFT / IMPS",
    `  Beneficiary   : ${p.legalName}`,
    `  Account No.   : ${p.bankAccountMasked}`,
    `  IFSC          : ${p.bankIfsc}`,
    `  Bank          : ${[p.bankName, p.bankBranch, p.bankCity].filter(Boolean).join(" — ") || "—"}`,
    `  Account Type  : ${p.accountType}`,
    "",
    "ACTION REQUIRED",
    `  1. Transfer ${formatINR(p.amountInr)} via RTGS/NEFT/IMPS from net banking.`,
    `  2. Narration/Remarks: Flink Aroha Payout #${p.requestId}`,
    "  3. Mark request as Completed in Admin → Withdrawals.",
    "",
    "— Flink Aroha automated alert",
  ].join("\n");
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function sendWithdrawalNotification(params: WithdrawalEmailParams): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) {
    logger.warn("ADMIN_EMAIL not set — skipping withdrawal notification email");
    return;
  }

  const transport = createTransport();
  if (!transport) {
    logger.warn("SMTP_USER / SMTP_PASS not set — skipping withdrawal notification email");
    return;
  }

  try {
    await transport.sendMail({
      from:    `"Flink Aroha Admin" <${process.env.SMTP_USER}>`,
      to:      adminEmail,
      subject: `💸 Withdrawal Request #${params.requestId} — ${formatINR(params.amountInr)} — ${params.displayName}`,
      text:    buildWithdrawalText(params),
      html:    buildWithdrawalHtml(params),
    });
    logger.info({ requestId: params.requestId, adminEmail }, "Withdrawal notification email sent");
  } catch (err) {
    logger.error({ err, requestId: params.requestId }, "Failed to send withdrawal notification email (non-fatal)");
  }
}
