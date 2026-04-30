import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { logger } from "./logger";

let cachedClient: SupabaseClient | null = null;

function getClient(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    logger.warn("Supabase not configured — signaling disabled");
    return null;
  }
  cachedClient = createClient(url, key, {
    realtime: { params: { eventsPerSecond: 20 } },
  });
  return cachedClient;
}

export type IncomingCallPayload = {
  callId: string;
  channelName: string;
  appId: string;
  agoraToken: string;
  agoraUid: number;
  callerUid: string;
  callerName: string;
  callerPhoto: string | null;
  isRandom: boolean;
  maxDurationSeconds: number | null;
};

/**
 * Broadcast an "incoming_call" event to the receiver's user channel.
 * The receiver's frontend must be subscribed to `user:{firebaseUid}` to receive it.
 */
export async function broadcastIncomingCall(
  receiverFirebaseUid: string,
  payload: IncomingCallPayload
): Promise<void> {
  const supabase = getClient();
  if (!supabase) return;

  const channelName = `user:${receiverFirebaseUid}`;
  const channel = supabase.channel(channelName, {
    config: { broadcast: { ack: true, self: false } },
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("subscribe timeout")),
        5000
      );
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          clearTimeout(timeout);
          resolve();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(timeout);
          reject(new Error(`subscribe failed: ${status}`));
        }
      });
    });

    const result = await channel.send({
      type: "broadcast",
      event: "incoming_call",
      payload,
    });

    logger.info(
      { receiverFirebaseUid, callId: payload.callId, result },
      "Broadcast incoming_call"
    );
  } catch (err) {
    logger.error(
      { err, receiverFirebaseUid, callId: payload.callId },
      "Failed to broadcast incoming_call"
    );
  } finally {
    await supabase.removeChannel(channel);
  }
}
