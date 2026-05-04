import { Router, type Request, type Response, type NextFunction, type IRouter } from "express";
import { eq, desc, sql, and, ilike, or, inArray } from "drizzle-orm";
import {
  db,
  usersTable,
  coinTransactionsTable,
  withdrawalRequestsTable,
  flaggedUsersTable,
  callRecordsTable,
  giftSendsTable,
  userKycTable,
  kycSubmissionsTable,
} from "@workspace/db";
import { getSupabaseClient } from "../lib/supabase";
import { decrypt } from "../lib/encrypt";
import { createContact, createFundAccount, triggerPennyDrop } from "../lib/razorpay-payouts";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// ADMIN_UIDS: fast-path UIDs that bypass Firestore check.
// Defaults include both the legacy admin UID and the current owner UID.
const ADMIN_UIDS = (
  process.env.ADMIN_UIDS ||
  "JZwbMLoMnlPevf2KderDc4EA7kq1,XUKZljHKkOfEJN5bHS2gxVVRLur1"
).split(",").map((u) => u.trim()).filter(Boolean);

const FS_PROJECT = process.env.FIREBASE_PROJECT_ID;
const FS_KEY     = process.env.FIREBASE_API_KEY;
const FS_BASE    = FS_PROJECT
  ? `https://firestore.googleapis.com/v1/projects/${FS_PROJECT}/databases/(default)/documents`
  : null;

// ── Firestore admin check ──────────────────────────────────────────────────────
// Returns true if the uid has isAdmin:true OR role:"admin" in Firestore users/{uid}.
async function isFirestoreAdmin(uid: string): Promise<boolean> {
  if (!FS_BASE || !FS_KEY) return false;
  try {
    const res  = await fetch(`${FS_BASE}/users/${uid}?key=${FS_KEY}`);
    if (!res.ok) return false;
    const doc  = (await res.json()) as { fields?: Record<string, any> };
    const f    = doc.fields ?? {};
    const adminFlag = f.isAdmin?.booleanValue === true;
    const adminRole = f.role?.stringValue === "admin";
    return adminFlag || adminRole;
  } catch {
    return false;
  }
}

// ── Middleware ─────────────────────────────────────────────────────────────────
// Allows access if the uid is in ADMIN_UIDS (fast path) OR has isAdmin:true in Firestore.
async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const adminUid =
    (req.query.adminUid as string) ||
    (req.body?.adminUid as string);

  if (!adminUid) {
    res.status(403).json({ error: "Unauthorized" });
    return;
  }

  // Fast path: env-var allow-list
  if (ADMIN_UIDS.includes(adminUid)) {
    next();
    return;
  }

  // Fallback: check Firestore for isAdmin:true / role:"admin"
  const firestoreOk = await isFirestoreAdmin(adminUid);
  if (firestoreOk) {
    next();
    return;
  }

  res.status(403).json({ error: "Unauthorized" });
}

// ── Firestore helpers ──────────────────────────────────────────────────────────
type FsValue =
  | { stringValue: string }
  | { timestampValue: string }
  | { integerValue: string }
  | { booleanValue: boolean }
  | { nullValue: string };

function fsStr(v: FsValue | undefined): string {
  if (!v) return "";
  if ("stringValue"    in v) return v.stringValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("integerValue"   in v) return v.integerValue;
  if ("booleanValue"   in v) return String(v.booleanValue);
  return "";
}

async function listFirestoreCollection(
  col: string
): Promise<Array<{ id: string; fields: Record<string, string> }>> {
  if (!FS_BASE || !FS_KEY) return [];
  try {
    const res = await fetch(`${FS_BASE}/${col}?key=${FS_KEY}`);
    if (!res.ok) return [];
    const json = (await res.json()) as { documents?: Array<{ name: string; fields?: Record<string, FsValue> }> };
    return (json.documents ?? []).map((doc) => ({
      id:     doc.name.split("/").pop()!,
      fields: Object.fromEntries(
        Object.entries(doc.fields ?? {}).map(([k, v]) => [k, fsStr(v)])
      ),
    }));
  } catch {
    return [];
  }
}

async function patchFirestoreDoc(
  col: string,
  docId: string,
  fields: Record<string, string>
): Promise<void> {
  if (!FS_BASE || !FS_KEY) return;
  const mask = Object.keys(fields)
    .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join("&");
  await fetch(`${FS_BASE}/${col}/${docId}?${mask}&key=${FS_KEY}`, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: Object.fromEntries(
        Object.entries(fields).map(([k, v]) => [k, { stringValue: v }])
      ),
    }),
  }).catch(() => {});
}

// ══════════════════════════════════════════════════════════════════════════════
// USERS
// ══════════════════════════════════════════════════════════════════════════════

router.get("/admin/users", requireAdmin, async (req, res): Promise<void> => {
  const search   = (req.query.search as string) || "";
  const page     = Math.max(1, parseInt((req.query.page as string) || "1", 10));
  const pageSize = 50;
  const offset   = (page - 1) * pageSize;

  const whereClause = search
    ? or(
        ilike(usersTable.displayName, `%${search}%`),
        ilike(usersTable.email, `%${search}%`)
      )
    : undefined;

  const rows = await db
    .select({
      id:            usersTable.id,
      firebaseUid:   usersTable.firebaseUid,
      displayName:   usersTable.displayName,
      email:         usersTable.email,
      gender:        usersTable.gender,
      coinBalance:   usersTable.coinBalance,
      suspended:     usersTable.suspended,
      emailVerified: usersTable.emailVerified,
      createdAt:     usersTable.createdAt,
      totalCoinsSpent: sql<number>`
        COALESCE(
          SUM(CASE WHEN ${coinTransactionsTable.type} = 'purchase'
              THEN ${coinTransactionsTable.amount} ELSE 0 END), 0
        )::int`,
    })
    .from(usersTable)
    .leftJoin(
      coinTransactionsTable,
      eq(usersTable.firebaseUid, coinTransactionsTable.firebaseUid)
    )
    .where(whereClause)
    .groupBy(
      usersTable.id,
      usersTable.firebaseUid,
      usersTable.displayName,
      usersTable.email,
      usersTable.gender,
      usersTable.coinBalance,
      usersTable.suspended,
      usersTable.emailVerified,
      usersTable.createdAt
    )
    .orderBy(desc(usersTable.createdAt))
    .limit(pageSize)
    .offset(offset);

  res.json(
    rows.map((u) => ({ ...u, id: String(u.id), createdAt: u.createdAt.toISOString() }))
  );
});

router.put("/admin/users/:uid/suspend", requireAdmin, async (req, res): Promise<void> => {
  const uid = String(req.params.uid);
  await db
    .update(usersTable)
    .set({ suspended: true })
    .where(eq(usersTable.firebaseUid, uid));
  patchFirestoreDoc("users", uid, { suspended: "true" }).catch(() => {});
  res.json({ ok: true });
});

router.put("/admin/users/:uid/unsuspend", requireAdmin, async (req, res): Promise<void> => {
  const uid = String(req.params.uid);
  await db
    .update(usersTable)
    .set({ suspended: false })
    .where(eq(usersTable.firebaseUid, uid));
  patchFirestoreDoc("users", uid, { suspended: "false" }).catch(() => {});
  res.json({ ok: true });
});

// ══════════════════════════════════════════════════════════════════════════════
// REPORTS  (Firestore `reports` collection)
// ══════════════════════════════════════════════════════════════════════════════

router.get("/admin/reports", requireAdmin, async (req, res): Promise<void> => {
  const docs = await listFirestoreCollection("reports");

  // Enrich with display names from Postgres
  const uids = [
    ...new Set(docs.flatMap((d) => [d.fields.reporterUid, d.fields.reportedUid]).filter(Boolean)),
  ];

  const users =
    uids.length > 0
      ? await db
          .select({ firebaseUid: usersTable.firebaseUid, displayName: usersTable.displayName })
          .from(usersTable)
          .where(inArray(usersTable.firebaseUid, uids))
      : [];

  const nameMap = Object.fromEntries(users.map((u) => [u.firebaseUid, u.displayName]));

  res.json(
    docs
      .map((d) => ({
        id:               d.id,
        reporterUid:      d.fields.reporterUid   || "",
        reporterName:     nameMap[d.fields.reporterUid]  || d.fields.reporterUid  || "Unknown",
        reportedUid:      d.fields.reportedUid   || "",
        reportedName:     nameMap[d.fields.reportedUid]  || d.fields.reportedUid  || "Unknown",
        reason:           d.fields.reason        || "",
        status:           d.fields.status        || "pending",
        createdAt:        d.fields.createdAt     || d.fields.timestamp || "",
      }))
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
  );
});

router.put("/admin/reports/:id/review", requireAdmin, async (req, res): Promise<void> => {
  await patchFirestoreDoc("reports", String(req.params.id), { status: "reviewed" });
  res.json({ ok: true });
});

router.put("/admin/reports/:id/dismiss", requireAdmin, async (req, res): Promise<void> => {
  await patchFirestoreDoc("reports", String(req.params.id), { status: "dismissed" });
  res.json({ ok: true });
});

router.put("/admin/reports/:id/suspend-user", requireAdmin, async (req, res): Promise<void> => {
  const { reportedUid } = req.body as { reportedUid: string };
  if (!reportedUid) { res.status(400).json({ error: "reportedUid required" }); return; }
  await db.update(usersTable).set({ suspended: true }).where(eq(usersTable.firebaseUid, reportedUid));
  await patchFirestoreDoc("reports", String(req.params.id), { status: "actioned" });
  patchFirestoreDoc("users", reportedUid, { suspended: "true" }).catch(() => {});
  res.json({ ok: true });
});

// ══════════════════════════════════════════════════════════════════════════════
// WITHDRAWALS
// ══════════════════════════════════════════════════════════════════════════════

router.get("/admin/withdrawals", requireAdmin, async (req, res): Promise<void> => {
  const rows = await db
    .select({
      id:              withdrawalRequestsTable.id,
      firebaseUid:     withdrawalRequestsTable.firebaseUid,
      coins:           withdrawalRequestsTable.coins,
      amountUsd:       withdrawalRequestsTable.amountUsd,
      status:          withdrawalRequestsTable.status,
      rejectionReason: withdrawalRequestsTable.rejectionReason,
      createdAt:       withdrawalRequestsTable.createdAt,
      // user info
      displayName:     usersTable.displayName,
      gender:          usersTable.gender,
      // KYC
      fullName:        userKycTable.fullName,
      bankAccount:     userKycTable.bankAccountNumber,
      payoutInfo:      userKycTable.payoutInfo,
      payoutEmail:     userKycTable.payoutEmail,
      countryCode:     userKycTable.countryCode,
    })
    .from(withdrawalRequestsTable)
    .leftJoin(usersTable,  eq(withdrawalRequestsTable.firebaseUid, usersTable.firebaseUid))
    .leftJoin(userKycTable, eq(withdrawalRequestsTable.firebaseUid, userKycTable.firebaseUid))
    .orderBy(desc(withdrawalRequestsTable.createdAt))
    .limit(200);

  res.json(
    rows.map((r) => ({
      ...r,
      id:        String(r.id),
      createdAt: r.createdAt.toISOString(),
    }))
  );
});

router.put("/admin/withdrawals/:id/approve", requireAdmin, async (req, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  await db
    .update(withdrawalRequestsTable)
    .set({ status: "processing" })
    .where(eq(withdrawalRequestsTable.id, id));
  res.json({ ok: true });
});

router.put("/admin/withdrawals/:id/reject", requireAdmin, async (req, res): Promise<void> => {
  const id     = parseInt(String(req.params.id), 10);
  const reason = (req.body?.reason as string) || "Rejected by admin";
  await db
    .update(withdrawalRequestsTable)
    .set({ status: "rejected", rejectionReason: reason })
    .where(eq(withdrawalRequestsTable.id, id));
  res.json({ ok: true });
});

// ══════════════════════════════════════════════════════════════════════════════
// FLAGGED ACCOUNTS
// ══════════════════════════════════════════════════════════════════════════════

router.get("/admin/flagged", requireAdmin, async (req, res): Promise<void> => {
  const rows = await db
    .select({
      id:             flaggedUsersTable.id,
      userId:         flaggedUsersTable.userId,
      violationCount: flaggedUsersTable.violationCount,
      status:         flaggedUsersTable.status,
      firstFlaggedAt: flaggedUsersTable.firstFlaggedAt,
      displayName:    usersTable.displayName,
      email:          usersTable.email,
      gender:         usersTable.gender,
      suspended:      usersTable.suspended,
    })
    .from(flaggedUsersTable)
    .leftJoin(usersTable, eq(flaggedUsersTable.userId, usersTable.firebaseUid))
    .where(eq(flaggedUsersTable.status, "pending_review"))
    .orderBy(desc(flaggedUsersTable.violationCount));

  res.json(
    rows.map((r) => ({
      ...r,
      id:             String(r.id),
      firstFlaggedAt: r.firstFlaggedAt.toISOString(),
    }))
  );
});

router.put("/admin/flagged/:uid/clear", requireAdmin, async (req, res): Promise<void> => {
  const uid = String(req.params.uid);
  await db
    .update(flaggedUsersTable)
    .set({ status: "cleared" })
    .where(eq(flaggedUsersTable.userId, uid));
  res.json({ ok: true });
});

router.put("/admin/flagged/:uid/suspend", requireAdmin, async (req, res): Promise<void> => {
  const uid = String(req.params.uid);
  await db
    .update(usersTable)
    .set({ suspended: true })
    .where(eq(usersTable.firebaseUid, uid));
  await db
    .update(flaggedUsersTable)
    .set({ status: "suspended" })
    .where(eq(flaggedUsersTable.userId, uid));
  patchFirestoreDoc("users", uid, { suspended: "true" }).catch(() => {});
  res.json({ ok: true });
});

// ══════════════════════════════════════════════════════════════════════════════
// REVENUE
// ══════════════════════════════════════════════════════════════════════════════

router.get("/admin/revenue", requireAdmin, async (req, res): Promise<void> => {
  const now          = new Date();
  const startOfDay   = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfWeek  = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [coins, calls, gifts] = await Promise.all([
    // Coins purchased in different windows
    db
      .select({
        totalToday:   sql<number>`COALESCE(SUM(CASE WHEN ${coinTransactionsTable.createdAt} >= ${startOfDay}   AND ${coinTransactionsTable.type} = 'purchase' THEN ${coinTransactionsTable.amount} ELSE 0 END), 0)::int`,
        totalWeek:    sql<number>`COALESCE(SUM(CASE WHEN ${coinTransactionsTable.createdAt} >= ${startOfWeek}  AND ${coinTransactionsTable.type} = 'purchase' THEN ${coinTransactionsTable.amount} ELSE 0 END), 0)::int`,
        totalMonth:   sql<number>`COALESCE(SUM(CASE WHEN ${coinTransactionsTable.createdAt} >= ${startOfMonth} AND ${coinTransactionsTable.type} = 'purchase' THEN ${coinTransactionsTable.amount} ELSE 0 END), 0)::int`,
        totalAllTime: sql<number>`COALESCE(SUM(CASE WHEN ${coinTransactionsTable.type} = 'purchase' THEN ${coinTransactionsTable.amount} ELSE 0 END), 0)::int`,
      })
      .from(coinTransactionsTable),

    // Call coins charged
    db
      .select({
        callCoinsToday:   sql<number>`COALESCE(SUM(CASE WHEN ${callRecordsTable.startedAt} >= ${startOfDay}   THEN ${callRecordsTable.coinsSpent} ELSE 0 END), 0)::int`,
        callCoinsWeek:    sql<number>`COALESCE(SUM(CASE WHEN ${callRecordsTable.startedAt} >= ${startOfWeek}  THEN ${callRecordsTable.coinsSpent} ELSE 0 END), 0)::int`,
        callCoinsMonth:   sql<number>`COALESCE(SUM(CASE WHEN ${callRecordsTable.startedAt} >= ${startOfMonth} THEN ${callRecordsTable.coinsSpent} ELSE 0 END), 0)::int`,
        callCoinsAllTime: sql<number>`COALESCE(SUM(${callRecordsTable.coinsSpent}), 0)::int`,
      })
      .from(callRecordsTable),

    // Gift coins charged
    db
      .select({
        giftCoinsToday:   sql<number>`COALESCE(SUM(CASE WHEN ${giftSendsTable.createdAt} >= ${startOfDay}   THEN ${giftSendsTable.coinCost} ELSE 0 END), 0)::int`,
        giftCoinsWeek:    sql<number>`COALESCE(SUM(CASE WHEN ${giftSendsTable.createdAt} >= ${startOfWeek}  THEN ${giftSendsTable.coinCost} ELSE 0 END), 0)::int`,
        giftCoinsMonth:   sql<number>`COALESCE(SUM(CASE WHEN ${giftSendsTable.createdAt} >= ${startOfMonth} THEN ${giftSendsTable.coinCost} ELSE 0 END), 0)::int`,
        giftCoinsAllTime: sql<number>`COALESCE(SUM(${giftSendsTable.coinCost}), 0)::int`,
      })
      .from(giftSendsTable),
  ]);

  const c = coins[0];
  const ca = calls[0];
  const g  = gifts[0];
  const PLATFORM_SHARE = 0.6;

  res.json({
    coinsPurchased: {
      today:   c.totalToday,
      week:    c.totalWeek,
      month:   c.totalMonth,
      allTime: c.totalAllTime,
    },
    callCoinsCharged: {
      today:   ca.callCoinsToday,
      week:    ca.callCoinsWeek,
      month:   ca.callCoinsMonth,
      allTime: ca.callCoinsAllTime,
    },
    giftCoinsCharged: {
      today:   g.giftCoinsToday,
      week:    g.giftCoinsWeek,
      month:   g.giftCoinsMonth,
      allTime: g.giftCoinsAllTime,
    },
    platformEarnings: {
      today:   Math.round((ca.callCoinsToday   + g.giftCoinsToday)   * PLATFORM_SHARE),
      week:    Math.round((ca.callCoinsWeek    + g.giftCoinsWeek)    * PLATFORM_SHARE),
      month:   Math.round((ca.callCoinsMonth   + g.giftCoinsMonth)   * PLATFORM_SHARE),
      allTime: Math.round((ca.callCoinsAllTime + g.giftCoinsAllTime) * PLATFORM_SHARE),
    },
  });
});

// ══════════════════════════════════════════════════════════════════════════════
// KYC ADMIN ENDPOINTS
// ══════════════════════════════════════════════════════════════════════════════

// GET /admin/kyc — list all KYC profiles with joined bank + doc info
router.get("/admin/kyc", requireAdmin, async (req, res): Promise<void> => {
  try {
    const sb = getSupabaseClient();

    // Fetch all KYC profiles
    const { data: profiles, error } = await sb
      .from("kyc_profiles")
      .select("*")
      .order("submitted_at", { ascending: false });

    if (error) { res.status(500).json({ error: error.message }); return; }

    const profiles_ = profiles as Array<Record<string, unknown>>;
    const uids = profiles_.map((p) => p.firebase_uid as string);

    // Fetch bank accounts and docs in parallel
    const [banksRes, docsRes] = await Promise.all([
      sb.from("bank_accounts").select("*").in("firebase_uid", uids.length ? uids : [""]),
      sb.from("kyc_documents").select("firebase_uid, doc_type").in("firebase_uid", uids.length ? uids : [""]),
    ]);

    const bankMap: Record<string, Record<string, unknown>> = {};
    for (const b of (banksRes.data ?? []) as Array<Record<string, unknown>>) {
      bankMap[b.firebase_uid as string] = b;
    }

    const docMap: Record<string, string[]> = {};
    for (const d of (docsRes.data ?? []) as Array<{ firebase_uid: string; doc_type: string }>) {
      if (!docMap[d.firebase_uid]) docMap[d.firebase_uid] = [];
      docMap[d.firebase_uid].push(d.doc_type);
    }

    // Enrich with Postgres display names
    let nameMap: Record<string, { displayName: string | null; email: string | null }> = {};
    if (uids.length) {
      const pgUsers = await db
        .select({ firebaseUid: usersTable.firebaseUid, displayName: usersTable.displayName, email: usersTable.email })
        .from(usersTable)
        .where(inArray(usersTable.firebaseUid, uids));
      nameMap = Object.fromEntries(pgUsers.map((u) => [u.firebaseUid, { displayName: u.displayName, email: u.email }]));
    }

    res.json(
      profiles_.map((p) => {
        const uid  = p.firebase_uid as string;
        const bank = bankMap[uid] ?? {};
        return {
          ...p,
          display_name:            nameMap[uid]?.displayName ?? null,
          email:                   nameMap[uid]?.email ?? null,
          // bank details
          account_number:          bank.account_number ?? null,
          account_number_masked:   bank.account_number_masked ?? null,
          ifsc_code:               bank.ifsc_code ?? null,
          bank_name:               bank.bank_name ?? null,
          bank_name_from_api:      bank.bank_name_from_api ?? null,
          bank_match_score:        bank.bank_match_score ?? null,
          bank_verify_provider:    bank.bank_verify_provider ?? null,
          bank_verify_error:       bank.bank_verify_error ?? null,
          penny_drop_at:           bank.penny_drop_at ?? null,
          upi_id:                  bank.upi_id ?? null,
          account_holder:          bank.account_holder_name ?? null,
          doc_types:               docMap[uid] ?? [],
        };
      })
    );
  } catch (err) {
    res.status(503).json({ error: "Supabase unavailable — please run the KYC setup SQL first." });
  }
});

// GET /admin/kyc/:uid/documents — signed download URLs for all doc types
router.get("/admin/kyc/:uid/documents", requireAdmin, async (req, res): Promise<void> => {
  const uid = String(req.params.uid);
  try {
    const sb = getSupabaseClient();
    const { data: docs } = await sb
      .from("kyc_documents")
      .select("doc_type, storage_path")
      .eq("firebase_uid", uid);

    const urls: Record<string, string> = {};
    for (const doc of (docs ?? []) as Array<{ doc_type: string; storage_path: string }>) {
      const { data } = await sb.storage.from("kyc-documents").createSignedUrl(doc.storage_path, 300); // 5 min TTL
      if (data?.signedUrl) urls[doc.doc_type] = data.signedUrl;
    }
    res.json(urls);
  } catch {
    res.status(503).json({ error: "Supabase unavailable" });
  }
});

// PUT /admin/kyc/:uid/approve — approve KYC + mark bank verified, sync to Postgres
router.put("/admin/kyc/:uid/approve", requireAdmin, async (req, res): Promise<void> => {
  const uid      = String(req.params.uid);
  const adminUid = String(req.body?.adminUid ?? "");

  try {
    const sb  = getSupabaseClient();
    const now = new Date().toISOString();

    // Fetch profile + bank for Postgres sync
    const [profileRes, bankRes] = await Promise.all([
      sb.from("kyc_profiles").select("*").eq("firebase_uid", uid).maybeSingle(),
      sb.from("bank_accounts").select("*").eq("firebase_uid", uid).maybeSingle(),
    ]);
    const profile = profileRes.data as Record<string, unknown> | null;
    const bank    = bankRes.data as Record<string, unknown> | null;

    if (!profile) { res.status(404).json({ error: "KYC profile not found" }); return; }

    // Update Supabase
    await Promise.all([
      sb.from("kyc_profiles").update({ status: "verified", reviewed_at: now, reviewed_by: adminUid, updated_at: now, rejection_reason: null })
        .eq("firebase_uid", uid),
      sb.from("bank_accounts").update({ verified: true, verified_at: now })
        .eq("firebase_uid", uid),
    ]);

    // Sync to Postgres user_kyc
    const pgVals = {
      firebaseUid:       uid,
      fullName:          String(profile.full_name ?? ""),
      countryCode:       String(profile.pan_number ?? ""),
      bankAccountNumber: String(bank?.account_number ?? ""),
      payoutInfo:        String(bank?.ifsc_code ?? ""),
      payoutEmail:       bank?.upi_id ? String(bank.upi_id) : null,
      status:            "verified" as const,
      rejectionReason:   null,
      updatedAt:         new Date(),
    };
    const [existingKyc] = await db.select({ id: userKycTable.id }).from(userKycTable).where(eq(userKycTable.firebaseUid, uid));
    if (existingKyc) {
      await db.update(userKycTable).set(pgVals).where(eq(userKycTable.firebaseUid, uid));
    } else {
      await db.insert(userKycTable).values(pgVals);
    }

    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    res.status(500).json({ error: msg });
  }
});

// PUT /admin/kyc/:uid/reject — reject KYC with reason, sync to Postgres
router.put("/admin/kyc/:uid/reject", requireAdmin, async (req, res): Promise<void> => {
  const uid      = String(req.params.uid);
  const reason   = String(req.body?.reason ?? "Rejected by admin");
  const adminUid = String(req.body?.adminUid ?? "");

  try {
    const sb  = getSupabaseClient();
    const now = new Date().toISOString();

    const { data: profile } = await sb.from("kyc_profiles").select("full_name, pan_number").eq("firebase_uid", uid).maybeSingle();
    if (!profile) { res.status(404).json({ error: "KYC profile not found" }); return; }

    await sb.from("kyc_profiles").update({
      status: "rejected", rejection_reason: reason,
      reviewed_at: now, reviewed_by: adminUid, updated_at: now,
    }).eq("firebase_uid", uid);

    const p = profile as Record<string, unknown>;
    // Sync to Postgres
    const pgVals = {
      firebaseUid:       uid,
      fullName:          String(p.full_name ?? ""),
      countryCode:       String(p.pan_number ?? ""),
      bankAccountNumber: "",
      payoutInfo:        "",
      payoutEmail:       null,
      status:            "rejected" as const,
      rejectionReason:   reason,
      updatedAt:         new Date(),
    };
    const [existingKyc] = await db.select({ id: userKycTable.id }).from(userKycTable).where(eq(userKycTable.firebaseUid, uid));
    if (existingKyc) {
      await db.update(userKycTable).set(pgVals).where(eq(userKycTable.firebaseUid, uid));
    } else {
      await db.insert(userKycTable).values(pgVals);
    }

    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    res.status(500).json({ error: msg });
  }
});

// ══════════════════════════════════════════════════════════════════════════════
// KYC SUBMISSIONS — Postgres-native v3 system
// ══════════════════════════════════════════════════════════════════════════════

// GET /admin/kyc-submissions
router.get("/admin/kyc-submissions", requireAdmin, async (req, res): Promise<void> => {
  const rows = await db
    .select({
      id:                kycSubmissionsTable.id,
      userId:            kycSubmissionsTable.userId,
      legalName:         kycSubmissionsTable.legalName,
      panMasked:         kycSubmissionsTable.panMasked,
      dob:               kycSubmissionsTable.dob,
      bankAccountMasked: kycSubmissionsTable.bankAccountMasked,
      bankIfsc:          kycSubmissionsTable.bankIfsc,
      bankName:          kycSubmissionsTable.bankName,
      bankBranch:        kycSubmissionsTable.bankBranch,
      bankCity:          kycSubmissionsTable.bankCity,
      accountType:       kycSubmissionsTable.accountType,
      status:            kycSubmissionsTable.status,
      rejectionReason:   kycSubmissionsTable.rejectionReason,
      pennyDropRef:      kycSubmissionsTable.pennyDropRef,
      pennyDropError:    kycSubmissionsTable.pennyDropError,
      fundAccountId:     kycSubmissionsTable.fundAccountId,
      submittedAt:       kycSubmissionsTable.submittedAt,
      reviewedAt:        kycSubmissionsTable.reviewedAt,
      reviewedBy:        kycSubmissionsTable.reviewedBy,
      verifiedAt:        kycSubmissionsTable.verifiedAt,
      displayName:       usersTable.displayName,
      email:             usersTable.email,
    })
    .from(kycSubmissionsTable)
    .leftJoin(usersTable, eq(kycSubmissionsTable.userId, usersTable.firebaseUid))
    .orderBy(desc(kycSubmissionsTable.submittedAt))
    .limit(200);

  res.json(
    rows.map((r) => ({
      ...r,
      id:          String(r.id),
      submittedAt: r.submittedAt.toISOString(),
      reviewedAt:  r.reviewedAt?.toISOString() ?? null,
      verifiedAt:  r.verifiedAt?.toISOString() ?? null,
    }))
  );
});

// PUT /admin/kyc-submissions/:id/approve
// Initiates a ₹1 penny-drop bank verification via Razorpay Payouts.
// Status flow: pending → bank_verification → verified (webhook) | bank_failed (webhook)
router.put("/admin/kyc-submissions/:id/approve", requireAdmin, async (req, res): Promise<void> => {
  const id       = parseInt(String(req.params.id), 10);
  const adminUid = String(req.body?.adminUid ?? "");
  const now      = new Date();

  const [sub] = await db
    .select()
    .from(kycSubmissionsTable)
    .where(eq(kycSubmissionsTable.id, id));
  if (!sub) { res.status(404).json({ error: "Submission not found" }); return; }
  if (!["pending", "resubmitted", "bank_failed"].includes(sub.status)) {
    res.status(400).json({ error: `Cannot approve submission in status: ${sub.status}` });
    return;
  }

  // Get host's email for Razorpay contact
  const [hostUser] = await db
    .select({ email: usersTable.email })
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, sub.userId));

  // Mark as bank_verification immediately so admin sees progress
  await db
    .update(kycSubmissionsTable)
    .set({ status: "bank_verification", reviewedAt: now, reviewedBy: adminUid, updatedAt: now })
    .where(eq(kycSubmissionsTable.id, id));

  try {
    // Decrypt sensitive fields
    const plainAccountNumber = decrypt(sub.bankAccountNumber);

    // Step 1: Create Razorpay Contact
    const contact = await createContact({
      name:        sub.legalName,
      email:       hostUser?.email ?? null,
      referenceId: sub.userId,
    });

    // Step 2: Create Fund Account
    const fundAccount = await createFundAccount({
      contactId:     contact.id,
      accountNumber: plainAccountNumber,
      ifsc:          sub.bankIfsc,
      name:          sub.legalName,
    });

    // Step 3: Trigger ₹1 penny drop
    const payout = await triggerPennyDrop({
      fundAccountId:  fundAccount.id,
      idempotencyKey: String(id),
    });

    // Persist fund account ID + payout reference
    await db
      .update(kycSubmissionsTable)
      .set({
        pennyDropRef:  payout.id,
        fundAccountId: fundAccount.id,
        updatedAt:     new Date(),
      })
      .where(eq(kycSubmissionsTable.id, id));

    // Store fund account ID on user record for future withdrawal reuse
    await db
      .update(usersTable)
      .set({ razorpayFundAccountId: fundAccount.id })
      .where(eq(usersTable.firebaseUid, sub.userId));

    logger.info({ submissionId: id, payoutId: payout.id, status: payout.status }, "Penny drop initiated");
    res.json({ ok: true, payoutId: payout.id, status: payout.status });

  } catch (err) {
    // Revert to pending so admin can retry
    await db
      .update(kycSubmissionsTable)
      .set({ status: "pending", updatedAt: new Date() })
      .where(eq(kycSubmissionsTable.id, id));
    const msg = err instanceof Error ? err.message : "Penny drop initiation failed";
    logger.error({ err, submissionId: id }, "Penny drop failed to initiate");
    res.status(500).json({ error: msg });
  }
});

// PUT /admin/kyc-submissions/:id/reject
router.put("/admin/kyc-submissions/:id/reject", requireAdmin, async (req, res): Promise<void> => {
  const id       = parseInt(String(req.params.id), 10);
  const reason   = String(req.body?.reason ?? "").trim();
  const adminUid = String(req.body?.adminUid ?? "");

  if (!reason) {
    res.status(400).json({ error: "Rejection reason is required" });
    return;
  }
  if (reason.length > 300) {
    res.status(400).json({ error: "Reason must be 300 characters or fewer" });
    return;
  }

  const now = new Date();

  const [sub] = await db
    .select()
    .from(kycSubmissionsTable)
    .where(eq(kycSubmissionsTable.id, id));
  if (!sub) { res.status(404).json({ error: "Submission not found" }); return; }

  await db
    .update(kycSubmissionsTable)
    .set({ status: "rejected", rejectionReason: reason, reviewedAt: now, reviewedBy: adminUid, updatedAt: now })
    .where(eq(kycSubmissionsTable.id, id));

  // Sync to user_kyc
  const [existingKyc] = await db
    .select({ id: userKycTable.id })
    .from(userKycTable)
    .where(eq(userKycTable.firebaseUid, sub.userId));
  if (existingKyc) {
    await db
      .update(userKycTable)
      .set({ status: "rejected", rejectionReason: reason, updatedAt: now })
      .where(eq(userKycTable.firebaseUid, sub.userId));
  } else {
    await db.insert(userKycTable).values({
      firebaseUid:       sub.userId,
      fullName:          sub.legalName,
      countryCode:       sub.panMasked,
      bankAccountNumber: "",
      payoutInfo:        "",
      payoutEmail:       null,
      status:            "rejected",
      rejectionReason:   reason,
      updatedAt:         now,
    });
  }

  res.json({ ok: true });
});

export default router;

