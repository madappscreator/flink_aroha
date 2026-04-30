import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import crypto from "crypto";
import Razorpay from "razorpay";
import { db, usersTable, coinTransactionsTable } from "@workspace/db";
import {
  GetCoinWalletQueryParams,
  CreateCoinOrderBody,
  VerifyCoinPaymentBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

const COIN_PACKAGES = [
  { id: "pack_50", name: "Starter Pack", coins: 50, priceInr: 49, bonusCoins: 0, popular: false },
  { id: "pack_150", name: "Value Pack", coins: 150, priceInr: 129, bonusCoins: 10, popular: false },
  { id: "pack_350", name: "Popular Pack", coins: 350, priceInr: 299, bonusCoins: 30, popular: true },
  { id: "pack_700", name: "Premium Pack", coins: 700, priceInr: 549, bonusCoins: 100, popular: false },
  { id: "pack_1500", name: "Ultimate Pack", coins: 1500, priceInr: 999, bonusCoins: 250, popular: false },
];

const getRazorpay = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay keys not configured");
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};

router.get("/coins/packages", async (_req, res): Promise<void> => {
  res.json(COIN_PACKAGES);
});

router.get("/coins/wallet", async (req, res): Promise<void> => {
  const parsed = GetCoinWalletQueryParams.safeParse(req.query);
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

  const transactions = await db
    .select()
    .from(coinTransactionsTable)
    .where(eq(coinTransactionsTable.firebaseUid, parsed.data.firebaseUid))
    .orderBy(desc(coinTransactionsTable.createdAt))
    .limit(50);

  res.json({
    firebaseUid: parsed.data.firebaseUid,
    balance: user.coinBalance,
    transactions: transactions.map((t) => ({
      ...t,
      id: String(t.id),
      createdAt: t.createdAt.toISOString(),
    })),
  });
});

router.post("/coins/order", async (req, res): Promise<void> => {
  const parsed = CreateCoinOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Female users earn coins instead of buying them — block purchase server-side.
  const [buyer] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, parsed.data.firebaseUid));
  if (!buyer) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  if (buyer.gender === "female") {
    res.status(403).json({
      error: "Coin purchases are not available for this account type",
    });
    return;
  }

  const pkg = COIN_PACKAGES.find((p) => p.id === parsed.data.packageId);
  if (!pkg) {
    res.status(404).json({ error: "Package not found" });
    return;
  }

  const razorpay = getRazorpay();
  const order = await razorpay.orders.create({
    amount: pkg.priceInr * 100, // paise
    currency: "INR",
    receipt: `receipt_${Date.now()}`,
  });

  res.json({
    orderId: order.id,
    amount: pkg.priceInr,
    currency: "INR",
    keyId: process.env.RAZORPAY_KEY_ID || "",
    packageId: pkg.id,
    coins: pkg.coins + pkg.bonusCoins,
  });
});

router.post("/coins/verify", async (req, res): Promise<void> => {
  const parsed = VerifyCoinPaymentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { firebaseUid, razorpayOrderId, razorpayPaymentId, razorpaySignature, packageId } = parsed.data;

  // Verify signature
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  const body = razorpayOrderId + "|" + razorpayPaymentId;
  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(body)
    .digest("hex");

  if (expectedSignature !== razorpaySignature) {
    res.status(400).json({ error: "Invalid payment signature" });
    return;
  }

  const pkg = COIN_PACKAGES.find((p) => p.id === packageId);
  if (!pkg) {
    res.status(404).json({ error: "Package not found" });
    return;
  }

  const totalCoins = pkg.coins + pkg.bonusCoins;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  if (user.gender === "female") {
    res.status(403).json({
      error: "Coin purchases are not available for this account type",
    });
    return;
  }

  await db
    .update(usersTable)
    .set({ coinBalance: user.coinBalance + totalCoins })
    .where(eq(usersTable.firebaseUid, firebaseUid));

  await db.insert(coinTransactionsTable).values({
    firebaseUid,
    type: "purchase",
    amount: totalCoins,
    description: `Purchased ${pkg.name} (${totalCoins} coins)`,
    razorpayOrderId,
    razorpayPaymentId,
  });

  const updatedUser = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, firebaseUid));

  const transactions = await db
    .select()
    .from(coinTransactionsTable)
    .where(eq(coinTransactionsTable.firebaseUid, firebaseUid))
    .orderBy(desc(coinTransactionsTable.createdAt))
    .limit(50);

  res.json({
    firebaseUid,
    balance: updatedUser[0].coinBalance,
    transactions: transactions.map((t) => ({
      ...t,
      id: String(t.id),
      createdAt: t.createdAt.toISOString(),
    })),
  });
});

export default router;
