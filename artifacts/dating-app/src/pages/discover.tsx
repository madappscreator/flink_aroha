import { useAuth } from "@/lib/auth-context";
import { formatLastSeen } from "@/lib/utils";
import {
  useDiscoverUsers,
  useGetMyProfile,
  useGetDailyRewardStatus,
  useClaimDailyReward,
  useFindRandomCallMatch,
  useGetKycStatus,
} from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MapPin, Video, Gift, Sparkles, Shuffle, Loader2, Clock, Star, ShieldAlert, ShieldQuestion, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resolvePhotoUrl } from "@/lib/photo-url";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect, useRef } from "react";
import { getBlockedUserIds } from "@/lib/firestore";

interface CooldownStatus {
  onCooldown: boolean;
  cooldownUntil?: string;
  remainingSeconds?: number;
  reason?: "post_call" | "declined_streak";
}

function formatCooldown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function Discover() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());

  // ── Cooldown state ──────────────────────────────────────────────────────
  const [cooldown, setCooldown] = useState<CooldownStatus>({ onCooldown: false });
  const [localSecondsLeft, setLocalSecondsLeft] = useState(0);
  const cooldownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!user) return;
    getBlockedUserIds(user.uid).then((ids) => setBlockedIds(new Set(ids)));
  }, [user]);

  const { data: profile, isLoading: profileLoading, refetch: refetchProfile } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );
  const isFemale = profile?.gender === "female";

  // KYC status — only fetched for female hosts
  const { data: kycData } = useGetKycStatus(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid && isFemale } }
  );
  const kycStatus    = (kycData as { status?: string | null } | undefined)?.status ?? null;
  const kycSubmitted = (kycData as { submitted?: boolean } | undefined)?.submitted ?? false;

  // ── Fetch cooldown status from server ────────────────────────────────────
  useEffect(() => {
    if (!user?.uid || isFemale) return;

    const fetchCooldown = async () => {
      try {
        const res = await fetch(`/api/random-call/cooldown?firebaseUid=${user.uid}`);
        if (!res.ok) return;
        const data: CooldownStatus = await res.json();
        setCooldown(data);
        if (data.onCooldown && data.remainingSeconds !== undefined) {
          setLocalSecondsLeft(data.remainingSeconds);
        }
      } catch {
        // silently ignore fetch errors
      }
    };

    fetchCooldown();
    // Poll every 15 s — fine-grained countdown runs locally below
    const poll = setInterval(fetchCooldown, 15_000);
    return () => clearInterval(poll);
  }, [user?.uid, isFemale]);

  // ── Local countdown tick ─────────────────────────────────────────────────
  useEffect(() => {
    if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current);

    if (!cooldown.onCooldown || localSecondsLeft <= 0) return;

    cooldownTimerRef.current = setInterval(() => {
      setLocalSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(cooldownTimerRef.current!);
          setCooldown({ onCooldown: false });
          return 0;
        }
        return prev - 1;
      });
    }, 1_000);

    return () => {
      if (cooldownTimerRef.current) clearInterval(cooldownTimerRef.current);
    };
  }, [cooldown.onCooldown, cooldown.cooldownUntil]);

  const { data: rawUsers, isLoading } = useDiscoverUsers(
    { firebaseUid: user?.uid || "", page: 1, limit: 20 },
    { query: { enabled: !!user?.uid } }
  );
  const users = rawUsers?.filter((u) => !blockedIds.has(u.firebaseUid));

  const { data: rewardStatus, refetch: refetchReward } = useGetDailyRewardStatus(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const claimReward = useClaimDailyReward();
  const findMatch   = useFindRandomCallMatch();

  const handleClaim = async () => {
    if (!user) return;
    try {
      const res = await claimReward.mutateAsync({ data: { firebaseUid: user.uid } });
      if (res.discountGranted) {
        const cardsMsg = res.videoCardsAwarded > 0 ? ` + ${res.videoCardsAwarded} video cards` : "";
        toast({
          title: `${res.discountPct}% discount unlocked!${cardsMsg}`,
          description: `Day ${res.newStreakDay} streak — use it on your next coin purchase.`,
        });
      } else {
        const cardsMsg = res.videoCardsAwarded > 0 ? ` + ${res.videoCardsAwarded} video cards` : "";
        toast({ title: `+${res.coinsAwarded} coins${cardsMsg}!`, description: `Day ${res.newStreakDay} streak.` });
      }
      refetchReward();
      refetchProfile();
    } catch {
      toast({ title: "Could not claim today's reward", variant: "destructive" });
    }
  };

  const handleRandomCall = async () => {
    if (!user) return;

    // Client-side early check to avoid the spinner if we know we're on cooldown.
    // The server enforces this authoritatively regardless.
    if (cooldown.onCooldown && localSecondsLeft > 0) {
      const msg = cooldown.reason === "declined_streak"
        ? "Please try again later"
        : `Wait ${formatCooldown(localSecondsLeft)} before your next random call`;
      toast({ title: msg, variant: "destructive" });
      return;
    }

    try {
      const match = await findMatch.mutateAsync({ data: { firebaseUid: user.uid } });
      // Start local 5-min cooldown immediately after a successful match
      setCooldown({ onCooldown: true, reason: "post_call", remainingSeconds: 300 });
      setLocalSecondsLeft(300);

      const params = new URLSearchParams({
        token:      match.token,
        callId:     match.callId,
        agoraUid:   String(match.agoraUid),
        peerName:   match.peerName,
        peerUid:    match.peerUid,
        peerGender: "female",
        random:     "1",
        maxSeconds: String(match.durationSeconds),
      });
      if (match.peerPhoto) params.set("peerPhoto", match.peerPhoto);
      setLocation(`/call/${match.channelName}?${params.toString()}`);
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: CooldownStatus & { error?: string } } };
      const status = e.response?.status;
      const data   = e.response?.data;

      if (status === 429 && data?.onCooldown) {
        // Server-authoritative cooldown response
        setCooldown(data as CooldownStatus);
        setLocalSecondsLeft(data.remainingSeconds ?? 0);
        const msg = data.reason === "declined_streak"
          ? "Please try again later"
          : `Wait ${formatCooldown(data.remainingSeconds ?? 0)} before your next random call`;
        toast({ title: msg, variant: "destructive" });
      } else if (status === 404) {
        toast({ title: "Nobody available right now", description: "Try again in a moment.", variant: "destructive" });
      } else if (status === 402) {
        toast({ title: "No calling cards left today", variant: "destructive" });
      } else {
        toast({ title: "Could not find a match", variant: "destructive" });
      }
    }
  };

  if (profileLoading || isLoading) {
    return (
      <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Skeleton key={i} className="aspect-[3/4] w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (users?.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center p-6">
        <div className="w-24 h-24 rounded-full bg-muted flex items-center justify-center mb-6">
          <MapPin className="w-10 h-10 text-muted-foreground" />
        </div>
        <h2 className="text-2xl font-serif mb-2">No profiles found</h2>
        <p className="text-muted-foreground max-w-md">Check back later or adjust your location settings.</p>
      </div>
    );
  }

  const isStreakPenalty = cooldown.onCooldown && cooldown.reason === "declined_streak";

  return (
    <div className="p-4 sm:p-6 pb-24 space-y-6">
      <div>
        <h1 className="text-3xl font-serif text-foreground mb-2">
          {isFemale ? "Online Now" : "Discover"}
        </h1>
        <p className="text-muted-foreground">
          {isFemale ? "Users looking to connect." : "Find someone worth your time."}
        </p>
      </div>

      {/* ── KYC gate banner for female hosts ─────────────────────────── */}
      {isFemale && (() => {
        if (kycStatus === "verified") return null;
        if (kycStatus === "pending") {
          return (
            <Card className="border-yellow-500/30 bg-yellow-500/5">
              <CardContent className="p-4 flex items-center gap-3">
                <ShieldQuestion className="w-5 h-5 text-yellow-500 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">KYC Under Review</p>
                  <p className="text-xs text-muted-foreground">
                    Our team is reviewing your details. You'll be able to receive calls once approved.
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        }
        if (kycStatus === "rejected") {
          return (
            <Card className="border-destructive/40 bg-destructive/5">
              <CardContent className="p-4 flex items-center gap-3">
                <ShieldAlert className="w-5 h-5 text-destructive shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">KYC Rejected</p>
                  <p className="text-xs text-muted-foreground mb-2">
                    Your KYC was rejected. Please resubmit with correct details to start receiving calls.
                  </p>
                  <Button size="sm" variant="destructive" className="rounded-full" onClick={() => setLocation("/earnings")}>
                    Resubmit KYC
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        }
        // Not submitted yet — show full gate prompt
        return (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="font-bold">Verify your identity to earn</p>
                  <p className="text-sm text-muted-foreground">
                    Complete KYC to start receiving calls and get paid for your time.
                  </p>
                </div>
              </div>
              <Button
                className="rounded-full shrink-0"
                style={{ background: "linear-gradient(90deg,#FF8A00,#FF3D6D)" }}
                onClick={() => setLocation("/earnings")}
              >
                Submit KYC
              </Button>
            </CardContent>
          </Card>
        );
      })()}

      {/* Daily reward banner */}
      {rewardStatus?.canClaim && (
        <Card className="border-none shadow-md bg-gradient-to-br from-orange-400/15 to-violet-600/15 overflow-hidden">
          <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="font-bold">Daily Reward · Day {rewardStatus.nextStreakDay}</p>
                <p className="text-sm text-muted-foreground">
                  {rewardStatus.isDiscountReward ? (
                    <>
                      {rewardStatus.nextDiscountPct}% off your next coin purchase
                      {rewardStatus.nextRewardVideoCards > 0 ? ` + ${rewardStatus.nextRewardVideoCards} video cards` : ""}
                      {rewardStatus.nextStreakDay === 7 ? " — Big streak bonus!" : ""}
                    </>
                  ) : (
                    <>
                      Claim {rewardStatus.nextRewardCoins} coins
                      {rewardStatus.nextRewardVideoCards > 0 ? ` + ${rewardStatus.nextRewardVideoCards} video cards` : ""}
                      {rewardStatus.nextStreakDay === 7 ? " — Big bonus today!" : ""}
                    </>
                  )}
                </p>
              </div>
            </div>
            <Button
              onClick={handleClaim}
              disabled={claimReward.isPending}
              className="rounded-full bg-gradient-to-r from-orange-400 to-violet-600 border-0 text-white"
              data-testid="button-claim-reward"
            >
              {claimReward.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Sparkles className="w-4 h-4 mr-2" />}
              Claim
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Random call CTA */}
      {!isFemale && (
        <Card className={`border-none shadow-md overflow-hidden ${isStreakPenalty ? "bg-red-500/10 border border-red-500/20" : "bg-card/60"}`}>
          <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${isStreakPenalty ? "bg-red-500/15" : "bg-violet-500/15"}`}>
                {cooldown.onCooldown
                  ? <Clock className={`w-5 h-5 ${isStreakPenalty ? "text-red-500" : "text-violet-500"}`} />
                  : <Shuffle className="w-5 h-5 text-violet-500" />
                }
              </div>
              <div>
                <p className="font-bold">
                  {isStreakPenalty ? "Please try again later" : "Try a Random Call"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {cooldown.onCooldown && localSecondsLeft > 0
                    ? isStreakPenalty
                      ? `Too many declined calls — available in ${formatCooldown(localSecondsLeft)}`
                      : `Next random call available in ${formatCooldown(localSecondsLeft)}`
                    : "Free 30s call with a random online woman. Uses 1 card."}
                </p>
              </div>
            </div>
            <Button
              variant={isStreakPenalty ? "destructive" : "outline"}
              onClick={handleRandomCall}
              disabled={findMatch.isPending || (cooldown.onCooldown && localSecondsLeft > 0)}
              className="rounded-full"
              data-testid="button-random-call"
            >
              {findMatch.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
              ) : cooldown.onCooldown && localSecondsLeft > 0 ? (
                <Clock className="w-4 h-4 mr-2" />
              ) : (
                <Shuffle className="w-4 h-4 mr-2" />
              )}
              {cooldown.onCooldown && localSecondsLeft > 0
                ? formatCooldown(localSecondsLeft)
                : "Find Match"}
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {users?.map((u) => (
          <Link key={u.id} href={`/profile/${u.firebaseUid}`}>
            <Card className="group overflow-hidden rounded-3xl border-none shadow-sm hover:shadow-xl transition-all cursor-pointer relative aspect-[3/4] bg-muted block">
              {u.photoUrl ? (
                <img
                  src={resolvePhotoUrl(u.photoUrl)}
                  alt={u.displayName}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center">
                  <span className="text-4xl font-serif opacity-30">{u.displayName.charAt(0)}</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-end p-6">
                <div className="flex justify-between items-end">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h2 className="text-white text-2xl font-serif font-bold drop-shadow-md">
                        {u.displayName}, {u.age}
                      </h2>
                      {u.isOnline && (
                        <span className="w-2.5 h-2.5 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.8)]" />
                      )}
                    </div>
                    {u.location && (
                      <p className="text-white/80 text-sm flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {u.location}
                      </p>
                    )}
                    {!u.isOnline && u.lastSeen && (
                      <p className="text-white/50 text-xs mt-0.5">
                        {formatLastSeen(false, u.lastSeen)}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    {u.gender === "female" && (
                      <div className="bg-black/50 backdrop-blur-sm rounded-full px-3 py-1.5 border border-white/10 flex items-center gap-1.5">
                        <Video className="w-3.5 h-3.5 text-primary" />
                        <span className="text-white font-medium text-sm">{u.effectiveCallRate ?? 45}</span>
                      </div>
                    )}
                    {u.gender === "female" && u.ratingCount > 0 && (
                      <div className="bg-black/50 backdrop-blur-sm rounded-full px-3 py-1 border border-white/10 flex items-center gap-1">
                        <Star className="w-3 h-3 text-amber-400" fill="#fbbf24" />
                        <span className="text-white text-xs font-medium">
                          {u.avgRating.toFixed(1)}
                        </span>
                        <span className="text-white/50 text-xs">({u.ratingCount})</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
