/**
 * Server-side Firestore REST helpers for the messages feature.
 * Writes messages + conversation metadata to Firestore so clients
 * can subscribe to real-time updates via the Firebase SDK.
 *
 * Authentication model: the server writes as "unauthenticated" using the
 * public API key. Firestore security rules allow writes to
 * /conversations/** from any origin (server is the only writer).
 */

const projectId = process.env.FIREBASE_PROJECT_ID;
const apiKey = process.env.FIREBASE_API_KEY;
const BASE = projectId
  ? `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`
  : null;

function key() {
  return apiKey ? `?key=${apiKey}` : "";
}

// ── Firestore value helpers ────────────────────────────────────────────────
function str(v: string) {
  return { stringValue: v };
}
function ts(iso: string) {
  return { timestampValue: iso };
}
function arrStr(values: string[]) {
  return { arrayValue: { values: values.map((v) => ({ stringValue: v })) } };
}
function mapStr(obj: Record<string, string>) {
  return {
    mapValue: {
      fields: Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, str(v)])),
    },
  };
}

// ── Public API ─────────────────────────────────────────────────────────────

export interface WriteMessageOpts {
  conversationId: string;
  senderUid: string;
  senderName: string;
  senderPhoto: string;
  receiverUid: string;
  receiverName: string;
  receiverPhoto: string;
  content: string;
}

/**
 * Write a single message to Firestore and upsert the parent conversation doc.
 * Returns the auto-generated Firestore document ID.
 * Throws on Firestore errors.
 */
export async function writeMessageToFirestore(
  opts: WriteMessageOpts
): Promise<string> {
  if (!BASE || !apiKey) {
    throw new Error("Firebase not configured (FIREBASE_PROJECT_ID / FIREBASE_API_KEY missing)");
  }

  const now = new Date().toISOString();
  const {
    conversationId,
    senderUid,
    senderName,
    senderPhoto,
    receiverUid,
    receiverName,
    receiverPhoto,
    content,
  } = opts;

  // 1. Create message document (auto-ID via POST)
  const msgRes = await fetch(
    `${BASE}/conversations/${conversationId}/messages${key()}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          conversationId: str(conversationId),
          senderUid: str(senderUid),
          senderName: str(senderName),
          content: str(content),
          createdAt: ts(now),
        },
      }),
    }
  );

  if (!msgRes.ok) {
    const text = await msgRes.text().catch(() => "");
    throw new Error(`Firestore message write failed (${msgRes.status}): ${text}`);
  }

  const msgJson = (await msgRes.json()) as { name: string };
  // name format: "projects/.../documents/conversations/{id}/messages/{docId}"
  const msgId = msgJson.name.split("/").pop() ?? now;

  // 2. Upsert conversation document (PATCH without mask = full overwrite/create)
  const convRes = await fetch(
    `${BASE}/conversations/${conversationId}${key()}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fields: {
          id: str(conversationId),
          participants: arrStr([senderUid, receiverUid]),
          participantNames: mapStr({ [senderUid]: senderName, [receiverUid]: receiverName }),
          participantPhotos: mapStr({ [senderUid]: senderPhoto, [receiverUid]: receiverPhoto }),
          lastMessage: str(content),
          lastMessageAt: ts(now),
          lastMessageSenderUid: str(senderUid),
        },
      }),
    }
  );

  if (!convRes.ok) {
    // Non-fatal: message is already saved, only the conversation metadata failed.
    const text = await convRes.text().catch(() => "");
    throw new Error(`Firestore conversation upsert failed (${convRes.status}): ${text}`);
  }

  return msgId;
}
