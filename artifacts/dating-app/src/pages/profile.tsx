import { useParams, useLocation } from "wouter";
import { useGetUserById, useGetCallToken, useGetMyProfile } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, MapPin, Video, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";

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

  const { data: profile, isLoading } = useGetUserById(
    userId || "",
    { query: { enabled: !!userId } }
  );

  const getCallToken = useGetCallToken();

  const handleCall = async () => {
    if (!user || !profile) return;
    if (myProfile?.coinBalance !== undefined && myProfile.coinBalance < profile.callRatePerMinute) {
      toast({ title: "Insufficient Coins", description: `You need at least ${profile.callRatePerMinute} coins to start the call.`, variant: "destructive" });
      setLocation("/wallet");
      return;
    }

    setIsCalling(true);
    try {
      const res = await getCallToken.mutateAsync({
        data: {
          callerFirebaseUid: user.uid,
          calleeFirebaseUid: profile.firebaseUid,
          channelName: `call_${user.uid}_${profile.firebaseUid}_${Date.now()}`
        }
      });
      setLocation(`/call/${res.channelName}?token=${res.token}&callId=${res.callId}`);
    } catch (error) {
      toast({ title: "Call failed", description: "Could not initiate call", variant: "destructive" });
      setIsCalling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-6">
        <Skeleton className="w-10 h-10 rounded-full mb-6" />
        <Skeleton className="w-full aspect-square md:aspect-video rounded-3xl mb-6 max-h-[500px]" />
        <Skeleton className="w-2/3 h-8 mb-4" />
        <Skeleton className="w-full h-24 mb-4" />
      </div>
    );
  }

  if (!profile) {
    return <div className="p-6 text-center">Profile not found</div>;
  }

  const showCallButton = myProfile?.gender !== "female" && profile.gender === "female";

  return (
    <div className="pb-24">
      <div className="relative">
        <Button 
          variant="ghost" 
          size="icon" 
          className="absolute top-4 left-4 z-10 bg-black/20 hover:bg-black/40 text-white rounded-full"
          onClick={() => setLocation("/discover")}
        >
          <ArrowLeft className="w-5 h-5" />
        </Button>

        {profile.photoUrl ? (
          <div className="w-full h-[50vh] md:h-[60vh] overflow-hidden">
            <img 
              src={profile.photoUrl} 
              alt={profile.displayName} 
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="w-full h-[50vh] md:h-[60vh] bg-gradient-to-br from-primary/20 to-accent/20 flex items-center justify-center">
            <span className="text-8xl font-serif opacity-30">{profile.displayName.charAt(0)}</span>
          </div>
        )}

        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-background via-background/80 to-transparent pt-24 pb-6 px-6">
          <div className="flex justify-between items-end">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <h1 className="text-4xl font-serif font-bold text-foreground">
                  {profile.displayName}, {profile.age}
                </h1>
                {profile.isOnline && (
                  <span className="w-3 h-3 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]" />
                )}
              </div>
              {profile.location && (
                <p className="text-muted-foreground flex items-center gap-1.5 text-lg">
                  <MapPin className="w-4 h-4" />
                  {profile.location}
                </p>
              )}
            </div>
            
            {profile.gender === "female" && (
              <div className="flex flex-col items-end">
                <span className="text-xs text-muted-foreground mb-1 uppercase tracking-wider">Rate</span>
                <div className="bg-primary/10 text-primary border border-primary/20 rounded-full px-4 py-2 flex items-center gap-2 font-medium">
                  <Video className="w-4 h-4" />
                  {profile.callRatePerMinute} coins/min
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="p-6 space-y-8">
        {profile.bio && (
          <section>
            <h2 className="text-xl font-serif font-semibold mb-3">About Me</h2>
            <p className="text-muted-foreground leading-relaxed text-lg">{profile.bio}</p>
          </section>
        )}

        {profile.interests && profile.interests.length > 0 && (
          <section>
            <h2 className="text-xl font-serif font-semibold mb-3">Interests</h2>
            <div className="flex flex-wrap gap-2">
              {profile.interests.map((interest, i) => (
                <Badge key={i} variant="secondary" className="px-4 py-1.5 text-sm rounded-full bg-secondary/50">
                  {interest}
                </Badge>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Floating Action Button for calling */}
      {showCallButton && (
        <div className="fixed bottom-20 md:bottom-6 left-0 right-0 px-6 flex justify-center z-40 pointer-events-none">
          <div className="w-full max-w-md pointer-events-auto">
            <Button 
              className="w-full h-14 rounded-full text-lg shadow-xl hover:shadow-2xl transition-all"
              onClick={handleCall}
              disabled={isCalling}
            >
              {isCalling ? (
                <Loader2 className="w-6 h-6 animate-spin mr-2" />
              ) : (
                <Video className="w-6 h-6 mr-2" />
              )}
              Start Video Call
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
