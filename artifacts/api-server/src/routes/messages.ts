import { Router, type IRouter } from "express";
import { createClient } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import {
  GetConversationsQueryParams,
  GetMessagesParams,
  GetMessagesQueryParams,
  SendMessageBody,
} from "@workspace/api-zod";
import { filterContent, BLOCK_MESSAGE } from "../lib/content-filter";
import { logBlockedMessage, checkUserBlocked } from "../lib/firestore-logger";

const router: IRouter = Router();

const getSupabase = () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase not configured");
  return createClient(url, key);
};

router.get("/messages/conversations", async (req, res): Promise<void> => {
  const parsed = GetConversationsQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const supabase = getSupabase();
  const uid = parsed.data.firebaseUid;

  const { data: messages, error } = await supabase
    .from("messages")
    .select("*")
    .or(`sender_uid.eq.${uid},receiver_uid.eq.${uid}`)
    .order("created_at", { ascending: false });

  if (error) {
    req.log.error({ error }, "Failed to fetch conversations");
    res.status(500).json({ error: "Failed to fetch conversations" });
    return;
  }

  // Group into unique conversations keyed by convId
  const convMap = new Map<string, {
    id: string;
    otherUserId: string;
    lastMessage: string | null;
    lastMessageAt: string | null;
    unreadCount: number;
  }>();

  for (const msg of messages ?? []) {
    const otherUid = msg.sender_uid === uid ? msg.receiver_uid : msg.sender_uid;
    const convId = [uid, otherUid].sort().join("_");
    if (!convMap.has(convId)) {
      convMap.set(convId, {
        id: convId,
        otherUserId: otherUid,
        lastMessage: msg.content,
        lastMessageAt: msg.created_at,
        unreadCount: 0,
      });
    }
  }

  // Bulk-resolve display names + photos from Postgres
  const otherUids = Array.from(convMap.values()).map((c) => c.otherUserId);
  const userRows = otherUids.length > 0
    ? await Promise.all(
        otherUids.map((id) =>
          db.select().from(usersTable).where(eq(usersTable.firebaseUid, id)).limit(1)
        )
      )
    : [];

  const userMap = new Map<string, { displayName: string; photoUrl: string | null }>();
  for (let i = 0; i < otherUids.length; i++) {
    const row = userRows[i]?.[0];
    if (row) {
      userMap.set(otherUids[i], { displayName: row.displayName, photoUrl: row.photoUrl ?? null });
    }
  }

  const result = Array.from(convMap.values()).map((conv) => {
    const info = userMap.get(conv.otherUserId);
    return {
      ...conv,
      otherUserName: info?.displayName ?? conv.otherUserId,
      otherUserPhoto: info?.photoUrl ?? null,
    };
  });

  res.json(result);
});

router.get("/messages/:conversationId", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.conversationId)
    ? req.params.conversationId[0]
    : req.params.conversationId;

  const paramsParsed = GetMessagesParams.safeParse({ conversationId: rawId });
  if (!paramsParsed.success) {
    res.status(400).json({ error: paramsParsed.error.message });
    return;
  }

  const queryParsed = GetMessagesQueryParams.safeParse(req.query);
  const limit = queryParsed.success ? (queryParsed.data.limit ?? 50) : 50;

  const supabase = getSupabase();
  const parts = rawId.split("_");
  if (parts.length !== 2) {
    res.status(400).json({ error: "Invalid conversation ID" });
    return;
  }
  const [uid1, uid2] = parts;

  const { data: messages, error } = await supabase
    .from("messages")
    .select("*")
    .or(
      `and(sender_uid.eq.${uid1},receiver_uid.eq.${uid2}),and(sender_uid.eq.${uid2},receiver_uid.eq.${uid1})`
    )
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) {
    req.log.error({ error }, "Failed to fetch messages");
    res.status(500).json({ error: "Failed to fetch messages" });
    return;
  }

  // Resolve sender display names
  const senderUids = [...new Set((messages ?? []).map((m) => m.sender_uid))];
  const senderRows = await Promise.all(
    senderUids.map((id) =>
      db.select().from(usersTable).where(eq(usersTable.firebaseUid, id)).limit(1)
    )
  );
  const senderMap = new Map<string, string>();
  for (let i = 0; i < senderUids.length; i++) {
    const row = senderRows[i]?.[0];
    if (row) senderMap.set(senderUids[i], row.displayName);
  }

  res.json(
    (messages ?? []).map((m) => ({
      id: String(m.id),
      conversationId: rawId,
      senderUid: m.sender_uid,
      senderName: senderMap.get(m.sender_uid) ?? m.sender_uid,
      content: m.content,
      createdAt: m.created_at,
    }))
  );
});

router.post("/messages/send", async (req, res): Promise<void> => {
  const parsed = SendMessageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { senderUid, receiverUid, content } = parsed.data;

  // ── Block check ───────────────────────────────────────────────────────────
  // Reject silently if the receiver has blocked the sender.
  const senderIsBlocked = await checkUserBlocked(receiverUid, senderUid);
  if (senderIsBlocked) {
    // Return 200 to avoid leaking block status to the sender.
    res.status(200).json({ blocked: true });
    return;
  }
  // ─────────────────────────────────────────────────────────────────────────

  // ── Content filter ────────────────────────────────────────────────────────
  // Run before any DB/Supabase work so blocked messages are never saved.
  const filterResult = filterContent(content);
  if (filterResult.blocked) {
    req.log.warn(
      { senderUid, reason: filterResult.reason, match: filterResult.matchedText },
      "Message blocked by content filter"
    );
    // Fire-and-forget: log to Postgres, auto-flag user at 3+ attempts/24h.
    logBlockedMessage({
      userId: senderUid,
      content,
      reason: filterResult.reason,
    });
    res.status(403).json({ error: BLOCK_MESSAGE });
    return;
  }
  // ─────────────────────────────────────────────────────────────────────────

  const supabase = getSupabase();

  // Resolve sender + receiver display names from Postgres so we can persist
  // them on the Supabase row. Fallback to "User" when the profile lookup fails.
  const [senderRow] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, senderUid))
    .limit(1);

  const [receiverRow] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, receiverUid))
    .limit(1);

  const senderName = senderRow?.displayName?.trim() || "User";
  const receiverName = receiverRow?.displayName?.trim() || "User";

  // Build insert payload. We try to write `receiver_name` too, but if the
  // Supabase column does not exist yet we fall back to writing only
  // `sender_name` so the primary fix still applies.
  const basePayload = {
    sender_uid: senderUid,
    receiver_uid: receiverUid,
    sender_name: senderName,
    content,
    created_at: new Date().toISOString(),
  };

  let inserted = await supabase
    .from("messages")
    .insert({ ...basePayload, receiver_name: receiverName })
    .select()
    .single();

  if (inserted.error && /receiver_name/i.test(inserted.error.message)) {
    req.log.warn(
      { msg: inserted.error.message },
      "messages.receiver_name column missing — retrying without it"
    );
    inserted = await supabase
      .from("messages")
      .insert(basePayload)
      .select()
      .single();
  }

  if (inserted.error) {
    req.log.error({ error: inserted.error }, "Failed to send message");
    res.status(500).json({ error: "Failed to send message" });
    return;
  }

  const data = inserted.data;
  const convId = [senderUid, receiverUid].sort().join("_");

  res.status(201).json({
    id: String(data.id),
    conversationId: convId,
    senderUid,
    senderName,
    content,
    createdAt: data.created_at,
  });
});

export default router;
