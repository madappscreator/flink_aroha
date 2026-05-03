import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, userKycTable } from "@workspace/db";
import { SubmitKycBody, GetKycStatusQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

const FS_PROJECT = process.env.FIREBASE_PROJECT_ID;
const FS_KEY     = process.env.FIREBASE_API_KEY;
const FS_BASE    = FS_PROJECT
  ? `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`
  : null;

async function mirrorKycToFirestore(opts: {
  uid: string;
  status: string;
  fullName: string;
  countryCode: string;
  bankAccountNumber: string;
  payoutInfo: string;
  payoutEmail: string | null;
}): Promise<void> {
  if (!FS_BASE || !FS_KEY) return;

  const url =
    `${FS_BASE}/users/${opts.uid}` +
    `?updateMask.fieldPaths=kyc&key=${FS_KEY}`;

  await fetch(url, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        kyc: {
          mapValue: {
            fields: {
              status:            { stringValue: opts.status },
              fullName:          { stringValue: opts.fullName },
              countryCode:       { stringValue: opts.countryCode },
              bankAccountNumber: { stringValue: opts.bankAccountNumber },
              payoutInfo:        { stringValue: opts.payoutInfo },
              payoutEmail:       { stringValue: opts.payoutEmail ?? "" },
              submittedAt:       { timestampValue: new Date().toISOString() },
            },
          },
        },
      },
    }),
  }).catch(() => {}); // non-fatal mirror
}

function emptyKyc(firebaseUid: string) {
  return {
    firebaseUid,
    submitted:         false,
    status:            null,
    fullName:          null,
    countryCode:       null,
    bankAccountNumber: null,
    payoutInfo:        null,
    payoutEmail:       null,
    rejectionReason:   null,
    createdAt:         null,
  };
}

// ── GET /kyc/status ───────────────────────────────────────────────────────────
router.get("/kyc/status", async (req, res): Promise<void> => {
  const parsed = GetKycStatusQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { firebaseUid } = parsed.data;

  const [kyc] = await db
    .select()
    .from(userKycTable)
    .where(eq(userKycTable.firebaseUid, firebaseUid));

  if (!kyc) {
    res.json(emptyKyc(firebaseUid));
    return;
  }

  res.json({
    firebaseUid:       kyc.firebaseUid,
    submitted:         true,
    status:            kyc.status,
    fullName:          kyc.fullName,
    countryCode:       kyc.countryCode,
    bankAccountNumber: kyc.bankAccountNumber,
    payoutInfo:        kyc.payoutInfo,
    payoutEmail:       kyc.payoutEmail,
    rejectionReason:   kyc.rejectionReason,
    createdAt:         kyc.createdAt.toISOString(),
  });
});

// ── POST /kyc/submit ──────────────────────────────────────────────────────────
router.post("/kyc/submit", async (req, res): Promise<void> => {
  const parsed = SubmitKycBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { firebaseUid, fullName, countryCode, bankAccountNumber, payoutInfo, payoutEmail } =
    parsed.data;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (user.gender !== "female") {
    res.status(403).json({ error: "KYC is only required for host accounts" });
    return;
  }

  const cleanFullName    = fullName.trim();
  const cleanCountry     = (countryCode ?? "").trim();
  const cleanBankAccount = (bankAccountNumber ?? "").trim();
  const cleanPayoutInfo  = (payoutInfo ?? "").trim();
  const cleanPayoutEmail = payoutEmail?.trim() || null;

  if (cleanFullName.length < 2) {
    res.status(400).json({ error: "Please enter your full legal name" });
    return;
  }

  if (!cleanCountry) {
    res.status(400).json({ error: "Please enter your country" });
    return;
  }

  // Must have at least a payout email OR bank account + payout info (SWIFT/BIC)
  const hasPayoutEmail = !!cleanPayoutEmail;
  const hasBankWire    = !!(cleanBankAccount && cleanPayoutInfo);

  if (!hasPayoutEmail && !hasBankWire) {
    res.status(400).json({
      error: "Please provide either a payout email or bank account details (account number + SWIFT/BIC code)",
    });
    return;
  }

  const [existing] = await db
    .select()
    .from(userKycTable)
    .where(eq(userKycTable.firebaseUid, firebaseUid));

  if (existing && existing.status !== "rejected") {
    res.status(409).json({
      error:
        existing.status === "verified"
          ? "Your KYC is already verified."
          : "Your KYC is already submitted and pending review.",
    });
    return;
  }

  let row;
  if (existing) {
    [row] = await db
      .update(userKycTable)
      .set({
        fullName:          cleanFullName,
        countryCode:       cleanCountry,
        bankAccountNumber: cleanBankAccount,
        payoutInfo:        cleanPayoutInfo,
        payoutEmail:       cleanPayoutEmail,
        status:            "pending",
        rejectionReason:   null,
        updatedAt:         new Date(),
      })
      .where(eq(userKycTable.firebaseUid, firebaseUid))
      .returning();
  } else {
    [row] = await db
      .insert(userKycTable)
      .values({
        firebaseUid,
        fullName:          cleanFullName,
        countryCode:       cleanCountry,
        bankAccountNumber: cleanBankAccount,
        payoutInfo:        cleanPayoutInfo,
        payoutEmail:       cleanPayoutEmail,
      })
      .returning();
  }

  mirrorKycToFirestore({
    uid:               firebaseUid,
    status:            "pending",
    fullName:          cleanFullName,
    countryCode:       cleanCountry,
    bankAccountNumber: cleanBankAccount,
    payoutInfo:        cleanPayoutInfo,
    payoutEmail:       cleanPayoutEmail,
  });

  res.json({
    firebaseUid:       row.firebaseUid,
    submitted:         true,
    status:            row.status,
    fullName:          row.fullName,
    countryCode:       row.countryCode,
    bankAccountNumber: row.bankAccountNumber,
    payoutInfo:        row.payoutInfo,
    payoutEmail:       row.payoutEmail,
    rejectionReason:   row.rejectionReason,
    createdAt:         row.createdAt.toISOString(),
  });
});

export default router;
