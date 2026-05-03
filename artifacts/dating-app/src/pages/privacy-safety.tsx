import { useState, useEffect, type ElementType } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { useGetMyProfile } from "@workspace/api-client-react";
import {
  ChevronLeft, ChevronRight, Shield, Eye, EyeOff, Lock, Ban,
  AlertTriangle, Trash2, ExternalLink, Info, Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";

const PRIVACY_KEY = "flink_privacy_prefs";

interface PrivacyPrefs {
  showOnDiscover: boolean;
  showLastSeen: boolean;
  showLocation: boolean;
  onlyVerifiedCanCall: boolean;
}

const DEFAULT_PREFS: PrivacyPrefs = {
  showOnDiscover: true,
  showLastSeen: true,
  showLocation: true,
  onlyVerifiedCanCall: false,
};

function loadPrefs(): PrivacyPrefs {
  try {
    const raw = localStorage.getItem(PRIVACY_KEY);
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_PREFS;
}

function savePrefs(prefs: PrivacyPrefs) {
  localStorage.setItem(PRIVACY_KEY, JSON.stringify(prefs));
}

export default function PrivacySafety() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const [prefs, setPrefs] = useState<PrivacyPrefs>(loadPrefs);
  const [requestingSend, setRequestingSend] = useState(false);
  const [togglingGuest, setTogglingGuest] = useState(false);

  const { data: profile, refetch: refetchProfile } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const isFemale = profile?.gender === "female";
  const acceptGuestCalls = profile?.acceptGuestCalls ?? true;

  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  const toggle = (key: keyof PrivacyPrefs) => {
    setPrefs((p) => ({ ...p, [key]: !p[key] }));
  };

  const toggleGuestCalls = async () => {
    if (!user?.uid || togglingGuest) return;
    setTogglingGuest(true);
    try {
      const res = await fetch(`/api/users/${user.uid}/guest-call-preference`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptGuestCalls: !acceptGuestCalls }),
      });
      if (!res.ok) throw new Error("Failed to update");
      await refetchProfile();
      toast({
        title: !acceptGuestCalls ? "Guest calls enabled" : "Guest calls disabled",
        description: !acceptGuestCalls
          ? "Non-registered visitors can now try a free call with you."
          : "Only registered users can now call you.",
      });
    } catch {
      toast({ title: "Failed to update setting", variant: "destructive" });
    } finally {
      setTogglingGuest(false);
    }
  };

  const handleDataRequest = async () => {
    setRequestingSend(true);
    try {
      const email = "support@flinkaroha.com";
      const subject = encodeURIComponent("Account Data Deletion Request");
      const body = encodeURIComponent(
        `Hi Flink Aroha Support,\n\nI would like to request deletion of my account and associated data.\n\nUID: ${user?.uid ?? "unknown"}\nEmail: ${user?.email ?? "unknown"}\n\nPlease confirm once processed.\n\nThank you.`
      );
      window.open(`mailto:${email}?subject=${subject}&body=${body}`, "_blank");
    } finally {
      setRequestingSend(false);
    }
    toast({ title: "Email draft opened", description: "Send the email to request your data deletion." });
  };

  const VISIBILITY_ITEMS: { key: keyof PrivacyPrefs; label: string; description: string; icon: ElementType }[] = [
    { key: "showOnDiscover",     label: "Appear in Discover",     description: "Let others find your profile",              icon: Eye },
    { key: "showLastSeen",       label: "Show Last Seen",          description: "Display when you were last active",         icon: Eye },
    { key: "showLocation",       label: "Show Location",           description: "Show your city on your profile",            icon: Eye },
    { key: "onlyVerifiedCanCall",label: "Verified callers only",   description: "Only email-verified users can call you",    icon: Lock },
  ];

  return (
    <div className="pb-24">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-5 pb-4 border-b border-border/50">
        <button onClick={() => setLocation("/profile/me")} className="p-2 rounded-full hover:bg-muted transition-colors">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold">Privacy & Safety</h1>
      </div>

      <div className="px-4 sm:px-6 pt-6 space-y-6">

        {/* Banner */}
        <Card className="border-none bg-violet-500/10 shadow-sm">
          <CardContent className="p-5 flex items-start gap-3">
            <Shield className="w-5 h-5 text-violet-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-sm">Your safety matters</p>
              <p className="text-xs text-muted-foreground mt-1 leading-snug">
                Control who sees you and who can reach you. These settings apply immediately on this device and are synced when you're online.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Visibility */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1">Visibility</h2>
          <Card className="border-none shadow-sm">
            <CardContent className="p-0 divide-y divide-border/50">
              {VISIBILITY_ITEMS.map(({ key, label, description, icon: Icon }) => (
                <div key={key} className="flex items-center justify-between px-5 py-4 gap-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="p-1.5 rounded-lg bg-muted shrink-0">
                      {prefs[key] ? (
                        <Icon className="w-4 h-4 text-foreground" />
                      ) : (
                        <EyeOff className="w-4 h-4 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-sm">{label}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{description}</p>
                    </div>
                  </div>
                  <Switch
                    checked={prefs[key]}
                    onCheckedChange={() => toggle(key)}
                    aria-label={label}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground px-1 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            Some settings may take a few minutes to reflect across the app.
          </p>
        </div>

        {/* Guest calls — female hosts only */}
        {isFemale && (
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1">Incoming Calls</h2>
            <Card className="border-none shadow-sm">
              <CardContent className="p-0">
                <div className="flex items-center justify-between px-5 py-4 gap-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="p-1.5 rounded-lg bg-muted shrink-0">
                      <Users className="w-4 h-4 text-foreground" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-sm">Accept calls from guests</p>
                      <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                        Guests can try a free 30-second call with you. You can turn this off anytime.
                      </p>
                    </div>
                  </div>
                  <Switch
                    checked={acceptGuestCalls}
                    onCheckedChange={toggleGuestCalls}
                    disabled={togglingGuest}
                    aria-label="Accept calls from guests"
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Safety actions */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1">Safety</h2>
          <Card className="border-none shadow-sm">
            <CardContent className="p-0 divide-y divide-border/50">
              <button
                onClick={() => setLocation("/blocked-users")}
                className="w-full flex items-center gap-4 px-5 py-4 hover:bg-muted/50 transition-colors text-left"
              >
                <div className="p-1.5 rounded-lg bg-muted shrink-0">
                  <Ban className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">Blocked Users</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Manage users you've blocked</p>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
              </button>

              <a
                href="mailto:support@flinkaroha.com?subject=Safety%20Report"
                className="w-full flex items-center gap-4 px-5 py-4 hover:bg-muted/50 transition-colors text-left"
              >
                <div className="p-1.5 rounded-lg bg-muted shrink-0">
                  <AlertTriangle className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">Report an Issue</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Contact our safety team directly</p>
                </div>
                <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
              </a>
            </CardContent>
          </Card>
        </div>

        {/* Legal */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1">Legal</h2>
          <Card className="border-none shadow-sm">
            <CardContent className="p-0 divide-y divide-border/50">
              {[
                { label: "Privacy Policy",    href: "mailto:support@flinkaroha.com?subject=Privacy%20Policy" },
                { label: "Terms of Service",  href: "mailto:support@flinkaroha.com?subject=Terms%20of%20Service" },
              ].map(({ label, href }) => (
                <a
                  key={label}
                  href={href}
                  className="w-full flex items-center gap-4 px-5 py-4 hover:bg-muted/50 transition-colors"
                >
                  <div className="flex-1">
                    <p className="font-medium text-sm">{label}</p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
                </a>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Data deletion */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1">Your Data</h2>
          <Card className="border-none shadow-sm border border-destructive/20">
            <CardContent className="p-5 space-y-3">
              <div className="flex items-start gap-3">
                <Trash2 className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-sm">Request Account Deletion</p>
                  <p className="text-xs text-muted-foreground mt-1 leading-snug">
                    Permanently delete your account, profile, call history, and coin balance. This action cannot be undone.
                  </p>
                </div>
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full rounded-xl border-destructive/40 text-destructive hover:bg-destructive/5"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Request Deletion
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will open your email app to send a deletion request to our team. We'll process it within 7 business days and email you a confirmation.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleDataRequest}
                      disabled={requestingSend}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      Open Email
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
