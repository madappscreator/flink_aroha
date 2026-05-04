import { Router, type IRouter } from "express";
import { eq, and, ne, notInArray, desc, sql } from "drizzle-orm";
import {
  db,
  usersTable,
  referralRedemptionsTable,
  effectiveCallRate,
  type User,
} from "@workspace/db";
import {
  GetMyProfileQueryParams,
  GetUserByIdParams,
  UpsertProfileBody,
} from "@workspace/api-zod";
import { recordReferralSignup } from "../lib/firestore-referrals";
import { updateFirestoreOnlineStatus } from "../lib/firestore-users";
import { getBlockExclusionList } from "../lib/firestore-blocks";

const router: IRouter = Router();

const MAX_PAID_REFERRALS = 50; // hard cap on referral bonuses per inviter

function generateReferralCode(seed: string): string {
  const base = seed.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 4) || "FA";
  const rand = Math.floor(Math.random() * 9999)
    .toString()
    .padStart(4, "0");
  return `${base}${rand}`;
}

async function generateUniqueReferralCode(seed: string): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const code = generateReferralCode(seed);
    const existing = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.referralCode, code))
      .limit(1);
    if (existing.length === 0) return code;
  }
  return `FA${Date.now().toString(36).toUpperCase()}`;
}

function serializeUser(user: User) {
  return {
    ...user,
    id:                String(user.id),
    effectiveCallRate: effectiveCallRate(user.level),
    createdAt:         user.createdAt.toISOString(),
    lastSeen:          user.lastSeen?.toISOString() ?? null,
    hasEverPurchased:  user.hasEverPurchased,
    streakDiscountPct: user.streakDiscountPct,
    acceptGuestCalls:  user.acceptGuestCalls,
  };
}

router.get("/users/profile", async (req, res): Promise<void> => {
  const parsed = GetMyProfileQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(serializeUser(user));
});

router.post("/users/profile", async (req, res): Promise<void> => {
  const parsed = UpsertProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // emailVerified is passed as an extra field outside the Zod schema
  // (the generated type doesn't include it). We read it from the raw body.
  const emailVerifiedFromClient =
    typeof req.body?.emailVerified === "boolean" ? req.body.emailVerified : false;

  const {
    firebaseUid,
    displayName,
    email,
    gender,
    age,
    bio,
    photoUrl,
    location,
    interests,
    callRatePerMinute,
    applyReferralCode,
  } = parsed.data;

  const existing = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  let user;

  if (existing.length > 0) {
    // Profile update — also sync emailVerified if the client reports it as true.
    // Once verified, we never downgrade it back to false.
    const setFields: Partial<typeof usersTable.$inferInsert> = {
      displayName,
      email,
      gender,
      age:               age ?? undefined,
      bio:               bio ?? undefined,
      photoUrl:          photoUrl ?? undefined,
      location:          location ?? undefined,
      interests:         interests ?? [],
      callRatePerMinute: callRatePerMinute ?? undefined,
    };
    if (emailVerifiedFromClient) setFields.emailVerified = true;

    [user] = await db
      .update(usersTable)
      .set(setFields)
      .where(eq(usersTable.firebaseUid, firebaseUid))
      .returning();
  } else {
    // ── New user signup ──────────────────────────────────────────────────────
    const referralCode = await generateUniqueReferralCode(displayName || email);

    let referredBy: string | null = null;

    if (applyReferralCode) {
      const codeNorm = applyReferralCode.trim().toUpperCase();
      const [referrer] = await db
        .select()
        .from(usersTable)
        .where(eq(usersTable.referralCode, codeNorm));

      if (referrer && referrer.firebaseUid !== firebaseUid) {
        // Cap based on PAID referrals only — pending signups must not count
        // against the limit, otherwise 50 abandoned signups could permanently
        // block an inviter from ever earning another bonus.
        const paidReferrals = await db
          .select()
          .from(referralRedemptionsTable)
          .where(
            and(
              eq(referralRedemptionsTable.referrerUid, referrer.firebaseUid),
              eq(referralRedemptionsTable.rewardPaid, true)
            )
          );

        if (paidReferrals.length < MAX_PAID_REFERRALS) {
          referredBy = referrer.firebaseUid;
        }
      }
    }

    // Bonuses are NOT granted at signup; they trigger on first purchase.
    [user] = await db
      .insert(usersTable)
      .values({
        firebaseUid,
        displayName,
        email,
        gender,
        age:               age ?? undefined,
        bio:               bio ?? undefined,
        photoUrl:          photoUrl ?? undefined,
        location:          location ?? undefined,
        interests:         interests ?? [],
        callRatePerMinute: callRatePerMinute ?? 45,
        coinBalance:       0,
        isOnline:          true,
        totalCalls:        0,
        referralCode,
        referredBy,
        emailVerified:     emailVerifiedFromClient,
      })
      .returning();

    if (referredBy) {
      // Create the pending redemption row (rewardPaid = false until first purchase).
      await db.insert(referralRedemptionsTable).values({
        referrerUid:    referredBy,
        newUserUid:     firebaseUid,
        referralCode:   applyReferralCode!.trim().toUpperCase(),
        rewardPaid:     false,
        referrerReward: 50,
        newUserReward:  20,
      });

      // Mirror to Firestore: referrals/{inviterUid}/invited/{inviteeUid}
      recordReferralSignup(referredBy, firebaseUid, user.createdAt.toISOString()).catch(
        () => {}
      );
    }
  }

  res.json(serializeUser(user));
});

router.get("/users/:userId", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.userId)
    ? req.params.userId[0]
    : req.params.userId;
  const parsed = GetUserByIdParams.safeParse({ userId: raw });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, parsed.data.userId));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json(serializeUser(user));
});

// ── PATCH /users/:uid/guest-call-preference ────────────────────────────────
// Allows female hosts to opt in/out of receiving guest (non-registered) calls.
router.patch("/users/:uid/guest-call-preference", async (req, res): Promise<void> => {
  const uid = String(req.params.uid);
  const { acceptGuestCalls } = req.body as { acceptGuestCalls?: unknown };

  if (typeof acceptGuestCalls !== "boolean") {
    res.status(400).json({ error: "acceptGuestCalls must be a boolean" });
    return;
  }

  const [updated] = await db
    .update(usersTable)
    .set({ acceptGuestCalls })
    .where(eq(usersTable.firebaseUid, uid))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json({ ok: true, acceptGuestCalls: updated.acceptGuestCalls });
});

// ── PATCH /users/:uid/presence ─────────────────────────────────────────────
// Called by the client's RTDB presence hook to mirror online status to
// Postgres and Firestore. Equivalent to a Cloud Function on RTDB writes.
router.patch("/users/:uid/presence", async (req, res): Promise<void> => {
  const uid    = String(req.params.uid);
  const { online } = req.body as { online?: unknown };

  if (typeof online !== "boolean") {
    res.status(400).json({ error: "online must be a boolean" });
    return;
  }

  const now = new Date();

  await db
    .update(usersTable)
    .set({ isOnline: online, lastSeen: now })
    .where(eq(usersTable.firebaseUid, uid));

  // Mirror to Firestore (non-fatal)
  updateFirestoreOnlineStatus(uid, online, now.toISOString()).catch(() => {});

  res.json({ ok: true });
});

router.get("/stats/dashboard", async (_req, res): Promise<void> => {
  const allUsers = await db.select().from(usersTable);
  const totalUsers          = allUsers.length;
  const totalWomen          = allUsers.filter((u) => u.gender === "female").length;
  const totalMen            = allUsers.filter((u) => u.gender === "male").length;
  const onlineNow           = allUsers.filter((u) => u.isOnline).length;
  const coinsCirculating    = allUsers.reduce((sum, u) => sum + u.coinBalance, 0);

  res.json({
    totalUsers,
    totalWomen,
    totalMen,
    onlineNow,
    callsToday: 0,
    coinsCirculating,
  });
});

router.get("/discover", async (req, res): Promise<void> => {
  const { firebaseUid, page = "1", limit = "20" } = req.query as Record<string, string>;

  if (!firebaseUid) {
    res.status(400).json({ error: "firebaseUid is required" });
    return;
  }

  const pageNum  = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset   = (pageNum - 1) * limitNum;

  const [me] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  const myGender   = me?.gender ?? "male";
  const showGender = myGender === "female" ? "male" : "female";

  // Fetch mutual block exclusion list (fail-open — empty array on any error)
  const excludedUids = await getBlockExclusionList(firebaseUid);

  const users = await db
    .select()
    .from(usersTable)
    .where(
      and(
        eq(usersTable.gender, showGender),
        ne(usersTable.firebaseUid, firebaseUid),
        excludedUids.length > 0
          ? notInArray(usersTable.firebaseUid, excludedUids)
          : undefined
      )
    )
    .orderBy(
      desc(sql`CASE WHEN ${usersTable.isOnline} THEN 1 ELSE 0 END`),
      desc(usersTable.createdAt)
    )
    .limit(limitNum)
    .offset(offset);

  res.json(users.map(serializeUser));
});

export default router;
