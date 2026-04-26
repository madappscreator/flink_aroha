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

  const totalReferred = redemptions.length;
  const totalRewardEarned = redemptions
    .filter((r) => r.rewardPaid)
    .reduce((sum, r) => sum + r.referrerReward, 0);
  const pendingReward = redemptions
    .filter((r) => !r.rewardPaid)
    .reduce((sum, r) => sum + r.referrerReward, 0);

  res.json({
    referralCode: user.referralCode ?? "",
    totalReferred,
    totalRewardEarned,
    pendingReward,
  });
});

export default router;
