import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { getBlockedUsers, unblockUser, type BlockedUserEntry } from "@/lib/firestore";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Ban, UserCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { resolvePhotoUrl } from "@/lib/photo-url";

export default function BlockedUsers() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [blocked, setBlocked] = useState<BlockedUserEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [unblocking, setUnblocking] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    getBlockedUsers(user.uid)
      .then(setBlocked)
      .finally(() => setLoading(false));
  }, [user]);

  const handleUnblock = async (entry: BlockedUserEntry) => {
    if (!user) return;
    setUnblocking(entry.uid);
    try {
      await unblockUser(user.uid, entry.uid);
      setBlocked((prev) => prev.filter((u) => u.uid !== entry.uid));
      toast({ title: `${entry.displayName} unblocked` });
    } catch {
      toast({ title: "Could not unblock. Please try again.", variant: "destructive" });
    } finally {
      setUnblocking(null);
    }
  };

  return (
    <div className="pb-24">
      {/* Header */}
      <div className="h-14 flex items-center gap-3 px-4 border-b border-border bg-card/90 backdrop-blur-sm sticky top-0 z-10">
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          onClick={() => setLocation("/profile/me")}
        >
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="font-semibold text-base">Blocked Users</h1>
      </div>

      <div className="p-4 sm:p-6">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4 p-3">
                <Skeleton className="w-12 h-12 rounded-full flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-1/4" />
                </div>
                <Skeleton className="h-9 w-20 rounded-full" />
              </div>
            ))}
          </div>
        ) : blocked.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-5">
              <Ban className="w-9 h-9 text-muted-foreground" />
            </div>
            <h2 className="text-xl font-bold mb-2">No blocked users</h2>
            <p className="text-muted-foreground text-sm max-w-xs">
              Users you block will appear here. You can unblock them at any time.
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {blocked.map((entry) => (
              <div
                key={entry.uid}
                className="flex items-center gap-4 p-3 rounded-2xl hover:bg-muted/30 transition-colors"
              >
                {entry.photoUrl ? (
                  <img
                    src={resolvePhotoUrl(entry.photoUrl)}
                    alt={entry.displayName}
                    className="w-12 h-12 rounded-full object-cover flex-shrink-0 grayscale"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center flex-shrink-0 text-muted-foreground font-bold text-lg">
                    {entry.displayName.charAt(0)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{entry.displayName}</p>
                  <p className="text-xs text-muted-foreground">Blocked</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full flex-shrink-0 gap-1.5"
                  disabled={unblocking === entry.uid}
                  onClick={() => handleUnblock(entry)}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {unblocking === entry.uid ? "…" : "Unblock"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
