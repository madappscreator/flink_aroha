import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation } from "wouter";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { useAuth } from "./auth-context";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Phone, PhoneOff, Video } from "lucide-react";
import { resolvePhotoUrl } from "./photo-url";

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

export type CallDeclinedPayload = {
  callId: string;
  reason: "declined" | "missed";
};

type IncomingCallContextValue = {
  /**
   * Subscribe to call_declined events for the current user (used by the caller's call screen).
   * Returns an unsubscribe function.
   */
  onCallDeclined: (cb: (payload: CallDeclinedPayload) => void) => () => void;
};

const IncomingCallContext = createContext<IncomingCallContextValue>({
  onCallDeclined: () => () => {},
});

export const useCallSignaling = () => useContext(IncomingCallContext);

const RING_TIMEOUT_MS = 30000;

export function IncomingCallProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [incoming, setIncoming] = useState<IncomingCallPayload | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const declinedListenersRef = useRef<Set<(p: CallDeclinedPayload) => void>>(new Set());
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Subscribe to user:{uid} channel for incoming_call + call_declined events
  useEffect(() => {
    if (!user?.uid) return;

    const channelName = `user:${user.uid}`;
    console.log("[Signaling] Subscribing to", channelName);

    const channel = supabase.channel(channelName, {
      config: { broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: "incoming_call" }, ({ payload }) => {
        console.log("[Signaling] incoming_call received", payload);
        const p = payload as IncomingCallPayload;
        setIncoming(p);
        if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = setTimeout(() => {
          console.log("[Signaling] ring timeout — auto-dismiss");
          setIncoming(null);
        }, RING_TIMEOUT_MS);
      })
      .on("broadcast", { event: "call_declined" }, ({ payload }) => {
        console.log("[Signaling] call_declined received", payload);
        const p = payload as CallDeclinedPayload;
        declinedListenersRef.current.forEach((cb) => cb(p));
      })
      .subscribe((status) => {
        console.log("[Signaling] channel status", channelName, status);
      });

    channelRef.current = channel;

    return () => {
      console.log("[Signaling] Unsubscribing from", channelName);
      if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [user?.uid]);

  const accept = () => {
    if (!incoming) return;
    if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
    const params = new URLSearchParams({
      token: incoming.agoraToken,
      callId: incoming.callId,
      agoraUid: String(incoming.agoraUid),
      peerName: incoming.callerName,
      peerUid: incoming.callerUid,
    });
    if (incoming.callerPhoto) params.set("peerPhoto", incoming.callerPhoto);
    if (incoming.isRandom) params.set("random", "1");
    if (incoming.maxDurationSeconds) params.set("maxSeconds", String(incoming.maxDurationSeconds));
    console.log("[Signaling] Accepted, navigating to call", incoming.channelName);
    setIncoming(null);
    setLocation(`/call/${incoming.channelName}?${params.toString()}`);
  };

  const decline = async () => {
    if (!incoming || !user?.uid) return;
    if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
    const callId = incoming.callId;
    const callerUid = incoming.callerUid;
    setIncoming(null);
    console.log("[Signaling] Declining call", callId, "→ caller", callerUid);
    const ch = supabase.channel(`user:${callerUid}`, {
      config: { broadcast: { self: false } },
    });
    try {
      await new Promise<void>((resolve) => {
        ch.subscribe((status) => {
          if (status === "SUBSCRIBED") resolve();
        });
        setTimeout(resolve, 2000);
      });
      await ch.send({
        type: "broadcast",
        event: "call_declined",
        payload: { callId, reason: "declined" } satisfies CallDeclinedPayload,
      });
    } catch (err) {
      console.error("[Signaling] Failed to send call_declined", err);
    } finally {
      supabase.removeChannel(ch);
    }
  };

  const onCallDeclined = (cb: (p: CallDeclinedPayload) => void) => {
    declinedListenersRef.current.add(cb);
    return () => {
      declinedListenersRef.current.delete(cb);
    };
  };

  const photoUrl = incoming?.callerPhoto ? resolvePhotoUrl(incoming.callerPhoto) : undefined;

  return (
    <IncomingCallContext.Provider value={{ onCallDeclined }}>
      {children}
      <Dialog open={!!incoming} onOpenChange={(open) => !open && decline()}>
        <DialogContent className="sm:max-w-md p-0 overflow-hidden border-none bg-gradient-to-br from-zinc-900 via-violet-950 to-zinc-900 text-white">
          <div className="p-8 flex flex-col items-center text-center space-y-5">
            <DialogTitle className="sr-only">Incoming Call</DialogTitle>
            <DialogDescription className="sr-only">
              {incoming?.callerName} is calling you
            </DialogDescription>

            <div className="text-xs uppercase tracking-[0.2em] text-white/60 flex items-center gap-2">
              <Video className="w-3.5 h-3.5" />
              {incoming?.isRandom ? "Random Video Call" : "Incoming Video Call"}
            </div>

            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-primary/40 animate-ping" />
              <Avatar className="w-28 h-28 border-4 border-white/20 relative">
                <AvatarImage src={photoUrl} />
                <AvatarFallback className="bg-primary/20 text-3xl">
                  {incoming?.callerName?.[0]?.toUpperCase() ?? "?"}
                </AvatarFallback>
              </Avatar>
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl font-serif font-bold" data-testid="text-incoming-caller">
                {incoming?.callerName}
              </h2>
              <p className="text-sm text-white/60">is calling…</p>
            </div>

            <div className="flex items-center justify-center gap-12 pt-3 w-full">
              <div className="flex flex-col items-center gap-2">
                <Button
                  size="icon"
                  variant="destructive"
                  className="w-16 h-16 rounded-full shadow-[0_0_20px_rgba(239,68,68,0.5)] hover:scale-105 transition-transform"
                  onClick={decline}
                  data-testid="button-decline-call"
                >
                  <PhoneOff className="w-7 h-7" />
                </Button>
                <span className="text-xs text-white/60">Decline</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <Button
                  size="icon"
                  className="w-16 h-16 rounded-full bg-green-500 hover:bg-green-600 shadow-[0_0_20px_rgba(34,197,94,0.5)] hover:scale-105 transition-transform"
                  onClick={accept}
                  data-testid="button-accept-call"
                >
                  <Phone className="w-7 h-7" />
                </Button>
                <span className="text-xs text-white/60">Accept</span>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </IncomingCallContext.Provider>
  );
}
