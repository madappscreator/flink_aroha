import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { useGetMyProfile, useGetReferralInfo } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import {
  MapPin, Edit2, LogOut, Video, Star, Users,
  ChevronRight, Shield, Bell, HelpCircle, Copy, Share2, Gift, Ban, ScrollText, FileText, Lock,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { resolvePhotoUrl } from "@/lib/photo-url";

export default function MyProfile() {
  const { user, signOut } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const { data: profile, isLoading } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const { data: referral } = useGetReferralInfo(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const handleCopyCode = () => {
    if (!referral?.referralCode) return;
    navigator.clipboard.writeText(referral.referralCode);
    toast({ title: "Code copied!" });
  };

  const handleShare = async () => {
    if (!referral?.referralCode) return;
    const appUrl = `${window.location.origin}/landing`;
    const text = `Join me on Flink Aroha! Use my code ${referral.referralCode} and get 20 bonus coins on your first purchase.\n\n👉 ${appUrl}`;
    if (navigator.share) {
      try { await navigator.share({ title: "Flink Aroha", text, url: appUrl }); } catch {}
    } else {
      navigator.clipboard.writeText(text);
      toast({ title: "Invite copied!" });
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setLocation("/auth/login");
    toast({ title: "Signed out successfully" });
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex flex-col items-center gap-4">
          <Skeleton className="w-28 h-28 rounded-full" />
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-5 w-28" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="p-6 flex flex-col items-center justify-center h-[60vh] text-center">
        <p className="text-muted-foreground">Profile not found. Please complete onboarding.</p>
        <Button className="mt-4" onClick={() => setLocation("/onboarding")}>Complete Profile</Button>
      </div>
    );
  }

  const isFemale = profile.gender === "female";

  const menuItems = [
    {
      icon: Edit2,
      label: "Edit Profile",
      description: "Update your info & photos",
      action: () => setLocation("/profile/edit"),
      highlight: true,
    },
    {
      icon: Ban,
      label: "Blocked Users",
      description: "Manage who you've blocked",
      action: () => setLocation("/blocked-users"),
      highlight: false,
    },
    {
      icon: Bell,
      label: "Notifications",
      description: "Manage alerts",
      action: () => setLocation("/notifications"),
    },
    {
      icon: Shield,
      label: "Privacy & Safety",
      description: "Control your visibility",
      action: () => setLocation("/privacy-safety"),
    },
    {
      icon: ScrollText,
      label: "What's New",
      description: "Version history & changelog",
      action: () => setLocation("/changelog"),
    },
    {
      icon: HelpCircle,
      label: "Help & Support",
      description: "FAQ & contact us",
      action: () => setLocation("/help-support"),
    },
    {
      icon: Lock,
      label: "Privacy Policy",
      description: "How we use your data",
      action: () => setLocation("/privacy-policy"),
    },
    {
      icon: FileText,
      label: "Terms of Use",
      description: "Rules & host earnings terms",
      action: () => setLocation("/terms"),
    },
  ];

  return (
    <div className="pb-24">
      {/* Profile Hero */}
      <div className="relative">
        {/* Background */}
        <div className="h-48 bg-gradient-to-br from-orange-400/30 via-violet-500/20 to-background relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-background" />
        </div>

        {/* Avatar */}
        <div className="absolute top-24 left-1/2 -translate-x-1/2">
          <div className="w-24 h-24 rounded-full ring-4 ring-background shadow-2xl overflow-hidden">
            {profile.photoUrl ? (
              <img src={resolvePhotoUrl(profile.photoUrl)} alt={profile.displayName} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center">
                <span className="text-4xl font-bold text-white">{profile.displayName?.charAt(0)}</span>
              </div>
            )}
          </div>
          <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-green-500 ring-2 ring-background" />
        </div>
      </div>

      <div className="pt-16 px-4 sm:px-6 space-y-6">
        {/* Name & Info */}
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">
            {profile.displayName}
            {profile.age ? `, ${profile.age}` : ""}
          </h1>
          {profile.location && (
            <p className="text-muted-foreground flex items-center justify-center gap-1 text-sm">
              <MapPin className="w-3.5 h-3.5" />
              {profile.location}
            </p>
          )}
          <div className="flex items-center justify-center gap-2">
            <Badge variant="secondary" className="capitalize rounded-full px-3">
              {profile.gender}
            </Badge>
            {isFemale && (
              <Badge className="rounded-full px-3 bg-primary/10 text-primary border-primary/20">
                <Video className="w-3 h-3 mr-1" />
                {profile.effectiveCallRate ?? 45} coins/min · Lvl {profile.level ?? 1}
              </Badge>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Calls", value: profile.totalCalls ?? 0, icon: Video },
            { label: "Coins", value: profile.coinBalance ?? 0, icon: Star },
            { label: "Status", value: profile.isOnline ? "Online" : "Offline", icon: Users },
          ].map(({ label, value, icon: Icon }) => (
            <Card key={label} className="border-none bg-muted/30">
              <CardContent className="p-4 flex flex-col items-center gap-1">
                <Icon className="w-4 h-4 text-muted-foreground mb-1" />
                <span className="font-bold text-lg">{value}</span>
                <span className="text-xs text-muted-foreground">{label}</span>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Bio */}
        {profile.bio && (
          <Card className="border-none bg-muted/30">
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground leading-relaxed">{profile.bio}</p>
            </CardContent>
          </Card>
        )}

        {/* Referral */}
        {referral && (
          <Card className="border-none bg-gradient-to-br from-orange-400/10 to-violet-600/10">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-primary" />
                <h3 className="font-bold">Invite friends, earn coins</h3>
              </div>
              <p className="text-xs text-muted-foreground">
                Share your code. They get 20 bonus coins on their first purchase. You get 50 once they do.
              </p>
              <div className="flex items-center gap-2 bg-background/80 rounded-xl p-3">
                <span className="font-mono font-bold text-lg tracking-widest flex-1" data-testid="text-referral-code">
                  {referral.referralCode}
                </span>
                <Button size="icon" variant="ghost" onClick={handleCopyCode} data-testid="button-copy-code">
                  <Copy className="w-4 h-4" />
                </Button>
                <Button size="icon" variant="ghost" onClick={handleShare} data-testid="button-share-code">
                  <Share2 className="w-4 h-4" />
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="font-bold">{referral.totalReferred}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Invited</p>
                </div>
                <div>
                  <p className="font-bold">{referral.activeReferred}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Active</p>
                </div>
                <div>
                  <p className="font-bold text-primary">{referral.coinsEarned}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Coins Earned</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Interests */}
        {profile.interests && (profile.interests as string[]).length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Interests</h3>
            <div className="flex flex-wrap gap-2">
              {(profile.interests as string[]).map((interest, i) => (
                <Badge key={i} variant="secondary" className="rounded-full px-3 py-1 text-sm">
                  {interest}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Menu */}
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Settings</h3>
          {menuItems.map(({ icon: Icon, label, description, action, highlight }) => (
            <button
              key={label}
              onClick={action}
              className={`w-full flex items-center gap-4 p-4 rounded-xl transition-all hover:bg-muted/50 text-left ${
                highlight ? "bg-primary/5 border border-primary/10" : ""
              }`}
            >
              <div className={`p-2 rounded-xl ${highlight ? "bg-primary/10" : "bg-muted"}`}>
                <Icon className={`w-4 h-4 ${highlight ? "text-primary" : "text-muted-foreground"}`} />
              </div>
              <div className="flex-1">
                <p className={`font-medium text-sm ${highlight ? "text-primary" : ""}`}>{label}</p>
                <p className="text-xs text-muted-foreground">{description}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </button>
          ))}
        </div>

        {/* Sign Out */}
        <Button
          variant="outline"
          className="w-full h-12 rounded-xl text-destructive border-destructive/30 hover:bg-destructive/5 gap-2"
          onClick={handleSignOut}
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </Button>

        <p className="text-center text-xs text-muted-foreground pb-4">
          Flink Aroha v1.0 · Made with ❤️
        </p>
      </div>
    </div>
  );
}
