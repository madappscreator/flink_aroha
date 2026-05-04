import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, userKycTable, kycSubmissionsTable } from "@workspace/db";
import { getSupabaseClient, KYC_BUCKET } from "../lib/supabase";
import { verifyPan }         from "../lib/pan-verify";
import { verifyBankAccount } from "../lib/bank-verify";
import { nameMatchScore }    from "../lib/name-match";
import { maskPan, maskAccountNumber, encrypt } from "../lib/encrypt";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// ── Validation ────────────────────────────────────────────────────────────────
const PAN_RE   = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_RE  = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCNO_RE = /^[0-9]{9,18}$/;
const PIN_RE   = /^[1-9][0-9]{5}$/;
const ALLOWED_DOC_TYPES = ["pan_card", "selfie", "address_proof"] as const;

function ageFromDob(dob: string): number {
  const d   = new Date(dob);
  const now = new Date();
  let age   = now.getFullYear() - d.getFullYear();
  const m   = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

// ── Sync KYC status back to Postgres (for withdrawal checks) ─────────────────
async function syncToPostgres(opts: {
  firebaseUid:   string;
  fullName:      string;
  panNumber:     string;
  accountNumber: string;
  ifscCode:      string;
  upiId:         string;
  status:        string;
  rejectionReason?: string | null;
}): Promise<void> {
  const vals = {
    firebaseUid:       opts.firebaseUid,
    fullName:          opts.fullName,
    countryCode:       opts.panNumber,       // column: pan_number
    bankAccountNumber: opts.accountNumber,
    payoutInfo:        opts.ifscCode,        // column: ifsc_code
    payoutEmail:       opts.upiId || null,   // column: upi_id
    status:            opts.status,
    rejectionReason:   opts.rejectionReason ?? null,
    updatedAt:         new Date(),
  };
  const [existing] = await db.select({ id: userKycTable.id })
    .from(userKycTable)
    .where(eq(userKycTable.firebaseUid, opts.firebaseUid));
  if (existing) {
    await db.update(userKycTable).set(vals).where(eq(userKycTable.firebaseUid, opts.firebaseUid));
  } else {
    await db.insert(userKycTable).values(vals);
  }
}

// ── Helper: overall status from parts ────────────────────────────────────────
function computeOverallStatus(profile: Record<string, unknown> | null, bank: Record<string, unknown> | null, docs: Array<{ doc_type: string }>): string {
  if (!profile) return "not_started";
  const s = String(profile.status ?? "pending");
  if (s === "verified" || s === "rejected" || s === "under_review") return s;
  const hasPanCard = docs.some((d) => d.doc_type === "pan_card");
  const hasSelfie  = docs.some((d) => d.doc_type === "selfie");
  const hasBank    = !!bank;
  return hasPanCard && hasSelfie && hasBank ? "ready_to_submit" : "incomplete";
}

// ══════════════════════════════════════════════════════════════════════════════
// V3 ENDPOINTS — Postgres-native KYC (no Supabase required)
// ══════════════════════════════════════════════════════════════════════════════

// ── In-memory IFSC cache (1-hour TTL) ────────────────────────────────────────
interface IfscResult {
  valid:    boolean;
  bankName: string | null;
  branch:   string | null;
  city:     string | null;
  state:    string | null;
  address:  string | null;
}
const ifscCache = new Map<string, { data: IfscResult; expiresAt: number }>();

// GET /kyc/ifsc/:code — server-side IFSC lookup with caching
router.get("/kyc/ifsc/:code", async (req, res): Promise<void> => {
  const code = String(req.params.code ?? "").toUpperCase().trim();
  if (!IFSC_RE.test(code)) {
    res.status(400).json({ valid: false, error: "Invalid IFSC format — expected like SBIN0001234" });
    return;
  }

  const cached = ifscCache.get(code);
  if (cached && cached.expiresAt > Date.now()) {
    res.json(cached.data);
    return;
  }

  try {
    const upstream = await fetch(`https://ifsc.razorpay.com/${code}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (upstream.status === 404) {
      const notFound: IfscResult = { valid: false, bankName: null, branch: null, city: null, state: null, address: null };
      res.json(notFound);
      return;
    }
    if (!upstream.ok) throw new Error(`Upstream ${upstream.status}`);
    const raw = await upstream.json() as Record<string, string>;
    const result: IfscResult = {
      valid:    true,
      bankName: raw.BANK    ?? null,
      branch:   raw.BRANCH  ?? null,
      city:     raw.CITY    ?? null,
      state:    raw.STATE   ?? null,
      address:  raw.ADDRESS ?? null,
    };
    ifscCache.set(code, { data: result, expiresAt: Date.now() + 60 * 60 * 1000 });
    res.json(result);
  } catch (err) {
    logger.warn({ err, code }, "IFSC lookup failed");
    res.status(503).json({ valid: false, error: "IFSC lookup service unavailable — please try again" });
  }
});

// GET /kyc/v3/status — check submission status from Postgres
router.get("/kyc/v3/status", async (req, res): Promise<void> => {
  const uid = String(req.query.firebaseUid ?? "");
  if (!uid) { res.status(400).json({ error: "firebaseUid required" }); return; }

  const [row] = await db
    .select({
      id:               kycSubmissionsTable.id,
      status:           kycSubmissionsTable.status,
      legalName:        kycSubmissionsTable.legalName,
      panMasked:        kycSubmissionsTable.panMasked,
      bankAccountMasked:kycSubmissionsTable.bankAccountMasked,
      bankIfsc:         kycSubmissionsTable.bankIfsc,
      bankName:         kycSubmissionsTable.bankName,
      accountType:      kycSubmissionsTable.accountType,
      rejectionReason:  kycSubmissionsTable.rejectionReason,
      submittedAt:      kycSubmissionsTable.submittedAt,
      reviewedAt:       kycSubmissionsTable.reviewedAt,
    })
    .from(kycSubmissionsTable)
    .where(eq(kycSubmissionsTable.userId, uid));

  if (!row) {
    res.json({ submitted: false, status: null });
    return;
  }

  res.json({
    submitted:         true,
    id:                row.id,
    status:            row.status,
    legalName:         row.legalName,
    panMasked:         row.panMasked,
    bankAccountMasked: row.bankAccountMasked,
    bankIfsc:          row.bankIfsc,
    bankName:          row.bankName,
    accountType:       row.accountType,
    rejectionReason:   row.rejectionReason,
    submittedAt:       row.submittedAt.toISOString(),
    reviewedAt:        row.reviewedAt?.toISOString() ?? null,
  });
});

// POST /kyc/v3/submit — store encrypted KYC data in Postgres
router.post("/kyc/v3/submit", async (req, res): Promise<void> => {
  const {
    firebaseUid,
    legalName,
    dob,
    panNumber,
    bankAccountNumber,
    confirmAccountNumber,
    bankIfsc,
    accountType,
    bankName,
    bankBranch,
    bankCity,
  } = req.body as Record<string, string>;

  if (!firebaseUid || !legalName || !dob || !panNumber || !bankAccountNumber || !bankIfsc) {
    res.status(400).json({ error: "All required fields must be provided" });
    return;
  }

  // Validate user exists and is a host
  const [user] = await db
    .select({ gender: usersTable.gender })
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  if (user.gender !== "female") { res.status(403).json({ error: "KYC is only required for host accounts" }); return; }

  // Validate PAN
  const cleanPan = panNumber.trim().toUpperCase();
  if (!PAN_RE.test(cleanPan)) {
    res.status(400).json({ error: "Invalid PAN format — expected like ABCDE1234F" });
    return;
  }

  // Validate DOB / age
  const age = ageFromDob(dob);
  if (isNaN(age) || age < 18) {
    res.status(400).json({ error: "You must be at least 18 years old" });
    return;
  }

  // Validate bank account
  const cleanAcc  = bankAccountNumber.replace(/\s/g, "");
  const cleanConf = (confirmAccountNumber ?? "").replace(/\s/g, "");
  if (!ACCNO_RE.test(cleanAcc)) {
    res.status(400).json({ error: "Bank account number must be 9–18 digits" });
    return;
  }
  if (cleanConf && cleanConf !== cleanAcc) {
    res.status(400).json({ error: "Account numbers do not match" });
    return;
  }

  // Validate IFSC
  const cleanIfsc = bankIfsc.trim().toUpperCase();
  if (!IFSC_RE.test(cleanIfsc)) {
    res.status(400).json({ error: "Invalid IFSC code — expected like SBIN0001234" });
    return;
  }

  // Check for existing submission
  const [existing] = await db
    .select({ id: kycSubmissionsTable.id, status: kycSubmissionsTable.status })
    .from(kycSubmissionsTable)
    .where(eq(kycSubmissionsTable.userId, firebaseUid));

  if (existing?.status === "verified") {
    res.status(409).json({ error: "Your KYC is already verified" });
    return;
  }
  if (existing?.status === "pending") {
    res.status(409).json({ error: "Your KYC is already under review — please wait for admin approval" });
    return;
  }

  const now = new Date();

  const vals = {
    userId:            firebaseUid,
    legalName:         legalName.trim(),
    panNumber:         encrypt(cleanPan),
    panMasked:         maskPan(cleanPan),
    dob:               dob.trim(),
    bankAccountNumber: encrypt(cleanAcc),
    bankAccountMasked: maskAccountNumber(cleanAcc),
    bankIfsc:          cleanIfsc,
    bankName:          (bankName ?? "").trim() || null,
    bankBranch:        (bankBranch ?? "").trim() || null,
    bankCity:          (bankCity ?? "").trim() || null,
    accountType:       (accountType ?? "savings").trim(),
    status:            "pending",
    rejectionReason:   null,
    updatedAt:         now,
  };

  let row: typeof kycSubmissionsTable.$inferSelect;
  if (existing) {
    [row] = await db
      .update(kycSubmissionsTable)
      .set({ ...vals, submittedAt: now })
      .where(eq(kycSubmissionsTable.userId, firebaseUid))
      .returning();
  } else {
    [row] = await db
      .insert(kycSubmissionsTable)
      .values(vals)
      .returning();
  }

  // Mirror to user_kyc for withdrawal gate
  syncToPostgres({
    firebaseUid,
    fullName:      legalName.trim(),
    panNumber:     cleanPan,
    accountNumber: cleanAcc,
    ifscCode:      cleanIfsc,
    upiId:         "",
    status:        "pending",
  }).catch(() => {});

  logger.info({ firebaseUid, id: row.id }, "KYC v3 submission saved");

  res.json({
    ok:          true,
    id:          row.id,
    status:      row.status,
    legalName:   row.legalName,
    panMasked:   row.panMasked,
    submittedAt: row.submittedAt.toISOString(),
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// LEGACY ENDPOINTS (kept for backward compat with generated hooks)
// ══════════════════════════════════════════════════════════════════════════════

router.get("/kyc/status", async (req, res): Promise<void> => {
  const uid = String(req.query.firebaseUid ?? "");
  if (!uid) { res.status(400).json({ error: "firebaseUid required" }); return; }

  // Try Supabase first
  try {
    const sb = getSupabaseClient();
    const [profileRes, bankRes, docsRes] = await Promise.all([
      sb.from("kyc_profiles").select("*").eq("firebase_uid", uid).maybeSingle(),
      sb.from("bank_accounts").select("*").eq("firebase_uid", uid).maybeSingle(),
      sb.from("kyc_documents").select("doc_type").eq("firebase_uid", uid),
    ]);
    if (profileRes.data) {
      const p = profileRes.data as Record<string, unknown>;
      const b = bankRes.data as Record<string, unknown> | null;
      const docs = (docsRes.data ?? []) as Array<{ doc_type: string }>;
      res.json({
        firebaseUid:       uid,
        submitted:         true,
        status:            p.status,
        fullName:          p.full_name,
        countryCode:       p.pan_number,
        bankAccountNumber: b?.account_number ?? null,
        payoutInfo:        b?.ifsc_code ?? null,
        payoutEmail:       b?.upi_id ?? null,
        rejectionReason:   p.rejection_reason ?? null,
        createdAt:         p.created_at,
        docTypes:          docs.map((d) => d.doc_type),
        bankVerified:      b?.verified ?? false,
        overallStatus:     computeOverallStatus(p, b, docs),
      });
      return;
    }
  } catch {
    // fall through to Postgres
  }

  // Postgres fallback
  const [kyc] = await db.select().from(userKycTable).where(eq(userKycTable.firebaseUid, uid));
  if (!kyc) {
    res.json({ firebaseUid: uid, submitted: false, status: null, fullName: null, countryCode: null, bankAccountNumber: null, payoutInfo: null, payoutEmail: null, rejectionReason: null, createdAt: null, overallStatus: "not_started" });
    return;
  }
  res.json({
    firebaseUid:   kyc.firebaseUid,
    submitted:     true,
    status:        kyc.status,
    fullName:      kyc.fullName,
    countryCode:   kyc.countryCode,
    bankAccountNumber: kyc.bankAccountNumber,
    payoutInfo:    kyc.payoutInfo,
    payoutEmail:   kyc.payoutEmail,
    rejectionReason: kyc.rejectionReason,
    createdAt:     kyc.createdAt.toISOString(),
    overallStatus: kyc.status ?? "not_started",
  });
});

// Legacy submit
router.post("/kyc/submit", async (req, res): Promise<void> => {
  const { firebaseUid, fullName, countryCode, bankAccountNumber, payoutInfo, payoutEmail } = req.body as Record<string, string>;
  if (!firebaseUid || !fullName) { res.status(400).json({ error: "Missing required fields" }); return; }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.firebaseUid, firebaseUid));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  if (user.gender !== "female") { res.status(403).json({ error: "KYC is only required for host accounts" }); return; }

  const [existing] = await db.select().from(userKycTable).where(eq(userKycTable.firebaseUid, firebaseUid));
  if (existing && existing.status === "verified") { res.status(409).json({ error: "Your KYC is already verified." }); return; }

  const vals = {
    firebaseUid,
    fullName:          fullName.trim(),
    countryCode:       (countryCode ?? "").trim(),
    bankAccountNumber: (bankAccountNumber ?? "").trim(),
    payoutInfo:        (payoutInfo ?? "").trim(),
    payoutEmail:       payoutEmail?.trim() || null,
    status:            "pending" as const,
    rejectionReason:   null,
    updatedAt:         new Date(),
  };
  let row;
  if (existing) {
    [row] = await db.update(userKycTable).set(vals).where(eq(userKycTable.firebaseUid, firebaseUid)).returning();
  } else {
    [row] = await db.insert(userKycTable).values(vals).returning();
  }
  res.json({ firebaseUid: row.firebaseUid, submitted: true, status: row.status, fullName: row.fullName, rejectionReason: row.rejectionReason, createdAt: row.createdAt.toISOString() });
});

// ══════════════════════════════════════════════════════════════════════════════
// V2 ENDPOINTS — Enhanced KYC with Supabase
// ══════════════════════════════════════════════════════════════════════════════

// GET /kyc/v2/status
router.get("/kyc/v2/status", async (req, res): Promise<void> => {
  const uid = String(req.query.firebaseUid ?? "");
  if (!uid) { res.status(400).json({ error: "firebaseUid required" }); return; }

  try {
    const sb = getSupabaseClient();
    const [profileRes, bankRes, docsRes] = await Promise.all([
      sb.from("kyc_profiles").select("*").eq("firebase_uid", uid).maybeSingle(),
      sb.from("bank_accounts").select("*").eq("firebase_uid", uid).maybeSingle(),
      sb.from("kyc_documents").select("id, doc_type, file_name, uploaded_at").eq("firebase_uid", uid),
    ]);
    const profile = profileRes.data as Record<string, unknown> | null;
    const bank    = bankRes.data as Record<string, unknown> | null;
    const docs    = (docsRes.data ?? []) as Array<{ doc_type: string; file_name: string; uploaded_at: string }>;

    res.json({
      profile,
      bank,
      docs,
      overallStatus: computeOverallStatus(profile, bank, docs),
    });
  } catch (err) {
    res.status(503).json({ error: "Supabase not available — please run the KYC setup SQL in your Supabase dashboard." });
  }
});

// POST /kyc/v2/profile
router.post("/kyc/v2/profile", async (req, res): Promise<void> => {
  const { firebaseUid, fullName, panNumber, dob, addressLine1, addressLine2, city, state, pincode } =
    req.body as Record<string, string>;

  if (!firebaseUid || !fullName || !panNumber || !dob || !addressLine1 || !city || !state || !pincode) {
    res.status(400).json({ error: "All personal info fields are required" }); return;
  }

  const [user] = await db.select({ gender: usersTable.gender }).from(usersTable).where(eq(usersTable.firebaseUid, firebaseUid));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  if (user.gender !== "female") { res.status(403).json({ error: "KYC is only required for host accounts" }); return; }

  const cleanPAN = panNumber.trim().toUpperCase();
  if (!PAN_RE.test(cleanPAN)) { res.status(400).json({ error: "Invalid PAN format — must be like ABCDE1234F" }); return; }

  const age = ageFromDob(dob);
  if (isNaN(age) || age < 18) { res.status(400).json({ error: "You must be at least 18 years old" }); return; }

  if (!PIN_RE.test(pincode.trim())) { res.status(400).json({ error: "Invalid pincode — must be 6 digits" }); return; }

  try {
    const sb = getSupabaseClient();
    const { data: existing } = await sb.from("kyc_profiles").select("status").eq("firebase_uid", firebaseUid).maybeSingle();

    if (existing) {
      if ((existing as Record<string, unknown>).status === "verified")     { res.status(409).json({ error: "KYC already verified" }); return; }
      if ((existing as Record<string, unknown>).status === "under_review") { res.status(409).json({ error: "KYC already under review — wait for admin decision" }); return; }
    }

    const now  = new Date().toISOString();
    const data = {
      firebase_uid:  firebaseUid,
      full_name:     fullName.trim(),
      pan_number:    cleanPAN,
      dob,
      address_line1: addressLine1.trim(),
      address_line2: (addressLine2 ?? "").trim(),
      city:          city.trim(),
      state:         state.trim(),
      pincode:       pincode.trim(),
      status:        "pending",
      updated_at:    now,
    };

    if (existing) {
      await sb.from("kyc_profiles").update({ ...data, rejection_reason: null }).eq("firebase_uid", firebaseUid);
    } else {
      await sb.from("kyc_profiles").insert({ ...data, submitted_at: now, created_at: now });
    }

    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to save personal info" });
  }
});

// POST /kyc/v2/bank
router.post("/kyc/v2/bank", async (req, res): Promise<void> => {
  const { firebaseUid, accountHolderName, accountNumber, confirmAccountNumber, ifscCode, bankName, upiId } =
    req.body as Record<string, string>;

  if (!firebaseUid || !accountHolderName || !accountNumber || !ifscCode) {
    res.status(400).json({ error: "Account holder name, account number, and IFSC are required" }); return;
  }

  const cleanIFSC  = ifscCode.trim().toUpperCase();
  const cleanAccNo = accountNumber.replace(/\s/g, "");

  if (!IFSC_RE.test(cleanIFSC)) { res.status(400).json({ error: "Invalid IFSC code (e.g. SBIN0001234)" }); return; }
  if (!ACCNO_RE.test(cleanAccNo)) { res.status(400).json({ error: "Account number must be 9–18 digits" }); return; }
  if (confirmAccountNumber && confirmAccountNumber.replace(/\s/g, "") !== cleanAccNo) {
    res.status(400).json({ error: "Account numbers do not match" }); return;
  }

  try {
    const sb = getSupabaseClient();
    const { data: profile } = await sb.from("kyc_profiles").select("status").eq("firebase_uid", firebaseUid).maybeSingle();
    if (!profile) { res.status(400).json({ error: "Complete your personal info first" }); return; }
    if ((profile as Record<string, unknown>).status === "verified") { res.status(409).json({ error: "KYC already verified" }); return; }

    const now      = new Date().toISOString();
    const bankData = {
      firebase_uid:        firebaseUid,
      account_holder_name: accountHolderName.trim(),
      account_number:      cleanAccNo,
      ifsc_code:           cleanIFSC,
      bank_name:           (bankName ?? "").trim(),
      upi_id:              (upiId ?? "").trim(),
      updated_at:          now,
    };

    const { data: existing } = await sb.from("bank_accounts").select("id").eq("firebase_uid", firebaseUid).maybeSingle();
    if (existing) {
      await sb.from("bank_accounts").update(bankData).eq("firebase_uid", firebaseUid);
    } else {
      await sb.from("bank_accounts").insert({ ...bankData, created_at: now });
    }

    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to save bank details" });
  }
});

// POST /kyc/v2/document/upload-url
router.post("/kyc/v2/document/upload-url", async (req, res): Promise<void> => {
  const { firebaseUid, docType, fileName } = req.body as Record<string, string>;

  if (!firebaseUid || !docType) { res.status(400).json({ error: "firebaseUid and docType required" }); return; }
  if (!(ALLOWED_DOC_TYPES as readonly string[]).includes(docType)) {
    res.status(400).json({ error: `docType must be one of: ${ALLOWED_DOC_TYPES.join(", ")}` }); return;
  }

  const ext  = (fileName ?? "file").split(".").pop()?.toLowerCase() ?? "jpg";
  const path = `${firebaseUid}/${docType}_${Date.now()}.${ext}`;

  try {
    const sb = getSupabaseClient();
    const { data, error } = await sb.storage.from(KYC_BUCKET).createSignedUploadUrl(path);
    if (error || !data) { res.status(500).json({ error: "Failed to create upload URL — ensure the kyc-documents bucket exists in Supabase Storage" }); return; }
    res.json({ signedUrl: data.signedUrl, path, token: data.token });
  } catch {
    res.status(500).json({ error: "Storage unavailable" });
  }
});

// POST /kyc/v2/document/confirm
router.post("/kyc/v2/document/confirm", async (req, res): Promise<void> => {
  const { firebaseUid, docType, storagePath, fileName, mimeType } = req.body as Record<string, string>;

  if (!firebaseUid || !docType || !storagePath) {
    res.status(400).json({ error: "firebaseUid, docType and storagePath required" }); return;
  }

  try {
    const sb = getSupabaseClient();
    await sb.from("kyc_documents").delete().eq("firebase_uid", firebaseUid).eq("doc_type", docType);
    await sb.from("kyc_documents").insert({
      firebase_uid: firebaseUid,
      doc_type:     docType,
      storage_path: storagePath,
      file_name:    fileName ?? null,
      mime_type:    mimeType ?? null,
      uploaded_at:  new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "Failed to record document" });
  }
});

// ── Auto-verification engine ──────────────────────────────────────────────────
const AUTO_VERIFY_THRESHOLD = 80;

async function runAutoVerification(firebaseUid: string): Promise<void> {
  const sb = getSupabaseClient();

  const [profileRes, bankRes] = await Promise.all([
    sb.from("kyc_profiles").select("full_name, pan_number").eq("firebase_uid", firebaseUid).maybeSingle(),
    sb.from("bank_accounts").select("account_holder_name, account_number, ifsc_code, upi_id").eq("firebase_uid", firebaseUid).maybeSingle(),
  ]);

  const profile = profileRes.data as Record<string, string> | null;
  const bank    = bankRes.data    as Record<string, string> | null;
  if (!profile || !bank) { logger.warn({ firebaseUid }, "Auto-verify: missing profile or bank"); return; }

  const [panResult, bankResult] = await Promise.allSettled([
    verifyPan(profile.pan_number),
    verifyBankAccount(bank.account_number, bank.ifsc_code),
  ]);

  const pan = panResult.status  === "fulfilled" ? panResult.value  : { panStatus:  "ERROR" as const, nameFromApi: null, provider: "unknown", error: "exception" };
  const bnk = bankResult.status === "fulfilled" ? bankResult.value : { accountStatus: "ERROR" as const, nameFromApi: null, bankName: null, provider: "unknown", error: "exception" };

  const panScore  = pan.nameFromApi ? nameMatchScore(profile.full_name, pan.nameFromApi) : 0;
  const bankScore = bnk.nameFromApi ? nameMatchScore(bank.account_holder_name, bnk.nameFromApi) : 0;

  const now = new Date().toISOString();

  logger.info({ firebaseUid, panStatus: pan.panStatus, panScore, bankScore }, "Auto-verification scores");

  await sb.from("kyc_profiles").update({
    pan_masked:          maskPan(profile.pan_number),
    pan_name_from_api:   pan.nameFromApi,
    pan_match_score:     panScore,
    pan_verified:        pan.panStatus === "VALID" && panScore >= AUTO_VERIFY_THRESHOLD,
    pan_verified_at:     pan.panStatus === "VALID" ? now : null,
    pan_verify_provider: pan.provider,
    pan_verify_error:    "error" in pan ? pan.error ?? null : null,
    updated_at:          now,
  }).eq("firebase_uid", firebaseUid);

  await sb.from("bank_accounts").update({
    account_number_masked:    maskAccountNumber(bank.account_number),
    account_number_encrypted: encrypt(bank.account_number),
    bank_name_from_api:       "bankName" in bnk ? bnk.bankName : null,
    bank_match_score:         bankScore,
    bank_verify_provider:     bnk.provider,
    bank_verify_error:        "error" in bnk ? bnk.error ?? null : null,
    penny_drop_at:            bnk.accountStatus === "VALID" ? now : null,
  }).eq("firebase_uid", firebaseUid);

  const panSkipped  = pan.panStatus    === "SKIPPED";
  const bankSkipped = bnk.accountStatus === "SKIPPED";
  if (panSkipped && bankSkipped) { logger.info({ firebaseUid }, "Auto-verify: both skipped — manual review required"); return; }

  const panOk  = panSkipped  || (pan.panStatus     === "VALID" && panScore  >= AUTO_VERIFY_THRESHOLD);
  const bankOk = bankSkipped || (bnk.accountStatus  === "VALID" && bankScore >= AUTO_VERIFY_THRESHOLD);

  if (panOk && bankOk) {
    logger.info({ firebaseUid, panScore, bankScore }, "Auto-verify: PASSED — setting verified");
    await sb.from("kyc_profiles").update({
      status:        "verified",
      auto_verified: true,
      reviewed_at:   now,
      reviewed_by:   "system",
      updated_at:    now,
    }).eq("firebase_uid", firebaseUid);

    await sb.from("bank_accounts").update({ verified: true }).eq("firebase_uid", firebaseUid);

    await syncToPostgres({
      firebaseUid,
      fullName:      profile.full_name,
      panNumber:     profile.pan_number,
      accountNumber: bank.account_number,
      ifscCode:      bank.ifsc_code,
      upiId:         bank.upi_id ?? "",
      status:        "verified",
    }).catch(() => {});
  } else {
    logger.info({ firebaseUid, panOk, bankOk, panScore, bankScore }, "Auto-verify: FAILED threshold — needs manual review");
  }
}

// POST /kyc/v2/submit
router.post("/kyc/v2/submit", async (req, res): Promise<void> => {
  const { firebaseUid } = req.body as Record<string, string>;
  if (!firebaseUid) { res.status(400).json({ error: "firebaseUid required" }); return; }

  try {
    const sb = getSupabaseClient();
    const [profileRes, bankRes, docsRes] = await Promise.all([
      sb.from("kyc_profiles").select("*").eq("firebase_uid", firebaseUid).maybeSingle(),
      sb.from("bank_accounts").select("*").eq("firebase_uid", firebaseUid).maybeSingle(),
      sb.from("kyc_documents").select("doc_type").eq("firebase_uid", firebaseUid),
    ]);

    const profile = profileRes.data as Record<string, unknown> | null;
    const bank    = bankRes.data as Record<string, unknown> | null;
    const docs    = (docsRes.data ?? []) as Array<{ doc_type: string }>;

    if (!profile)                                     { res.status(400).json({ error: "Personal info not submitted" }); return; }
    if (!bank)                                        { res.status(400).json({ error: "Bank details not submitted" }); return; }
    if (!docs.some((d) => d.doc_type === "pan_card")) { res.status(400).json({ error: "PAN card photo not uploaded" }); return; }
    if (!docs.some((d) => d.doc_type === "selfie"))   { res.status(400).json({ error: "Selfie not uploaded" }); return; }

    const status = profile.status as string;
    if (status === "verified")     { res.status(409).json({ error: "Already verified" }); return; }
    if (status === "under_review") { res.status(409).json({ error: "Already under review" }); return; }

    const now = new Date().toISOString();
    await sb.from("kyc_profiles").update({ status: "under_review", submitted_at: now, updated_at: now })
      .eq("firebase_uid", firebaseUid);

    await syncToPostgres({
      firebaseUid,
      fullName:      String(profile.full_name ?? ""),
      panNumber:     String(profile.pan_number ?? ""),
      accountNumber: String(bank.account_number ?? ""),
      ifscCode:      String(bank.ifsc_code ?? ""),
      upiId:         String(bank.upi_id ?? ""),
      status:        "pending",
    }).catch(() => {});

    res.json({ ok: true, status: "under_review" });

    setImmediate(() => {
      runAutoVerification(firebaseUid).catch((err: unknown) => {
        logger.error({ err, firebaseUid }, "Auto-verification error");
      });
    });
  } catch {
    res.status(503).json({ error: "Supabase not available" });
  }
});

export default router;
