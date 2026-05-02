import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { useGetMyProfile, useUpsertProfile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ArrowLeft, Save, Camera, Upload } from "lucide-react";
import { useUpload } from "@workspace/object-storage-web";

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

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading, progress } = useUpload({
    onSuccess: (response) => {
      setForm((prev) => ({ ...prev, photoUrl: response.objectPath }));
      toast({ title: "Photo uploaded!" });
    },
    onError: (err) => {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    },
  });

  const handleFilePick = () => fileInputRef.current?.click();
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: "Please select an image file", variant: "destructive" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "Image must be smaller than 10MB", variant: "destructive" });
      return;
    }
    await uploadFile(file);
    e.target.value = "";
  };

  const photoSrc = form.photoUrl?.startsWith("/objects/")
    ? `/api/storage${form.photoUrl}`
    : form.photoUrl;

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
      // emailVerified is read by the server from the raw body to sync referral bonus eligibility.
      const profileData = {
        firebaseUid:       user.uid,
        email:             user.email || "",
        displayName:       form.displayName,
        gender:            profile.gender as "male" | "female",
        age:               profile.age,
        bio:               form.bio,
        photoUrl:          form.photoUrl,
        location:          form.location,
        callRatePerMinute: profile.gender === "female" ? parseInt(form.callRatePerMinute) || 50 : null,
        interests:         form.interests,
      };
      await upsertProfile.mutateAsync({
        data: Object.assign(profileData, {
          emailVerified: user.emailVerified ?? false,
        }) as Parameters<typeof upsertProfile.mutateAsync>[0]["data"],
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
          <button
            type="button"
            onClick={handleFilePick}
            disabled={isUploading}
            className="relative w-28 h-28 rounded-full overflow-hidden bg-muted ring-4 ring-background shadow-xl group"
            data-testid="button-pick-photo"
          >
            {photoSrc ? (
              <img src={photoSrc} alt="Profile" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-orange-400/20 to-violet-600/20 flex items-center justify-center">
                <Camera className="w-10 h-10 text-muted-foreground" />
              </div>
            )}
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Upload className="w-7 h-7 text-white" />
            </div>
            {isUploading && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-white animate-spin" />
              </div>
            )}
          </button>
          <div className="w-full space-y-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleFilePick}
              disabled={isUploading}
              className="w-full h-11 rounded-xl gap-2"
              data-testid="button-upload-photo"
            >
              <Upload className="w-4 h-4" />
              {photoSrc ? "Change photo" : "Upload photo"}
            </Button>
            <p className="text-xs text-muted-foreground text-center">JPG, PNG or WebP. Max 10MB.</p>
            {isUploading && (
              <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-orange-400 to-violet-600 transition-all" style={{ width: `${progress}%` }} />
              </div>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
            data-testid="input-photo-file"
          />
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

        {/* Call Rate (female only) — derived from level */}
        {profile?.gender === "female" && (
          <div className="p-4 bg-primary/5 rounded-xl border border-primary/20 space-y-2">
            <Label className="text-primary font-semibold">Your call rate</Label>
            <div className="flex items-end gap-3">
              <p className="text-2xl font-bold">{profile.effectiveCallRate ?? 45} coins/min</p>
              <span className="text-sm text-muted-foreground mb-1">Level {profile.level ?? 1}</span>
            </div>
            <p className="text-xs text-muted-foreground">You earn 40% of coins spent per minute. Your rate is +10 coins/min for each level you reach.</p>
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
