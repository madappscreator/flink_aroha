import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, userKycTable } from "@workspace/db";
import { SubmitKycBody, GetKycStatusQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

const PAN_REGEX     = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_REGEX    = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_REGEX = /^[0-9]{6,18}$/;

// ── Firestore mirror ──────────────────────────────────────────────────────────
// Writes KYC data to Firestore `users/{uid}` document as a nested `kyc` map,
// satisfying the requirement: "Store KYC data in Firestore under users/{uid}/kyc".
const FS_PROJECT = process.env.FIREBASE_PROJECT_ID;
const FS_KEY     = process.env.FIREBASE_API_KEY;
const FS_BASE    = FS_PROJECT
  ? `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`
  : null;

async function mirrorKycToFirestore(opts: {
  uid: string;
  status: string;
  fullName: string;
  panNumber: string;
  bankAccountNumber: string;
  ifscCode: string;
  upiId: string | null;
}): Promise<void> {
  if (!FS_BASE || !FS_KEY) return;

  // PATCH users/{uid} using updateMask so we only touch the kyc field.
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
              panNumber:         { stringValue: opts.panNumber },
              bankAccountNumber: { stringValue: opts.bankAccountNumber },
              ifscCode:          { stringValue: opts.ifscCode },
              upiId:             { stringValue: opts.upiId ?? "" },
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
    submitted: false,
    status: null,
    fullName: null,
    bankAccountNumber: null,
    ifscCode: null,
    upiId: null,
    panNumber: null,
    rejectionReason: null,
    createdAt: null,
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
    bankAccountNumber: kyc.bankAccountNumber,
    ifscCode:          kyc.ifscCode,
    upiId:             kyc.upiId,
    panNumber:         kyc.panNumber,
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

  const { firebaseUid, fullName, bankAccountNumber, ifscCode, panNumber, upiId } =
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

  const cleanFullName = fullName.trim();
  const cleanIfsc     = ifscCode.trim().toUpperCase();
  const cleanPan      = panNumber.trim().toUpperCase();
  const cleanAccount  = bankAccountNumber.trim();
  const cleanUpi      = upiId?.trim() || null;

  if (cleanFullName.length < 2) {
    res.status(400).json({ error: "Please enter your full legal name" });
    return;
  }
  if (!PAN_REGEX.test(cleanPan)) {
    res.status(400).json({ error: "Invalid PAN number. Format: ABCDE1234F" });
    return;
  }
  if (!IFSC_REGEX.test(cleanIfsc)) {
    res.status(400).json({ error: "Invalid IFSC code. Format: ABCD0123456" });
    return;
  }
  if (!ACCOUNT_REGEX.test(cleanAccount)) {
    res.status(400).json({ error: "Invalid bank account number" });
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
        bankAccountNumber: cleanAccount,
        ifscCode:          cleanIfsc,
        panNumber:         cleanPan,
        upiId:             cleanUpi,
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
        bankAccountNumber: cleanAccount,
        ifscCode:          cleanIfsc,
        panNumber:         cleanPan,
        upiId:             cleanUpi,
      })
      .returning();
  }

  // Mirror to Firestore users/{uid} → kyc field (non-fatal)
  mirrorKycToFirestore({
    uid:               firebaseUid,
    status:            "pending",
    fullName:          cleanFullName,
    panNumber:         cleanPan,
    bankAccountNumber: cleanAccount,
    ifscCode:          cleanIfsc,
    upiId:             cleanUpi,
  });

  res.json({
    firebaseUid:       row.firebaseUid,
    submitted:         true,
    status:            row.status,
    fullName:          row.fullName,
    bankAccountNumber: row.bankAccountNumber,
    ifscCode:          row.ifscCode,
    upiId:             row.upiId,
    panNumber:         row.panNumber,
    rejectionReason:   row.rejectionReason,
    createdAt:         row.createdAt.toISOString(),
  });
});

export default router;
