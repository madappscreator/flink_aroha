import { useAuth } from "@/lib/auth-context";
import {
  useDiscoverUsers,
  useGetMyProfile,
  useGetDailyRewardStatus,
  useClaimDailyReward,
  useFindRandomCallMatch,
} from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MapPin, Video, Gift, Sparkles, Shuffle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resolvePhotoUrl } from "@/lib/photo-url";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { getBlockedUserIds } from "@/lib/firestore";

export default function Discover() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [blockedIds, setBlockedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;
    getBlockedUserIds(user.uid).then((ids) => setBlockedIds(new Set(ids)));
  }, [user]);

  const { data: profile, isLoading: profileLoading, refetch: refetchProfile } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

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
  const findMatch = useFindRandomCallMatch();

  const handleClaim = async () => {
    if (!user) return;
    try {
      const res = await claimReward.mutateAsync({ data: { firebaseUid: user.uid } });
      const cardsMsg = res.videoCardsAwarded > 0 ? ` + ${res.videoCardsAwarded} video cards` : "";
      toast({ title: `+${res.coinsAwarded} coins${cardsMsg}!`, description: `Day ${res.newStreakDay} streak.` });
      refetchReward();
      refetchProfile();
    } catch {
      toast({ title: "Could not claim today's reward", variant: "destructive" });
    }
  };

  const handleRandomCall = async () => {
    if (!user) return;
    try {
      const match = await findMatch.mutateAsync({ data: { firebaseUid: user.uid } });
      const params = new URLSearchParams({
        token: match.token,
        callId: match.callId,
        agoraUid: String(match.agoraUid),
        peerName: match.peerName,
        peerUid: match.peerUid,
        random: "1",
        maxSeconds: String(match.durationSeconds),
      });
      if (match.peerPhoto) params.set("peerPhoto", match.peerPhoto);
      setLocation(`/call/${match.channelName}?${params.toString()}`);
    } catch (err: unknown) {
      const e = err as { response?: { status?: number } };
      if (e.response?.status === 404) {
        toast({ title: "Nobody available right now", description: "Try again in a moment.", variant: "destructive" });
      } else if (e.response?.status === 402) {
        toast({ title: "No calling cards left today", variant: "destructive" });
      } else {
        toast({ title: "Could not find a match", variant: "destructive" });
      }
    }
  };

  if (profileLoading || isLoading) {
    return (
      <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1,2,3,4,5,6].map(i => (
          <Skeleton key={i} className="aspect-[3/4] w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  const isFemale = profile?.gender === "female";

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
                  Claim {rewardStatus.nextRewardCoins} coins
                  {rewardStatus.nextRewardVideoCards > 0 ? ` + ${rewardStatus.nextRewardVideoCards} video cards` : ""}
                  {rewardStatus.nextStreakDay === 7 ? " — Big bonus today!" : ""}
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
        <Card className="border-none shadow-md bg-card/60 overflow-hidden">
          <CardContent className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full bg-violet-500/15 flex items-center justify-center shrink-0">
                <Shuffle className="w-5 h-5 text-violet-500" />
              </div>
              <div>
                <p className="font-bold">Try a Random Call</p>
                <p className="text-sm text-muted-foreground">Free 30s call with a random online woman. Uses 1 card.</p>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={handleRandomCall}
              disabled={findMatch.isPending}
              className="rounded-full"
              data-testid="button-random-call"
            >
              {findMatch.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Shuffle className="w-4 h-4 mr-2" />}
              Find Match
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
                  </div>
                  
                  {u.gender === 'female' && (
                    <div className="bg-black/50 backdrop-blur-sm rounded-full px-3 py-1.5 border border-white/10 flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5 text-primary" />
                      <span className="text-white font-medium text-sm">{u.effectiveCallRate ?? 45}</span>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
