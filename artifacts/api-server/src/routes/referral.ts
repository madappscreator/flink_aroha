import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, referralRedemptionsTable } from "@workspace/db";
import { GetReferralInfoQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/referral/info", async (req, res): Promise<void> => {
  const parsed = GetReferralInfoQueryParams.safeParse(req.query);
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

  const redemptions = await db
    .select()
    .from(referralRedemptionsTable)
    .where(eq(referralRedemptionsTable.referrerUid, parsed.data.firebaseUid));

  const completed       = redemptions.filter((r) => r.rewardPaid);
  const pending         = redemptions.filter((r) => !r.rewardPaid);
  const totalCoinsEarned = completed.reduce((sum, r) => sum + r.referrerReward, 0);

  res.json({
    referralCode:     user.referralCode ?? "",
    // Canonical new fields
    total:            redemptions.length,
    pending:          pending.length,
    completed:        completed.length,
    totalCoinsEarned,
    // Aliases kept for frontend compatibility
    totalReferred:    redemptions.length,
    activeReferred:   pending.length,
    coinsEarned:      totalCoinsEarned,
  });
});

export default router;
