import { Router, type IRouter } from "express";
import { eq, or, desc } from "drizzle-orm";
import { db, usersTable, giftSendsTable, coinTransactionsTable } from "@workspace/db";
import { SendGiftBody, GetGiftHistoryQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

const PLATFORM_GIFT_HOST_SHARE = 0.4;

const GIFT_CATALOG = [
  { key: "like", name: "Like", coinCost: 5, emoji: "👍", tier: "basic" as const },
  { key: "heart", name: "Heart", coinCost: 10, emoji: "❤️", tier: "basic" as const },
  { key: "rose", name: "Rose", coinCost: 25, emoji: "🌹", tier: "basic" as const },
  { key: "star", name: "Star", coinCost: 50, emoji: "⭐", tier: "premium" as const },
  { key: "diamond", name: "Diamond", coinCost: 100, emoji: "💎", tier: "premium" as const },
  { key: "crown", name: "Crown", coinCost: 250, emoji: "👑", tier: "premium" as const },
  { key: "rocket", name: "Rocket", coinCost: 500, emoji: "🚀", tier: "premium" as const },
];

router.get("/gifts/catalog", async (_req, res): Promise<void> => {
  res.json(GIFT_CATALOG);
});

router.post("/gifts/send", async (req, res): Promise<void> => {
  const parsed = SendGiftBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { senderFirebaseUid, receiverFirebaseUid, giftKey, context, callId } = parsed.data;

  if (senderFirebaseUid === receiverFirebaseUid) {
    res.status(400).json({ error: "Cannot send a gift to yourself" });
    return;
  }

  const gift = GIFT_CATALOG.find((g) => g.key === giftKey);
  if (!gift) {
    res.status(400).json({ error: "Unknown gift" });
    return;
  }

  const [sender] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, senderFirebaseUid));
  const [receiver] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, receiverFirebaseUid));

  if (!sender || !receiver) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (sender.coinBalance < gift.coinCost) {
    res.status(402).json({ error: "Insufficient coins" });
    return;
  }

  const coinsCredited = Math.floor(gift.coinCost * PLATFORM_GIFT_HOST_SHARE);
  const newSenderBalance = sender.coinBalance - gift.coinCost;
  const newReceiverBalance = receiver.coinBalance + coinsCredited;

  await db
    .update(usersTable)
    .set({ coinBalance: newSenderBalance })
    .where(eq(usersTable.firebaseUid, senderFirebaseUid));

  await db
    .update(usersTable)
    .set({ coinBalance: newReceiverBalance })
    .where(eq(usersTable.firebaseUid, receiverFirebaseUid));

  await db.insert(coinTransactionsTable).values({
    firebaseUid: senderFirebaseUid,
    type: "debit",
    amount: gift.coinCost,
    description: `Gift sent: ${gift.name} ${gift.emoji} → ${receiver.displayName}`,
  });

  if (coinsCredited > 0) {
    await db.insert(coinTransactionsTable).values({
      firebaseUid: receiverFirebaseUid,
      type: "credit",
      amount: coinsCredited,
      description: `Gift received: ${gift.name} ${gift.emoji} from ${sender.displayName}`,
    });
  }

  const callIdNum = callId ? parseInt(callId, 10) : null;
  await db.insert(giftSendsTable).values({
    senderUid: senderFirebaseUid,
    receiverUid: receiverFirebaseUid,
    giftKey: gift.key,
    giftName: gift.name,
    coinCost: gift.coinCost,
    coinsCredited,
    context,
    callId: callIdNum && !isNaN(callIdNum) ? callIdNum : null,
  });

  res.json({
    giftKey: gift.key,
    coinCost: gift.coinCost,
    coinsCredited,
    newSenderBalance,
  });
});

router.get("/gifts/history", async (req, res): Promise<void> => {
  const parsed = GetGiftHistoryQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const uid = parsed.data.firebaseUid;
  const items = await db
    .select()
    .from(giftSendsTable)
    .where(or(eq(giftSendsTable.senderUid, uid), eq(giftSendsTable.receiverUid, uid)))
    .orderBy(desc(giftSendsTable.createdAt))
    .limit(100);

  res.json(
    items.map((g) => ({
      id: String(g.id),
      direction: g.senderUid === uid ? "sent" : "received",
      otherUserUid: g.senderUid === uid ? g.receiverUid : g.senderUid,
      giftKey: g.giftKey,
      giftName: g.giftName,
      coinAmount: g.senderUid === uid ? g.coinCost : g.coinsCredited,
      context: g.context,
      createdAt: g.createdAt.toISOString(),
    }))
  );
});

export default router;
