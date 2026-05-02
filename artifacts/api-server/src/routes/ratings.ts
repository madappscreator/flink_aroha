import { Router } from "express";
import { eq, sql } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";

const router = Router();

const FS_BASE = process.env.FIRESTORE_BASE_URL;
const FS_KEY  = process.env.FIREBASE_API_KEY;

type FsValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { arrayValue: { values: Array<{ stringValue: string }> } };

function toFsValue(v: unknown): FsValue {
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return { doubleValue: v };
  if (Array.isArray(v))
    return { arrayValue: { values: v.map((item) => ({ stringValue: String(item) })) } };
  return { stringValue: String(v) };
}

async function firestoreSet(col: string, docId: string, data: Record<string, unknown>): Promise<void> {
  if (!FS_BASE || !FS_KEY) return;
  const mask = Object.keys(data)
    .map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join("&");
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toFsValue(v)]));
  await fetch(`${FS_BASE}/${col}/${docId}?${mask}&key=${FS_KEY}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  }).catch(() => {});
}

async function firestoreGet(col: string, docId: string): Promise<Record<string, unknown> | null> {
  if (!FS_BASE || !FS_KEY) return null;
  try {
    const res = await fetch(`${FS_BASE}/${col}/${docId}?key=${FS_KEY}`);
    if (!res.ok) return null;
    const json = await res.json() as { fields?: Record<string, Record<string, unknown>> };
    if (!json.fields) return null;
    return Object.fromEntries(
      Object.entries(json.fields).map(([k, fv]) => {
        if ("stringValue"  in fv) return [k, fv.stringValue];
        if ("integerValue" in fv) return [k, Number(fv.integerValue)];
        if ("doubleValue"  in fv) return [k, Number(fv.doubleValue)];
        if ("booleanValue" in fv) return [k, fv.booleanValue];
        if ("arrayValue"   in fv) {
          const arr = fv.arrayValue as { values?: Array<{ stringValue?: string }> };
          return [k, (arr.values ?? []).map((item) => item.stringValue ?? "")];
        }
        return [k, null];
      })
    );
  } catch {
    return null;
  }
}

const VALID_FLAGS = ["respectful", "uncomfortable", "shared_contact"] as const;
type RatingFlag = typeof VALID_FLAGS[number];

router.post("/ratings", async (req, res): Promise<void> => {
  const body = req.body as Record<string, unknown>;
  const { callId, ratedByUid, ratedUserUid, ratedUserGender, stars, comment, flags } = body;

  if (
    typeof callId        !== "string" || !callId ||
    typeof ratedByUid   !== "string" || !ratedByUid ||
    typeof ratedUserUid !== "string" || !ratedUserUid ||
    typeof stars        !== "number" || stars < 1 || stars > 5 ||
    !["male", "female", "other"].includes(String(ratedUserGender))
  ) {
    res.status(400).json({ error: "Invalid rating payload" });
    return;
  }

  const safeComment = typeof comment === "string" ? comment.slice(0, 100) : undefined;
  const safeFlags: RatingFlag[] = Array.isArray(flags)
    ? (flags as unknown[]).filter((f): f is RatingFlag => VALID_FLAGS.includes(f as RatingFlag))
    : [];

  // One rating doc per caller per call: callId_ratedByUid
  const docId = `${callId}_${ratedByUid}`;
  const gender = String(ratedUserGender) as "male" | "female" | "other";

  await firestoreSet("ratings", docId, {
    ratedByUid:      String(ratedByUid),
    ratedUserUid:    String(ratedUserUid),
    stars:           Number(stars),
    comment:         safeComment ?? "",
    flags:           safeFlags,
    timestamp:       new Date().toISOString(),
  });

  // Incrementally update Postgres running average
  await db
    .update(usersTable)
    .set({
      avgRating:   sql`(avg_rating * rating_count + ${Number(stars)}) / (rating_count + 1)`,
      ratingCount: sql`rating_count + 1`,
    })
    .where(eq(usersTable.firebaseUid, String(ratedUserUid)));

  const [updated] = await db
    .select({
      avgRating:   usersTable.avgRating,
      ratingCount: usersTable.ratingCount,
    })
    .from(usersTable)
    .where(eq(usersTable.firebaseUid, String(ratedUserUid)));

  if (updated) {
    await firestoreSet("users", String(ratedUserUid), {
      avgRating:   updated.avgRating,
      ratingCount: updated.ratingCount,
    });

    // Auto-flag woman: avg < 3.5 after 10+ ratings
    if (gender === "female" && updated.ratingCount >= 10 && updated.avgRating < 3.5) {
      await firestoreSet("users", String(ratedUserUid), { low_rating: true });
    }
  }

  // Track "uncomfortable" flags → auto-suspend man after 3
  if (safeFlags.includes("uncomfortable")) {
    const userDoc = await firestoreGet("users", String(ratedUserUid));
    const prev = typeof userDoc?.uncomfortableFlags === "number" ? userDoc.uncomfortableFlags : 0;
    const next = prev + 1;
    await firestoreSet("users", String(ratedUserUid), { uncomfortableFlags: next });

    if (next >= 3) {
      const suspendUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      await db
        .update(usersTable)
        .set({ suspended: true })
        .where(eq(usersTable.firebaseUid, String(ratedUserUid)));
      await firestoreSet("users", String(ratedUserUid), {
        suspended:      "true",
        suspendedUntil: suspendUntil,
      });
      req.log.info({ ratedUserUid }, "Auto-suspended after 3 uncomfortable flags");
    }
  }

  req.log.info({ docId, stars, gender }, "Rating saved");
  res.json({ ok: true });
});

export default router;
