import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Bell, BellOff, ChevronLeft, CheckCircle2, XCircle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

const PREFS_KEY = "flink_notif_prefs";

interface NotifPrefs {
  incomingCalls: boolean;
  dailyRewards: boolean;
  messages: boolean;
  promotions: boolean;
}

const DEFAULT_PREFS: NotifPrefs = {
  incomingCalls: true,
  dailyRewards: true,
  messages: true,
  promotions: false,
};

function loadPrefs(): NotifPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_PREFS;
}

function savePrefs(prefs: NotifPrefs) {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

type PermissionState = "granted" | "denied" | "default" | "unsupported";

export default function Notifications() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [permission, setPermission] = useState<PermissionState>("default");
  const [requesting, setRequesting] = useState(false);
  const [prefs, setPrefs] = useState<NotifPrefs>(loadPrefs);

  useEffect(() => {
    if (!("Notification" in window)) {
      setPermission("unsupported");
    } else {
      setPermission(Notification.permission as PermissionState);
    }
  }, []);

  const requestPermission = async () => {
    if (!("Notification" in window)) return;
    setRequesting(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result as PermissionState);
      if (result === "granted") {
        toast({ title: "Notifications enabled!", description: "You'll be notified of calls and updates." });
      } else if (result === "denied") {
        toast({
          title: "Permission denied",
          description: "Enable notifications in your browser settings to receive alerts.",
          variant: "destructive",
        });
      }
    } finally {
      setRequesting(false);
    }
  };

  const toggle = (key: keyof NotifPrefs) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    savePrefs(next);
  };

  const ITEMS: { key: keyof NotifPrefs; label: string; description: string }[] = [
    { key: "incomingCalls",  label: "Incoming Calls",   description: "Alert when someone calls you" },
    { key: "dailyRewards",   label: "Daily Rewards",    description: "Reminder to claim your streak reward" },
    { key: "messages",       label: "New Messages",     description: "Alert when you receive a message" },
    { key: "promotions",     label: "Promotions",       description: "Coin deals, bonus offers & app updates" },
  ];

  const permissionBlocked = permission === "denied";
  const prefsDisabled = permission !== "granted";

  return (
    <div className="pb-24">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-5 pb-4 border-b border-border/50">
        <button onClick={() => setLocation("/profile/me")} className="p-2 rounded-full hover:bg-muted transition-colors">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-bold">Notifications</h1>
      </div>

      <div className="px-4 sm:px-6 pt-6 space-y-6">

        {/* Permission status card */}
        <Card className={`border-none shadow-sm ${
          permission === "granted"
            ? "bg-green-500/10"
            : permission === "denied"
            ? "bg-destructive/10"
            : "bg-orange-400/10"
        }`}>
          <CardContent className="p-5 flex items-start gap-4">
            {permission === "granted" ? (
              <CheckCircle2 className="w-6 h-6 text-green-500 shrink-0 mt-0.5" />
            ) : permission === "denied" ? (
              <XCircle className="w-6 h-6 text-destructive shrink-0 mt-0.5" />
            ) : permission === "unsupported" ? (
              <Info className="w-6 h-6 text-muted-foreground shrink-0 mt-0.5" />
            ) : (
              <Bell className="w-6 h-6 text-orange-400 shrink-0 mt-0.5" />
            )}

            <div className="flex-1 space-y-2">
              {permission === "granted" && (
                <>
                  <p className="font-semibold text-green-600 dark:text-green-400">Notifications are on</p>
                  <p className="text-sm text-muted-foreground">You'll receive alerts for the categories you enable below.</p>
                </>
              )}
              {permission === "denied" && (
                <>
                  <p className="font-semibold text-destructive">Notifications are blocked</p>
                  <p className="text-sm text-muted-foreground">
                    Your browser has blocked notifications. To fix this, open your browser settings, find this site under Notifications, and set it to Allow.
                  </p>
                </>
              )}
              {permission === "default" && (
                <>
                  <p className="font-semibold">Allow notifications</p>
                  <p className="text-sm text-muted-foreground">
                    Stay updated on incoming calls, daily rewards, and messages. Tap below to grant permission.
                  </p>
                  <Button
                    onClick={requestPermission}
                    disabled={requesting}
                    className="mt-1 rounded-full bg-gradient-to-r from-orange-400 to-violet-600 text-white border-0"
                    size="sm"
                  >
                    <Bell className="w-4 h-4 mr-2" />
                    {requesting ? "Requesting…" : "Allow Notifications"}
                  </Button>
                </>
              )}
              {permission === "unsupported" && (
                <>
                  <p className="font-semibold">Not supported</p>
                  <p className="text-sm text-muted-foreground">Your browser doesn't support push notifications.</p>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Notification preferences */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider px-1">Preferences</h2>

          {permissionBlocked && !["unsupported"].includes(permission) && (
            <p className="text-xs text-muted-foreground px-1 pb-1 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0" />
              Enable browser permission above to use these toggles.
            </p>
          )}

          <Card className="border-none shadow-sm">
            <CardContent className="p-0 divide-y divide-border/50">
              {ITEMS.map(({ key, label, description }) => (
                <div key={key} className="flex items-center justify-between px-5 py-4 gap-4">
                  <div className="flex-1 min-w-0">
                    <p className={`font-medium text-sm ${prefsDisabled ? "text-muted-foreground" : ""}`}>{label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{description}</p>
                  </div>
                  <Switch
                    checked={prefs[key]}
                    onCheckedChange={() => toggle(key)}
                    disabled={prefsDisabled}
                    aria-label={label}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Info note */}
        <p className="text-xs text-muted-foreground text-center px-4">
          Notification preferences are saved on this device. Incoming call alerts require the app to be open or running in the background.
        </p>
      </div>
    </div>
  );
}
