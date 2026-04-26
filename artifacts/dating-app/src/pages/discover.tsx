import { useAuth } from "@/lib/auth-context";
import { useDiscoverUsers, useGetMyProfile } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MapPin, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resolvePhotoUrl } from "@/lib/photo-url";

export default function Discover() {
  const { user } = useAuth();
  
  const { data: profile, isLoading: profileLoading } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const { data: users, isLoading } = useDiscoverUsers(
    { firebaseUid: user?.uid || "", page: 1, limit: 20 },
    { query: { enabled: !!user?.uid } }
  );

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
    <div className="p-4 sm:p-6 pb-24">
      <div className="mb-8">
        <h1 className="text-3xl font-serif text-foreground mb-2">
          {isFemale ? "Online Now" : "Discover"}
        </h1>
        <p className="text-muted-foreground">
          {isFemale ? "Users looking to connect." : "Find someone worth your time."}
        </p>
      </div>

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
                  
                  {u.gender === 'female' && u.callRatePerMinute && (
                    <div className="bg-black/50 backdrop-blur-sm rounded-full px-3 py-1.5 border border-white/10 flex items-center gap-1.5">
                      <Video className="w-3.5 h-3.5 text-primary" />
                      <span className="text-white font-medium text-sm">{u.callRatePerMinute}</span>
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
