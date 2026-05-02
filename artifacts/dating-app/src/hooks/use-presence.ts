/**
 * Firebase Realtime Database presence hook.
 *
 * When a user is authenticated:
 *  1. Registers an onDisconnect() handler so RTDB automatically sets
 *     online=false when the connection drops (tab close, phone lock, crash).
 *  2. Sets online=true + lastSeen=serverTimestamp in RTDB.
 *  3. Mirrors the status to our API server (which updates Postgres + Firestore).
 *
 * This replaces the previous "always online" approach that could not detect
 * disconnections.
 */
import { useEffect, useRef } from "react";
import {
  ref,
  set,
  onDisconnect,
  onValue,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/database";
import { rtdb } from "@/lib/firebase";

export function usePresence(uid: string | null): void {
  const unsubRef = useRef<Unsubscribe | null>(null);

  useEffect(() => {
    if (!uid) return;

    const presenceRef  = ref(rtdb, `users/${uid}`);
    const connectedRef = ref(rtdb, ".info/connected");

    // Listen to the RTDB connection state.
    // Fires with true when connected, false when disconnected.
    unsubRef.current = onValue(connectedRef, async (snapshot) => {
      if (!snapshot.val()) {
        // RTDB not yet connected — mirror offline to API so Postgres/Firestore
        // are consistent even if onDisconnect() hasn't fired yet.
        fetch(`/api/users/${uid}/presence`, {
          method:  "PATCH",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({ online: false }),
        }).catch(() => {});
        return;
      }

      // ── Connected: register onDisconnect handler BEFORE going online ──────
      // If we set online=true first and then the tab closes before onDisconnect
      // is registered, RTDB would never clean up. Always register first.
      await onDisconnect(presenceRef).update({
        online:   false,
        lastSeen: serverTimestamp(),
      });

      // ── Now mark the user as online ────────────────────────────────────────
      await set(presenceRef, {
        online:   true,
        lastSeen: serverTimestamp(),
      });

      // Mirror to Postgres + Firestore via our API server
      fetch(`/api/users/${uid}/presence`, {
        method:  "PATCH",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ online: true }),
      }).catch(() => {});
    });

    return () => {
      if (unsubRef.current) {
        unsubRef.current();
        unsubRef.current = null;
      }
    };
  }, [uid]);
}

/**
 * Explicitly marks the user offline in RTDB and cancels the onDisconnect handler.
 * Call this before Firebase signOut so the user appears offline immediately
 * rather than waiting for the TCP timeout.
 */
export async function goOfflineNow(uid: string): Promise<void> {
  const presenceRef = ref(rtdb, `users/${uid}`);

  // Cancel the pending onDisconnect handler — we're handling it manually.
  await onDisconnect(presenceRef).cancel().catch(() => {});

  // Set offline in RTDB
  await set(presenceRef, {
    online:   false,
    lastSeen: serverTimestamp(),
  }).catch(() => {});

  // Mirror to Postgres + Firestore
  await fetch(`/api/users/${uid}/presence`, {
    method:  "PATCH",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ online: false }),
  }).catch(() => {});
}
