import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { SendMessageBody } from "@workspace/api-zod";
import { filterContent, BLOCK_MESSAGE } from "../lib/content-filter";
import { logBlockedMessage, checkUserBlocked } from "../lib/firestore-logger";
import { writeMessageToFirestore } from "../lib/firestore-messages";

const router: IRouter = Router();

// ── POST /messages/send ───────────────────────────────────────────────────────
// Validates content + block status, then writes the message to Firestore.
// Requires a Firebase ID token in the Authorization header (Bearer <token>) so
// the Firestore write is authenticated and passes security rules.
router.post("/messages/send", async (req, res): Promise<void> => {
  const parsed = SendMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { senderUid, receiverUid, content } = parsed.data;

  // ── Require Firebase ID token ─────────────────────────────────────────────
  const authHeader = req.headers.authorization ?? "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!idToken) {
    res.status(401).json({ error: "Authorization header with Bearer token required" });
    return;
  }

  // ── Block check ──────────────────────────────────────────────────────────
  const senderIsBlocked = await checkUserBlocked(receiverUid, senderUid);
  if (senderIsBlocked) {
    // Return 200 to avoid leaking block status to the sender.
    res.status(200).json({ blocked: true });
    return;
  }

  // ── Content filter ───────────────────────────────────────────────────────
  const filterResult = filterContent(content);
  if (filterResult.blocked) {
    req.log.warn(
      { senderUid, reason: filterResult.reason, match: filterResult.matchedText },
      "Message blocked by content filter"
    );
    logBlockedMessage({ userId: senderUid, content, reason: filterResult.reason });
    res.status(400).json({ error: BLOCK_MESSAGE });
    return;
  }

  // ── Resolve display names + photos from Postgres ─────────────────────────
  const [[senderRow], [receiverRow]] = await Promise.all([
    db.select().from(usersTable).where(eq(usersTable.firebaseUid, senderUid)).limit(1),
    db.select().from(usersTable).where(eq(usersTable.firebaseUid, receiverUid)).limit(1),
  ]);

  const senderName   = senderRow?.displayName?.trim()   || "User";
  const receiverName = receiverRow?.displayName?.trim()  || "User";
  const senderPhoto  = senderRow?.photoUrl               || "";
  const receiverPhoto = receiverRow?.photoUrl            || "";
  const conversationId = [senderUid, receiverUid].sort().join("_");

  // ── Write to Firestore (authenticated as the sender) ─────────────────────
  let msgId: string;
  try {
    msgId = await writeMessageToFirestore({
      conversationId,
      senderUid,
      senderName,
      senderPhoto,
      receiverUid,
      receiverName,
      receiverPhoto,
      content,
      idToken,
    });
  } catch (err: unknown) {
    req.log.error(
      { err: err instanceof Error ? err.message : String(err) },
      "Failed to write message to Firestore"
    );
    res.status(500).json({ error: "Failed to send message" });
    return;
  }

  res.status(201).json({
    id: msgId,
    conversationId,
    senderUid,
    senderName,
    content,
    createdAt: new Date().toISOString(),
  });
});

export default router;
