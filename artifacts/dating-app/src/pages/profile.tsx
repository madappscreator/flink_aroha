import { useParams, useLocation } from "wouter";
import { formatLastSeen } from "@/lib/utils";
import { useGetUserById, useGetCallToken, useGetMyProfile } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import {
  ArrowLeft, MapPin, Video, Loader2, MessageSquare,
  Phone, Star, Heart, Share2, Coins
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import { resolvePhotoUrl } from "@/lib/photo-url";
import BlockReportMenu from "@/components/block-report-menu";

export default function Profile() {
  const { userId } = useParams<{ userId: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [isCalling, setIsCalling] = useState(false);

  const { data: myProfile } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  // userId from URL is now firebaseUid (fixed from discover page)
  const { data: profile, isLoading, error } = useGetUserById(
    userId || "",
    { query: { enabled: !!userId } }
  );

  const getCallToken = useGetCallToken();

  const handleCall = async () => {
    if (!user || !profile) return;
    const rate = profile.effectiveCallRate ?? 45;
    if (myProfile?.coinBalance !== undefined && myProfile.coinBalance < rate) {
      toast({
        title: "Insufficient Coins",
        description: `You need at least ${rate} coins to start this call. Redirecting to wallet...`,
        variant: "destructive",
      });
      setTimeout(() => setLocation("/wallet"), 1500);
      return;
    }

    setIsCalling(true);
    try {
      const res = await getCallToken.mutateAsync({
        data: {
          callerFirebaseUid: user.uid,
          calleeFirebaseUid: profile.firebaseUid,
          // Agora channel name must be ≤64 bytes — shorten UIDs to 10 chars + base36 timestamp
          channelName: `${user.uid.slice(0, 10)}_${profile.firebaseUid.slice(0, 10)}_${Date.now().toString(36)}`,
        },
      });
      const params = new URLSearchParams({
        token: res.token,
        callId: res.callId,
        agoraUid: String(res.agoraUid),
        peerName: res.peerName,
        peerUid: profile.firebaseUid,
        peerGender: profile.gender,
        callRate: String(profile.effectiveCallRate ?? 45),
      });
      if (res.peerPhoto) params.set("peerPhoto", res.peerPhoto);
      setLocation(`/call/${res.channelName}?${params.toString()}`);
    } catch (error) {
      toast({ title: "Call failed", description: "Could not initiate call. Please try again.", variant: "destructive" });
      setIsCalling(false);
    }
  };

  const handleMessage = () => {
    if (!profile) return;
    setLocation(`/messages?to=${profile.firebaseUid}&name=${encodeURIComponent(profile.displayName)}&photo=${encodeURIComponent(profile.photoUrl || "")}`);
  };

  if (isLoading) {
    return (
      <div className="pb-24">
        <div className="relative">
          <Skeleton className="w-full h-[55vh]" />
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-4 left-4 z-10 bg-black/30 text-white rounded-full"
            onClick={() => setLocation("/discover")}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </div>
        <div className="p-6 space-y-4">
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <div className="flex gap-3">
            <Skeleton className="h-12 flex-1 rounded-full" />
            <Skeleton className="h-12 flex-1 rounded-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] p-6 text-center">
        <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-4">
          <Heart className="w-8 h-8 text-muted-foreground" />
        </div>
        <h2 className="text-xl font-bold mb-2">Profile not found</h2>
        <p className="text-muted-foreground text-sm mb-6">This person may have removed their profile.</p>
        <Button variant="outline" className="rounded-full" onClick={() => setLocation("/discover")}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Discover
        </Button>
      </div>
    );
  }

  const isMyProfile = user?.uid === profile.firebaseUid;
  const isMaleViewingFemale = myProfile?.gender === "male" && profile.gender === "female";
  const canCall = !isMyProfile && isMaleViewingFemale;
  const canMessage = !isMyProfile;

  return (
    <div className="pb-36 md:pb-24">
      {/* Hero Photo */}
      <div className="relative">
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-4 left-4 z-20 bg-black/30 hover:bg-black/50 text-white rounded-full backdrop-blur-sm"
          onClick={() => setLocation("/discover")}
        >
          <ArrowLeft className="w-5 h-5" />
        </Button>
        {!isMyProfile && (
          <BlockReportMenu
            targetUid={profile.firebaseUid}
            targetName={profile.displayName}
            targetPhoto={profile.photoUrl ?? undefined}
            variant="profile"
            onBlock={() => setLocation("/discover")}
          />
        )}

        {profile.photoUrl ? (
          <div className="w-full h-[55vh] md:h-[65vh] overflow-hidden">
            <img
              src={resolvePhotoUrl(profile.photoUrl)}
              alt={profile.displayName}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="w-full h-[55vh] md:h-[65vh] bg-gradient-to-br from-orange-400/20 to-violet-600/20 flex items-center justify-center">
            <span className="text-9xl font-bold opacity-20" style={{ fontFamily: "'Playfair Display', serif" }}>
              {profile.displayName.charAt(0)}
            </span>
          </div>
        )}

        {/* Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/30 to-transparent" />

        {/* Name Info Overlay */}
        <div className="absolute bottom-0 left-0 right-0 px-5 pb-6">
          <div className="flex items-end justify-between">
            <div>
              <div className="flex items-center gap-2.5 mb-1.5">
                <h1
                  className="text-4xl font-bold text-foreground drop-shadow-lg"
                  style={{ fontFamily: "'Playfair Display', serif" }}
                >
                  {profile.displayName}
                  {profile.age ? `, ${profile.age}` : ""}
                </h1>
                {profile.isOnline && (
                  <span className="w-3 h-3 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.7)] flex-shrink-0" />
                )}
              </div>
              {profile.location && (
                <p className="text-muted-foreground flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />
                  {profile.location}
                </p>
              )}
            </div>

            {profile.gender === "female" && (
              <div className="bg-background/80 backdrop-blur-md border border-border rounded-2xl px-4 py-2.5 text-center shadow-lg">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-0.5">Rate · Lvl {profile.level ?? 1}</p>
                <div className="flex items-center gap-1.5 text-primary font-bold">
                  <Video className="w-3.5 h-3.5" />
                  <span>{profile.effectiveCallRate ?? 45}</span>
                  <span className="text-xs font-normal text-muted-foreground">/min</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="px-5 pt-5 space-y-6">
        {/* Status badges */}
        <div className="flex flex-wrap items-center gap-2">
          {profile.isOnline ? (
            <Badge className="bg-green-500/10 text-green-500 border-green-500/20 rounded-full px-3">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 mr-1.5" />
              Online Now
            </Badge>
          ) : (
            <Badge variant="secondary" className="rounded-full px-3">
              {formatLastSeen(false, profile.lastSeen)}
            </Badge>
          )}
          <Badge variant="secondary" className="capitalize rounded-full px-3">{profile.gender}</Badge>
          {profile.totalCalls > 0 && (
            <Badge variant="secondary" className="rounded-full px-3">
              <Phone className="w-3 h-3 mr-1" />
              {profile.totalCalls} calls
            </Badge>
          )}
        </div>

        {/* About */}
        {profile.bio && (
          <Card className="border-none bg-muted/30 rounded-2xl">
            <CardContent className="p-4">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-2">About</h2>
              <p className="text-foreground leading-relaxed">{profile.bio}</p>
            </CardContent>
          </Card>
        )}

        {/* Interests */}
        {profile.interests && (profile.interests as string[]).length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Interests</h2>
            <div className="flex flex-wrap gap-2">
              {(profile.interests as string[]).map((interest, i) => (
                <Badge
                  key={i}
                  variant="secondary"
                  className="px-3 py-1.5 text-sm rounded-full bg-primary/5 text-primary border-primary/10"
                >
                  {interest}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Wallet info for male users */}
        {canCall && myProfile && (
          <Card className="border-none bg-muted/30 rounded-2xl">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Your balance</p>
                <p className="font-bold text-lg">{myProfile.coinBalance ?? 0} coins</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-muted-foreground">Rate</p>
                <p className="font-bold text-lg text-primary">{profile.effectiveCallRate ?? 45} coins/min</p>
              </div>
              {(myProfile.coinBalance ?? 0) < (profile.effectiveCallRate ?? 45) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full text-xs"
                  onClick={() => setLocation("/wallet")}
                >
                  Top up
                </Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Action Buttons — Fixed at bottom */}
      {!isMyProfile && (
        <div className="fixed bottom-20 md:bottom-6 left-0 right-0 px-5 z-40">
          <div className="max-w-lg mx-auto flex gap-3">
            {canMessage && (
              <Button
                variant="outline"
                className="flex-1 h-13 rounded-full text-base font-semibold gap-2 border-border bg-background/90 backdrop-blur-md hover:bg-muted/50 h-13 py-3"
                onClick={handleMessage}
              >
                <MessageSquare className="w-5 h-5" />
                Message
              </Button>
            )}
            {canCall && (
              <Button
                className="flex-1 h-13 rounded-full text-base font-semibold gap-2 bg-gradient-to-r from-orange-400 to-violet-600 border-0 shadow-lg shadow-orange-500/25 hover:opacity-90 py-3"
                onClick={handleCall}
                disabled={isCalling}
              >
                {isCalling ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Video className="w-5 h-5" />
                )}
                {isCalling ? "Connecting..." : "Video Call"}
              </Button>
            )}
            {isMyProfile && (
              <Button
                className="flex-1 h-13 rounded-full text-base font-semibold gap-2 py-3"
                onClick={() => setLocation("/profile/edit")}
              >
                Edit Profile
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
