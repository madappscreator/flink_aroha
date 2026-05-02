import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";

const USERS_COL = "users";

// ─── Date of birth ───────────────────────────────────────────────────────────

export async function saveUserDob(uid: string, dateOfBirth: string): Promise<void> {
  const ref = doc(db, USERS_COL, uid);
  try {
    await updateDoc(ref, { dateOfBirth });
  } catch {
    await setDoc(ref, { dateOfBirth }, { merge: true });
  }
}

export async function getUserDob(uid: string): Promise<string | null> {
  try {
    const snap = await getDoc(doc(db, USERS_COL, uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return typeof data?.dateOfBirth === "string" ? data.dateOfBirth : null;
  } catch {
    return null;
  }
}

// ─── Block / Unblock ─────────────────────────────────────────────────────────

export interface BlockedUserEntry {
  uid: string;
  displayName: string;
  photoUrl: string;
  blockedAt: string;
}

export async function blockUser(
  myUid: string,
  target: { uid: string; displayName: string; photoUrl?: string }
): Promise<void> {
  const ref = doc(db, USERS_COL, myUid, "blocked_users", target.uid);
  await setDoc(ref, {
    uid: target.uid,
    displayName: target.displayName,
    photoUrl: target.photoUrl ?? "",
    blockedAt: new Date().toISOString(),
  });
}

export async function unblockUser(myUid: string, targetUid: string): Promise<void> {
  await deleteDoc(doc(db, USERS_COL, myUid, "blocked_users", targetUid));
}

export async function isUserBlocked(myUid: string, targetUid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, USERS_COL, myUid, "blocked_users", targetUid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function getBlockedUsers(myUid: string): Promise<BlockedUserEntry[]> {
  try {
    const snap = await getDocs(collection(db, USERS_COL, myUid, "blocked_users"));
    return snap.docs.map((d) => d.data() as BlockedUserEntry);
  } catch {
    return [];
  }
}

export async function getBlockedUserIds(myUid: string): Promise<string[]> {
  const users = await getBlockedUsers(myUid);
  return users.map((u) => u.uid);
}

// ─── Reports ──────────────────────────────────────────────────────────────────

export type ReportReason =
  | "inappropriate_behavior"
  | "harassment"
  | "soliciting_contact"
  | "fake_profile"
  | "scam_fraud"
  | "other";

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  inappropriate_behavior: "Inappropriate behavior",
  harassment: "Harassment",
  soliciting_contact: "Soliciting contact",
  fake_profile: "Fake profile",
  scam_fraud: "Scam / Fraud",
  other: "Other",
};

export async function submitReport(opts: {
  reporterUid: string;
  reportedUid: string;
  reason: ReportReason;
  description?: string;
}): Promise<void> {
  const { reporterUid, reportedUid, reason, description } = opts;

  await addDoc(collection(db, "reports"), {
    reporterUid,
    reportedUid,
    reason,
    description: description ?? "",
    timestamp: new Date().toISOString(),
    status: "pending",
  });

  // Auto-flag user after 3 reports.
  const reportsSnap = await getDocs(
    query(collection(db, "reports"), where("reportedUid", "==", reportedUid))
  );
  if (reportsSnap.size >= 3) {
    await setDoc(doc(db, USERS_COL, reportedUid), { flagged: true }, { merge: true });
  }
}

// ─── Messages (Firestore real-time) ──────────────────────────────────────────

export interface FirestoreMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  senderName: string;
  content: string;
  createdAt: Date;
}

export interface FirestoreConversation {
  id: string;
  participants: string[];
  participantNames: Record<string, string>;
  participantPhotos: Record<string, string>;
  lastMessage: string;
  lastMessageAt: Date | null;
  lastMessageSenderUid: string;
}

/**
 * Subscribe to a user's conversations list.
 * Results are sorted client-side (newest first) to avoid requiring a
 * composite Firestore index on participants + lastMessageAt.
 */
export function subscribeToConversations(
  uid: string,
  callback: (convs: FirestoreConversation[]) => void
): Unsubscribe {
  const q = query(
    collection(db, "conversations"),
    where("participants", "array-contains", uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const convs: FirestoreConversation[] = snap.docs.map((d) => {
        const data = d.data();
        const raw = data.lastMessageAt;
        let lastMessageAt: Date | null = null;
        if (raw) {
          // Firestore Timestamp has .toDate(); ISO strings need new Date()
          lastMessageAt = typeof raw.toDate === "function" ? raw.toDate() : new Date(raw);
        }
        return {
          id: d.id,
          participants: (data.participants as string[]) ?? [],
          participantNames: (data.participantNames as Record<string, string>) ?? {},
          participantPhotos: (data.participantPhotos as Record<string, string>) ?? {},
          lastMessage: (data.lastMessage as string) ?? "",
          lastMessageAt,
          lastMessageSenderUid: (data.lastMessageSenderUid as string) ?? "",
        };
      });
      // Sort newest first client-side
      convs.sort((a, b) => (b.lastMessageAt?.getTime() ?? 0) - (a.lastMessageAt?.getTime() ?? 0));
      callback(convs);
    },
    () => callback([]) // on error, return empty
  );
}

/**
 * Subscribe to messages in a conversation (oldest first, capped at 100).
 */
export function subscribeToMessages(
  conversationId: string,
  callback: (msgs: FirestoreMessage[]) => void
): Unsubscribe {
  const q = query(
    collection(db, "conversations", conversationId, "messages"),
    orderBy("createdAt", "asc"),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs: FirestoreMessage[] = snap.docs.map((d) => {
        const data = d.data();
        const raw = data.createdAt;
        const createdAt =
          raw && typeof raw.toDate === "function" ? raw.toDate() : new Date(raw ?? 0);
        return {
          id: d.id,
          conversationId,
          senderUid: (data.senderUid as string) ?? "",
          senderName: (data.senderName as string) ?? "",
          content: (data.content as string) ?? "",
          createdAt,
        };
      });
      callback(msgs);
    },
    () => callback([])
  );
}
