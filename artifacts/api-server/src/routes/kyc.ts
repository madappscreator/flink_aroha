import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, userKycTable } from "@workspace/db";
import { SubmitKycBody, GetKycStatusQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_REGEX = /^[0-9]{6,18}$/;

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
    firebaseUid: kyc.firebaseUid,
    submitted: true,
    status: kyc.status,
    fullName: kyc.fullName,
    bankAccountNumber: kyc.bankAccountNumber,
    ifscCode: kyc.ifscCode,
    upiId: kyc.upiId,
    panNumber: kyc.panNumber,
    rejectionReason: kyc.rejectionReason,
    createdAt: kyc.createdAt.toISOString(),
  });
});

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

  // KYC is only meaningful for host (female) accounts who can withdraw.
  if (user.gender !== "female") {
    res.status(403).json({
      error: "KYC is only required for host accounts",
    });
    return;
  }

  const cleanFullName = fullName.trim();
  const cleanIfsc = ifscCode.trim().toUpperCase();
  const cleanPan = panNumber.trim().toUpperCase();
  const cleanAccount = bankAccountNumber.trim();
  const cleanUpi = upiId?.trim() || null;

  if (cleanFullName.length < 2) {
    res.status(400).json({ error: "Please enter your full legal name" });
    return;
  }
  if (!PAN_REGEX.test(cleanPan)) {
    res.status(400).json({
      error: "Invalid PAN number. Format: ABCDE1234F",
    });
    return;
  }
  if (!IFSC_REGEX.test(cleanIfsc)) {
    res.status(400).json({
      error: "Invalid IFSC code. Format: ABCD0123456",
    });
    return;
  }
  if (!ACCOUNT_REGEX.test(cleanAccount)) {
    res.status(400).json({
      error: "Invalid bank account number",
    });
    return;
  }

  const [existing] = await db
    .select()
    .from(userKycTable)
    .where(eq(userKycTable.firebaseUid, firebaseUid));

  // Block edits while a submission is pending or already verified. Allow
  // resubmission only after a rejection.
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
        fullName: cleanFullName,
        bankAccountNumber: cleanAccount,
        ifscCode: cleanIfsc,
        panNumber: cleanPan,
        upiId: cleanUpi,
        status: "pending",
        rejectionReason: null,
        updatedAt: new Date(),
      })
      .where(eq(userKycTable.firebaseUid, firebaseUid))
      .returning();
  } else {
    [row] = await db
      .insert(userKycTable)
      .values({
        firebaseUid,
        fullName: cleanFullName,
        bankAccountNumber: cleanAccount,
        ifscCode: cleanIfsc,
        panNumber: cleanPan,
        upiId: cleanUpi,
      })
      .returning();
  }

  res.json({
    firebaseUid: row.firebaseUid,
    submitted: true,
    status: row.status,
    fullName: row.fullName,
    bankAccountNumber: row.bankAccountNumber,
    ifscCode: row.ifscCode,
    upiId: row.upiId,
    panNumber: row.panNumber,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt.toISOString(),
  });
});

export default router;
