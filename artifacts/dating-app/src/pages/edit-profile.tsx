import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { useGetMyProfile, useUpsertProfile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ArrowLeft, Save, Camera } from "lucide-react";

const INTEREST_OPTIONS = [
  "Music", "Travel", "Fitness", "Art", "Photography",
  "Cooking", "Reading", "Movies", "Gaming", "Dance",
  "Tech", "Fashion", "Nature", "Yoga", "Sports",
];

export default function EditProfile() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const upsertProfile = useUpsertProfile();

  const { data: profile, isLoading } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const [form, setForm] = useState({
    displayName: "",
    bio: "",
    photoUrl: "",
    location: "",
    callRatePerMinute: "",
    interests: [] as string[],
  });

  useEffect(() => {
    if (profile) {
      setForm({
        displayName: profile.displayName || "",
        bio: profile.bio || "",
        photoUrl: profile.photoUrl || "",
        location: profile.location || "",
        callRatePerMinute: String(profile.callRatePerMinute || "50"),
        interests: (profile.interests as string[]) || [],
      });
    }
  }, [profile]);

  const toggleInterest = (interest: string) => {
    setForm((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((i) => i !== interest)
        : [...prev.interests, interest],
    }));
  };

  const handleSave = async () => {
    if (!user || !profile) return;
    if (!form.displayName.trim()) {
      toast({ title: "Display name is required", variant: "destructive" });
      return;
    }

    try {
      await upsertProfile.mutateAsync({
        data: {
          firebaseUid: user.uid,
          email: user.email || "",
          displayName: form.displayName,
          gender: profile.gender as "male" | "female",
          age: profile.age,
          bio: form.bio,
          photoUrl: form.photoUrl,
          location: form.location,
          callRatePerMinute: profile.gender === "female" ? parseInt(form.callRatePerMinute) || 50 : null,
          interests: form.interests,
        },
      });
      toast({ title: "Profile updated!", description: "Your changes have been saved." });
      setLocation("/profile/me");
    } catch (error) {
      toast({ title: "Failed to update profile", variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-24 w-24 rounded-full mx-auto" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="pb-24">
      {/* Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-4 bg-background/90 backdrop-blur-md border-b border-border">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setLocation("/profile/me")}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <h1 className="text-xl font-bold">Edit Profile</h1>
        <Button
          size="sm"
          className="rounded-full bg-gradient-to-r from-orange-400 to-violet-600 border-0 gap-2 px-5"
          onClick={handleSave}
          disabled={upsertProfile.isPending}
        >
          {upsertProfile.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save
        </Button>
      </div>

      <div className="max-w-lg mx-auto p-4 sm:p-6 space-y-6">
        {/* Photo */}
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="w-28 h-28 rounded-full overflow-hidden bg-muted ring-4 ring-background shadow-xl">
              {form.photoUrl ? (
                <img src={form.photoUrl} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-orange-400/20 to-violet-600/20 flex items-center justify-center">
                  <Camera className="w-10 h-10 text-muted-foreground" />
                </div>
              )}
            </div>
          </div>
          <div className="w-full space-y-1.5">
            <Label className="text-sm">Profile Photo URL</Label>
            <Input
              value={form.photoUrl}
              onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
              placeholder="https://..."
              className="h-11 rounded-xl bg-muted/40"
            />
          </div>
        </div>

        {/* Name */}
        <div className="space-y-1.5">
          <Label>Display Name *</Label>
          <Input
            value={form.displayName}
            onChange={(e) => setForm({ ...form, displayName: e.target.value })}
            placeholder="Your name"
            className="h-11 rounded-xl bg-muted/40"
          />
        </div>

        {/* Location */}
        <div className="space-y-1.5">
          <Label>Location</Label>
          <Input
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            placeholder="Mumbai, India"
            className="h-11 rounded-xl bg-muted/40"
          />
        </div>

        {/* Bio */}
        <div className="space-y-1.5">
          <Label>About You</Label>
          <Textarea
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            placeholder="Share your vibe with others..."
            className="resize-none h-28 rounded-xl bg-muted/40"
            maxLength={300}
          />
          <p className="text-xs text-muted-foreground text-right">{form.bio.length}/300</p>
        </div>

        {/* Call Rate (female only) */}
        {profile?.gender === "female" && (
          <div className="p-4 bg-primary/5 rounded-xl border border-primary/20 space-y-2">
            <Label className="text-primary font-semibold">Video Call Rate (Coins/min)</Label>
            <Input
              type="number"
              value={form.callRatePerMinute}
              onChange={(e) => setForm({ ...form, callRatePerMinute: e.target.value })}
              className="h-11 rounded-xl bg-background"
              min="1"
            />
            <p className="text-xs text-muted-foreground">You keep 80% of all coins earned per minute.</p>
          </div>
        )}

        {/* Interests */}
        <div className="space-y-3">
          <Label>Interests <span className="text-muted-foreground text-xs">({form.interests.length}/8)</span></Label>
          <div className="flex flex-wrap gap-2">
            {INTEREST_OPTIONS.map((interest) => {
              const selected = form.interests.includes(interest);
              return (
                <button
                  key={interest}
                  type="button"
                  onClick={() => toggleInterest(interest)}
                  disabled={!selected && form.interests.length >= 8}
                  className={`px-4 py-2 rounded-full text-sm font-medium border-2 transition-all ${
                    selected
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border hover:border-primary/50 text-muted-foreground disabled:opacity-40"
                  }`}
                >
                  {interest}
                </button>
              );
            })}
          </div>
        </div>

        {/* Non-editable info */}
        <div className="rounded-xl bg-muted/30 p-4 space-y-2 text-sm">
          <p className="text-muted-foreground font-medium uppercase text-xs tracking-wider mb-3">Account Info</p>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Gender</span>
            <span className="font-medium capitalize">{profile?.gender}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Age</span>
            <span className="font-medium">{profile?.age} years</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Email</span>
            <span className="font-medium truncate ml-4">{user?.email}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
