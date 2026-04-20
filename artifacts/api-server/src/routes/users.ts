import { Router, type IRouter } from "express";
import { eq, and, ne } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import {
  GetMyProfileQueryParams,
  GetUserByIdParams,
  UpsertProfileBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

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

  res.json({
    ...user,
    id: String(user.id),
    createdAt: user.createdAt.toISOString(),
  });
});

router.post("/users/profile", async (req, res): Promise<void> => {
  const parsed = UpsertProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { firebaseUid, displayName, email, gender, age, bio, photoUrl, location, interests, callRatePerMinute } = parsed.data;

  const existing = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  let user;
  if (existing.length > 0) {
    [user] = await db
      .update(usersTable)
      .set({
        displayName,
        email,
        gender,
        age: age ?? undefined,
        bio: bio ?? undefined,
        photoUrl: photoUrl ?? undefined,
        location: location ?? undefined,
        interests: interests ?? [],
        callRatePerMinute: callRatePerMinute ?? 10,
      })
      .where(eq(usersTable.firebaseUid, firebaseUid))
      .returning();
  } else {
    [user] = await db
      .insert(usersTable)
      .values({
        firebaseUid,
        displayName,
        email,
        gender,
        age: age ?? undefined,
        bio: bio ?? undefined,
        photoUrl: photoUrl ?? undefined,
        location: location ?? undefined,
        interests: interests ?? [],
        callRatePerMinute: callRatePerMinute ?? 10,
        coinBalance: 0,
        isOnline: true,
        totalCalls: 0,
      })
      .returning();
  }

  res.json({
    ...user,
    id: String(user.id),
    createdAt: user.createdAt.toISOString(),
  });
});

router.get("/users/:userId", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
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

  res.json({
    ...user,
    id: String(user.id),
    createdAt: user.createdAt.toISOString(),
  });
});

router.get("/stats/dashboard", async (_req, res): Promise<void> => {
  const allUsers = await db.select().from(usersTable);
  const totalUsers = allUsers.length;
  const totalWomen = allUsers.filter((u) => u.gender === "female").length;
  const totalMen = allUsers.filter((u) => u.gender === "male").length;
  const onlineNow = allUsers.filter((u) => u.isOnline).length;
  const coinsCirculating = allUsers.reduce((sum, u) => sum + u.coinBalance, 0);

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

  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const offset = (pageNum - 1) * limitNum;

  // Determine the requesting user's gender so we can show opposite gender
  const [me] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  // Default: males see females, females see males, unknown sees females
  const myGender = me?.gender ?? "male";
  const showGender = myGender === "female" ? "male" : "female";

  const users = await db
    .select()
    .from(usersTable)
    .where(and(eq(usersTable.gender, showGender), ne(usersTable.firebaseUid, firebaseUid)))
    .limit(limitNum)
    .offset(offset);

  res.json(
    users.map((u) => ({
      ...u,
      id: String(u.id),
      createdAt: u.createdAt.toISOString(),
    }))
  );
});

export default router;
