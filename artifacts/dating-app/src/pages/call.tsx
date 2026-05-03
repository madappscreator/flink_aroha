import { useEffect, useState, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import {
  useEndCall,
  useGetMyProfile,
  useGetCoinPackages,
} from "@workspace/api-client-react";
import { useRazorpay } from "@/hooks/use-razorpay";
import AgoraRTC, {
  IAgoraRTCClient,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
} from "agora-rtc-sdk-ng";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Loader2,
  AlertTriangle,
  Coins,
  Zap,
  X,
} from "lucide-react";
import { ENV } from "@/lib/env";
import { useToast } from "@/hooks/use-toast";
import { useCallSignaling } from "@/lib/incoming-call";
import { resolvePhotoUrl } from "@/lib/photo-url";
import { doc, onSnapshot } from "firebase/firestore";
import { db as firestoreDb } from "@/lib/firebase";

export default function Call() {
  const { channelName } = useParams<{ channelName: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const { onCallDeclined } = useCallSignaling();
  // ── URL params (stable, parsed once on mount) ───────────────────────────
  const params = useRef<URLSearchParams>(new URLSearchParams(window.location.search));
  const token       = params.current.get("token") || "";
  const callId      = params.current.get("callId") || "";
  const agoraUid    = parseInt(params.current.get("agoraUid") || "0", 10);
  const peerName    = params.current.get("peerName") || "";
  const peerPhoto   = params.current.get("peerPhoto") || "";
  const peerUid     = params.current.get("peerUid") || "";
  const peerGender  = params.current.get("peerGender") || "female";
  const isRandom    = params.current.get("random") === "1";
  const maxSeconds  = parseInt(params.current.get("maxSeconds") || "0", 10);
  const callRate    = parseInt(params.current.get("callRate") || "45", 10); // coins/min

  // ── Agora state ──────────────────────────────────────────────────────────
  const [client, setClient]               = useState<IAgoraRTCClient | null>(null);
  const [localAudioTrack, setLocalAudioTrack] = useState<IMicrophoneAudioTrack | null>(null);
  const [localVideoTrack, setLocalVideoTrack] = useState<ICameraVideoTrack | null>(null);
  const [hasRemoteVideo, setHasRemoteVideo]   = useState(false);
  const [hasRemoteJoined, setHasRemoteJoined] = useState(false);
  const [isMuted, setIsMuted]             = useState(false);
  const [isVideoOff, setIsVideoOff]       = useState(false);
  const [duration, setDuration]           = useState(0);
  const [hasJoined, setHasJoined]         = useState(false);

  const localVideoRef  = useRef<HTMLDivElement>(null);
  const remoteVideoRef = useRef<HTMLDivElement>(null);
  const timerRef       = useRef<ReturnType<typeof setInterval> | null>(null);
  const endingRef      = useRef(false);

  // ── Balance / low-balance state ──────────────────────────────────────────
  const [latestBalance, setLatestBalance]       = useState<number | null>(null);
  const [callStartBalance, setCallStartBalance] = useState<number | null>(null);
  const [showTopUpSheet, setShowTopUpSheet]     = useState(false);
  const [countdown, setCountdown]               = useState<number | null>(null);
  const [ranOutOfCoins, setRanOutOfCoins]        = useState(false);

  const countdownRef      = useRef<ReturnType<typeof setInterval> | null>(null);
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const { purchaseCoins } = useRazorpay();
  const { data: allPackages } = useGetCoinPackages();
  // Show 3 cheapest packages in the in-call sheet
  const topUpPackages = allPackages?.slice(0, 3) ?? [];

  // Poll balance every 30 s (enables top-up detection mid-call)
  const { data: myProfile, refetch: refetchProfile } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid, refetchInterval: 30_000, staleTime: 0 } }
  );
  const endCallMutation = useEndCall();

  // Capture initial balance the moment the call is joined
  useEffect(() => {
    if (myProfile?.coinBalance != null) {
      setLatestBalance(myProfile.coinBalance);
    }
  }, [myProfile?.coinBalance]);

  useEffect(() => {
    if (hasJoined && callStartBalance === null && latestBalance !== null) {
      setCallStartBalance(latestBalance);
    }
  }, [hasJoined, latestBalance, callStartBalance]);

  // ── Derived balance metrics (only for paid, non-random calls) ───────────
  const trackBalance = !isRandom && callRate > 0 && callStartBalance !== null && latestBalance !== null;
  // Server hasn't deducted yet (deducts on end). Simulate local spend.
  const simulatedCoins = trackBalance
    ? Math.max(0, latestBalance - (duration / 60) * callRate)
    : null;
  const timeRemainingSeconds = simulatedCoins !== null
    ? Math.floor((simulatedCoins / callRate) * 60)
    : null;
  const timeRemainingMins = timeRemainingSeconds !== null
    ? Math.floor(timeRemainingSeconds / 60)
    : null;

  const showLowBanner =
    trackBalance &&
    hasJoined &&
    !ranOutOfCoins &&
    timeRemainingSeconds !== null &&
    timeRemainingSeconds <= 180 &&   // ≤ 3 min
    timeRemainingSeconds > 0 &&
    countdown === null;

  // ── Countdown + auto-disconnect when balance hits 0 ─────────────────────
  useEffect(() => {
    if (
      !trackBalance ||
      !hasJoined ||
      timeRemainingSeconds === null ||
      timeRemainingSeconds > 0 ||
      countdown !== null ||
      endingRef.current ||
      ranOutOfCoins
    ) return;

    // Start 10-second countdown
    setCountdown(10);
    countdownRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(countdownRef.current!);
          return null;
        }
        return prev - 1;
      });
    }, 1_000);
  }, [timeRemainingSeconds, trackBalance, hasJoined, countdown, ranOutOfCoins]);

  // When countdown finishes → end the call
  useEffect(() => {
    if (countdown === null && timeRemainingSeconds === 0 && hasJoined && !endingRef.current && !ranOutOfCoins) {
      // countdown just completed (timer cleared itself → null)
      handleEndCall(false, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  // If balance is topped up during countdown → cancel it
  useEffect(() => {
    if (timeRemainingSeconds !== null && timeRemainingSeconds > 0 && countdown !== null) {
      clearInterval(countdownRef.current!);
      setCountdown(null);
    }
  }, [timeRemainingSeconds, countdown]);

  // ── Server-driven disconnect (billing ticker signals via Firestore) ─────────
  // The billing ticker on the server sets status = 'ended_insufficient_balance'
  // when the caller runs out of coins. We watch the call session doc in real
  // time and disconnect immediately when that happens, without trusting any
  // client-side timer for the authoritative disconnect decision.
  useEffect(() => {
    if (!callId || isRandom) return;
    const callDocRef = doc(firestoreDb, "calls", callId);
    const unsub = onSnapshot(callDocRef, (snap) => {
      if (!snap.exists()) return;
      const status = snap.data()?.status as string | undefined;
      if (status === "ended_insufficient_balance" && !endingRef.current) {
        handleEndCall(true, true); // skipReport=true (server already billed), ranOut=true
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, isRandom]);

  // ── Peer declined listener ────────────────────────────────────────────────
  useEffect(() => {
    const off = onCallDeclined((p) => {
      if (p.callId !== callId) return;
      toast({
        title: "Call declined",
        description: `${peerName || "User"} declined the call.`,
        variant: "destructive",
      });
      handleEndCall(true);
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, peerName]);

  // ── Auto-end after max duration (random calls) ───────────────────────────
  useEffect(() => {
    if (!maxSeconds || !hasJoined) return;
    if (duration >= maxSeconds) {
      handleEndCall();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration, maxSeconds, hasJoined]);

  // ── Agora init ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!channelName || !token || !user || !agoraUid) return;

    const initAgora = async () => {
      const agoraClient = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
      setClient(agoraClient);

      agoraClient.on("user-joined", () => setHasRemoteJoined(true));

      agoraClient.on("user-published", async (remoteUser, mediaType) => {
        await agoraClient.subscribe(remoteUser, mediaType);
        if (mediaType === "video") {
          setHasRemoteVideo(true);
          if (remoteVideoRef.current && remoteUser.videoTrack) {
            remoteUser.videoTrack.play(remoteVideoRef.current);
          }
        }
        if (mediaType === "audio") remoteUser.audioTrack?.play();
      });

      agoraClient.on("user-unpublished", (_u, mediaType) => {
        if (mediaType === "video") setHasRemoteVideo(false);
      });

      agoraClient.on("user-left", () => {
        setHasRemoteJoined(false);
        setHasRemoteVideo(false);
        if (hasJoined && !endingRef.current) handleEndCall();
      });

      try {
        await agoraClient.join(ENV.AGORA_APP_ID || "", channelName, token, agoraUid);
        setHasJoined(true);

        const audioTrack = await AgoraRTC.createMicrophoneAudioTrack();
        const videoTrack = await AgoraRTC.createCameraVideoTrack();
        setLocalAudioTrack(audioTrack);
        setLocalVideoTrack(videoTrack);
        await agoraClient.publish([audioTrack, videoTrack]);

        if (localVideoRef.current) videoTrack.play(localVideoRef.current);

        timerRef.current = setInterval(() => setDuration((d) => d + 1), 1_000);
      } catch (error) {
        toast({
          title: "Could not connect call",
          description: String((error as Error)?.message || error),
          variant: "destructive",
        });
        setLocation("/discover");
      }
    };

    initAgora();
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, token, user, agoraUid]);

  // ── Helpers ───────────────────────────────────────────────────────────────
  const cleanup = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
    localAudioTrack?.close();
    localVideoTrack?.close();
    if (client && hasJoined) {
      try { await client.unpublish(); await client.leave(); } catch {}
    }
  };

  const handleEndCall = async (skipReport = false, ranOut = false) => {
    if (endingRef.current) return;
    endingRef.current = true;
    await cleanup();
    if (callId && !skipReport) {
      try {
        await endCallMutation.mutateAsync({ data: { callId, durationSeconds: duration } });
      } catch {}
    }
    if (ranOut) {
      setRanOutOfCoins(true);
    } else if (!skipReport && callId && peerUid && hasJoined && duration >= 10) {
      // Navigate to post-call rating screen
      const rp = new URLSearchParams({ callId, peerUid, peerName, peerGender });
      if (peerPhoto) rp.set("peerPhoto", peerPhoto);
      setLocation(`/rate-call?${rp.toString()}`);
    } else {
      setLocation("/discover");
    }
  };

  const toggleMic = () => {
    if (localAudioTrack) { localAudioTrack.setMuted(!isMuted); setIsMuted(!isMuted); }
  };
  const toggleVideo = () => {
    if (localVideoTrack) { localVideoTrack.setMuted(!isVideoOff); setIsVideoOff(!isVideoOff); }
  };
  const formatDuration = (s: number) =>
    `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;

  const remainingSeconds = maxSeconds > 0 ? Math.max(0, maxSeconds - duration) : null;
  const resolvedPeerPhoto = peerPhoto ? resolvePhotoUrl(peerPhoto) : undefined;

  // ── Ran-out screen ────────────────────────────────────────────────────────
  if (ranOutOfCoins) {
    return (
      <>
        <div className="fixed inset-0 bg-black z-50 flex flex-col items-center justify-center p-8 gap-6 text-white">
          <div className="text-center">
            <div className="w-20 h-20 rounded-full bg-orange-500/20 flex items-center justify-center mx-auto mb-5">
              <Coins className="w-10 h-10 text-orange-400" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Your coins ran out</h2>
            <p className="text-white/60 text-sm">Top up to call {peerName || "again"}.</p>
          </div>

          <Button
            className="bg-orange-500 hover:bg-orange-600 text-white rounded-full px-8 h-12 text-base font-semibold gap-2 shadow-lg"
            onClick={() => setShowTopUpSheet(true)}
          >
            <Zap className="w-4 h-4" />
            Top Up
          </Button>

          <Button
            variant="ghost"
            className="text-white/50 hover:text-white/80"
            onClick={() => setLocation("/discover")}
          >
            Back to Discover
          </Button>
        </div>

        {/* TODO: Razorpay in-call top-up (see Prompt 2) */}
      </>
    );
  }

  // ── Active call screen ────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* ── Low balance banner ── */}
      {showLowBanner && (
        <div className="absolute top-0 left-0 right-0 z-20 bg-orange-500/95 backdrop-blur-sm px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg">
          <p className="text-white text-sm font-medium flex items-center gap-2 min-w-0 truncate">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {timeRemainingMins === 0
              ? "Less than 1 minute left — top up now!"
              : `Only ${timeRemainingMins} min left — top up to keep talking.`}
          </p>
          <Button
            size="sm"
            className="shrink-0 bg-white text-orange-600 hover:bg-orange-50 rounded-full text-xs font-bold px-3 h-8 border-0"
            onClick={() => setShowTopUpSheet(true)}
          >
            Top Up
          </Button>
        </div>
      )}

      {/* ── Remote Video (full screen) ── */}
      <div className="flex-1 relative">
        <div
          ref={remoteVideoRef}
          className="absolute inset-0 bg-zinc-900 flex items-center justify-center"
        >
          {!hasRemoteVideo && (
            <div className="text-white/80 flex flex-col items-center gap-4 px-6 text-center">
              <div className="relative">
                {!hasRemoteJoined && (
                  <div className="absolute inset-0 rounded-full bg-primary/40 animate-ping" />
                )}
                <Avatar className="w-28 h-28 border-4 border-white/20 relative">
                  <AvatarImage src={resolvedPeerPhoto} />
                  <AvatarFallback className="bg-primary/20 text-3xl text-white">
                    {peerName?.[0]?.toUpperCase() ?? "?"}
                  </AvatarFallback>
                </Avatar>
              </div>
              <div>
                <p className="text-2xl font-serif font-bold" data-testid="text-peer-name">
                  {peerName || "Connecting…"}
                </p>
                <p className="text-sm text-white/60 flex items-center gap-2 justify-center mt-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {hasRemoteJoined ? "Connecting video…" : isRandom ? "Ringing…" : "Calling…"}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Local video (floating) */}
        <div
          ref={localVideoRef}
          className="absolute top-6 right-6 w-24 h-36 md:w-32 md:h-48 bg-zinc-800 rounded-xl overflow-hidden border-2 border-white/20 shadow-2xl z-10"
          style={{ top: showLowBanner ? "56px" : "24px" }}
        />

        {/* Top bar info */}
        <div
          className="absolute left-6 z-10 bg-black/40 backdrop-blur-md rounded-full px-4 py-2 border border-white/10 flex items-center gap-3"
          style={{ top: showLowBanner ? "64px" : "24px" }}
        >
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-white font-mono">{formatDuration(duration)}</span>
          {remainingSeconds !== null && (
            <span className="text-white/70 text-xs">· {remainingSeconds}s left</span>
          )}
          {timeRemainingSeconds !== null && !isRandom && (
            <span className="text-white/70 text-xs">
              · {timeRemainingMins}:{String(timeRemainingSeconds % 60).padStart(2, "0")} left
            </span>
          )}
        </div>

        {/* ── 10-second countdown overlay ── */}
        {countdown !== null && (
          <div className="absolute inset-0 z-30 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-6 px-8 text-center">
            <div className="space-y-1">
              <p className="text-white/80 text-lg font-medium">Call ending in</p>
              <p className="text-white text-7xl font-bold tabular-nums leading-none">{countdown}</p>
              <p className="text-white/60 text-sm">seconds</p>
            </div>
            <Button
              className="bg-orange-500 hover:bg-orange-600 text-white rounded-full px-8 h-12 text-base font-semibold gap-2 shadow-lg"
              onClick={() => { setShowTopUpSheet(true); }}
            >
              <Zap className="w-4 h-4" />
              Quick Top Up to Continue
            </Button>
          </div>
        )}
      </div>

      {/* ── Controls bar ── */}
      <div className="h-24 bg-gradient-to-t from-black to-transparent flex items-center justify-center gap-6 pb-6 px-6">
        <Button
          variant="outline"
          size="icon"
          className={`w-14 h-14 rounded-full border-white/20 bg-white/10 hover:bg-white/20 text-white ${isMuted ? "bg-red-500/20 text-red-500 border-red-500/50" : ""}`}
          onClick={toggleMic}
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </Button>

        <Button
          variant="destructive"
          size="icon"
          className="w-16 h-16 rounded-full shadow-[0_0_20px_rgba(239,68,68,0.5)] hover:bg-red-600 transition-transform hover:scale-105"
          onClick={() => handleEndCall()}
          data-testid="button-end-call"
        >
          <PhoneOff className="w-7 h-7" />
        </Button>

        <Button
          variant="outline"
          size="icon"
          className={`w-14 h-14 rounded-full border-white/20 bg-white/10 hover:bg-white/20 text-white ${isVideoOff ? "bg-red-500/20 text-red-500 border-red-500/50" : ""}`}
          onClick={toggleVideo}
        >
          {isVideoOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
        </Button>
      </div>

      {/* ── In-call Razorpay top-up bottom sheet ── */}
      {showTopUpSheet && (
        <div className="absolute inset-0 z-40 flex items-end">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => !purchasingId && setShowTopUpSheet(false)}
          />
          {/* Sheet */}
          <div className="relative w-full bg-zinc-900 border-t border-white/10 rounded-t-3xl p-6 space-y-4 z-50 animate-in slide-in-from-bottom duration-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-white font-serif text-lg font-semibold">Quick Top Up</p>
                <p className="text-white/60 text-xs mt-0.5">Keep the call going — pick a coin pack</p>
              </div>
              <button
                onClick={() => !purchasingId && setShowTopUpSheet(false)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {topUpPackages.map((pkg) => {
                const totalCoins = Math.floor(pkg.coins * (1 + pkg.bonusPct / 100));
                const isPurchasing = purchasingId === pkg.id;
                return (
                  <button
                    key={pkg.id}
                    disabled={!!purchasingId}
                    onClick={async () => {
                      if (!user?.uid || purchasingId) return;
                      setPurchasingId(pkg.id);
                      try {
                        const result = await purchaseCoins(pkg.id, user.uid);
                        setShowTopUpSheet(false);
                        await refetchProfile();
                        // Reset countdown since user topped up
                        setCountdown(null);
                        if (countdownRef.current) {
                          clearInterval(countdownRef.current);
                          countdownRef.current = null;
                        }
                        toast({
                          title: `+${result.coinsAdded} coins added!`,
                          description: "Enjoy the rest of your call.",
                        });
                      } catch (err: any) {
                        const msg = err?.message ?? "Payment failed";
                        if (!msg.includes("cancelled")) {
                          toast({ title: "Payment issue", description: msg, variant: "destructive" });
                        }
                      } finally {
                        setPurchasingId(null);
                      }
                    }}
                    className={`relative flex flex-col items-center justify-center gap-1.5 rounded-2xl p-4 border transition-all
                      ${pkg.badge
                        ? "bg-primary/20 border-primary/50 text-white"
                        : "bg-white/5 border-white/10 text-white hover:bg-white/10"}
                      ${purchasingId && !isPurchasing ? "opacity-40 cursor-not-allowed" : ""}
                    `}
                  >
                    {pkg.badge && (
                      <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-[8px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap uppercase">
                        {pkg.badge}
                      </span>
                    )}
                    {isPurchasing ? (
                      <Loader2 className="w-5 h-5 animate-spin text-white/80" />
                    ) : (
                      <>
                        <Coins className="w-5 h-5 text-yellow-400" />
                        <span className="text-base font-bold">{totalCoins}</span>
                        <span className="text-[10px] text-white/60">coins</span>
                        <span className="text-xs font-semibold text-white/80">${pkg.usd.toFixed(2)}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <p className="text-center text-[10px] text-white/30">
              Secure payments via Razorpay · Coins added instantly
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
