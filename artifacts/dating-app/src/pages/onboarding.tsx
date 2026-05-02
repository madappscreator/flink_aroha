import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { useUpsertProfile } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Flame, AlertCircle, ChevronRight, ChevronLeft, Camera, Upload } from "lucide-react";
import { UpsertProfileBodyGender } from "@workspace/api-client-react/src/generated/api.schemas";
import { useUpload } from "@workspace/object-storage-web";
import { useRef } from "react";
import { saveUserDob } from "@/lib/firestore";

const INTEREST_OPTIONS = [
  "Music", "Travel", "Fitness", "Art", "Photography",
  "Cooking", "Reading", "Movies", "Gaming", "Dance",
  "Tech", "Fashion", "Nature", "Yoga", "Sports",
];

function calculateAge(dob: string): number {
  if (!dob) return 0;
  const today = new Date();
  const birth = new Date(dob);
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

export default function Onboarding() {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const upsertProfile = useUpsertProfile();
  const [step, setStep] = useState(1);
  const totalSteps = 3;

  const [formData, setFormData] = useState({
    displayName: user?.displayName || "",
    gender: "female" as UpsertProfileBodyGender,
    dob: "",
    bio: "",
    photoUrl: user?.photoURL || "",
    location: "",
    referralCode: "",
    interests: [] as string[],
  });

  const [ageError, setAgeError] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading, progress } = useUpload({
    onSuccess: (response) => {
      setFormData((prev) => ({ ...prev, photoUrl: response.objectPath }));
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

  const photoSrc = formData.photoUrl?.startsWith("/objects/")
    ? `/api/storage${formData.photoUrl}`
    : formData.photoUrl;

  if (loading) return null;
  if (!user) {
    setLocation("/auth/login");
    return null;
  }

  const computedAge = calculateAge(formData.dob);

  const validateStep1 = () => {
    if (!formData.displayName.trim()) {
      toast({ title: "Please enter your display name", variant: "destructive" });
      return false;
    }
    if (!formData.dob) {
      toast({ title: "Please enter your date of birth", variant: "destructive" });
      return false;
    }
    if (computedAge < 18) {
      setAgeError("You must be 18 or older to use Flink Arora.");
      return false;
    }
    if (!ageConfirmed) {
      toast({
        title: "Please confirm you are 18 or older to continue.",
        variant: "destructive",
      });
      return false;
    }
    setAgeError("");
    return true;
  };

  const handleNext = () => {
    if (step === 1 && !validateStep1()) return;
    setStep((s) => Math.min(s + 1, totalSteps));
  };

  const toggleInterest = (interest: string) => {
    setFormData((prev) => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter((i) => i !== interest)
        : [...prev.interests, interest],
    }));
  };

  const handleSubmit = async () => {
    if (!formData.displayName || !formData.dob) {
      toast({ title: "Please fill all required fields", variant: "destructive" });
      return;
    }
    if (computedAge < 18) {
      setAgeError("You must be 18 or older to use Flink Arora.");
      setStep(1);
      return;
    }

    try {
      // emailVerified is read by the server from the raw body to track referral bonus eligibility.
      const profileData = {
        firebaseUid:       user.uid,
        email:             user.email || "",
        displayName:       formData.displayName,
        gender:            formData.gender,
        age:               computedAge,
        bio:               formData.bio,
        photoUrl:          formData.photoUrl,
        location:          formData.location,
        interests:         formData.interests,
        applyReferralCode: formData.referralCode.trim() || null,
      };
      await upsertProfile.mutateAsync({
        data: Object.assign(profileData, {
          emailVerified: user.emailVerified ?? false,
        }) as Parameters<typeof upsertProfile.mutateAsync>[0]["data"],
      });
      // Persist DOB in Firestore so the app can enforce age verification
      // for all future sessions.
      await saveUserDob(user.uid, formData.dob);
      setLocation("/discover");
    } catch (error) {
      toast({ title: "Failed to save profile", variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-6 py-5 border-b border-border bg-card/60 backdrop-blur-sm">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center">
          <Flame className="w-4 h-4 text-white" />
        </div>
        <span className="text-xl font-bold" style={{ fontFamily: "'Playfair Display', serif" }}>
          Flink Arora
        </span>
      </div>

      {/* Progress */}
      <div className="px-6 pt-6">
        <div className="flex gap-1.5 mb-6">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <div
              key={i}
              className={`flex-1 h-1 rounded-full transition-all duration-300 ${
                i < step ? "bg-primary" : "bg-muted"
              }`}
            />
          ))}
        </div>
        <p className="text-sm text-muted-foreground mb-1">Step {step} of {totalSteps}</p>
        <h1 className="text-2xl font-bold mb-6" style={{ fontFamily: "'Playfair Display', serif" }}>
          {step === 1 ? "Who are you?" : step === 2 ? "Tell us more" : "Your interests"}
        </h1>
      </div>

      <div className="flex-1 px-6 pb-6 overflow-y-auto">
        {/* Step 1 */}
        {step === 1 && (
          <div className="space-y-5 max-w-lg">
            <div className="space-y-2">
              <Label className="text-sm font-medium">I am a...</Label>
              <div className="grid grid-cols-2 gap-3">
                {(["female", "male"] as UpsertProfileBodyGender[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFormData({ ...formData, gender: g })}
                    className={`h-14 rounded-xl border-2 font-semibold transition-all ${
                      formData.gender === g
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border hover:border-border/80 text-foreground"
                    }`}
                  >
                    {g === "female" ? "Woman" : "Man"}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="name">Display Name *</Label>
              <Input
                id="name"
                value={formData.displayName}
                onChange={(e) => setFormData({ ...formData, displayName: e.target.value })}
                placeholder="Your name"
                className="h-12 rounded-xl bg-muted/40"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dob">Date of Birth * <span className="text-muted-foreground text-xs">(must be 18+)</span></Label>
              <Input
                id="dob"
                type="date"
                value={formData.dob}
                onChange={(e) => {
                  setFormData({ ...formData, dob: e.target.value });
                  setAgeError("");
                }}
                max={new Date(new Date().setFullYear(new Date().getFullYear() - 18)).toISOString().split("T")[0]}
                className="h-12 rounded-xl bg-muted/40"
              />
              {formData.dob && computedAge >= 18 && (
                <p className="text-xs text-green-500 font-medium">Age: {computedAge} years ✓</p>
              )}
              {ageError && (
                <div className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-lg">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {ageError}
                </div>
              )}
            </div>

            {/* Age confirmation checkbox — shown once a valid DOB is entered */}
            {formData.dob && computedAge >= 18 && (
              <div className="flex items-start gap-3 p-4 rounded-xl bg-muted/40 border border-border">
                <Checkbox
                  id="age-confirm"
                  checked={ageConfirmed}
                  onCheckedChange={(v) => setAgeConfirmed(!!v)}
                  className="mt-0.5"
                />
                <Label
                  htmlFor="age-confirm"
                  className="text-sm leading-relaxed cursor-pointer select-none"
                >
                  I confirm I am 18 years of age or older and agree to Flink
                  Arora's Terms of Service.
                </Label>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="location">City / Location</Label>
              <Input
                id="location"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                placeholder="Mumbai, India"
                className="h-12 rounded-xl bg-muted/40"
              />
            </div>
          </div>
        )}

        {/* Step 2 */}
        {step === 2 && (
          <div className="space-y-5 max-w-lg">
            <div className="space-y-3">
              <Label>Profile Photo</Label>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={handleFilePick}
                  disabled={isUploading}
                  className="relative w-24 h-24 rounded-full overflow-hidden bg-muted/40 border-2 border-dashed border-primary/40 hover:border-primary transition-colors flex items-center justify-center group"
                  data-testid="button-pick-photo"
                >
                  {photoSrc ? (
                    <img src={photoSrc} alt="preview" className="w-full h-full object-cover" />
                  ) : (
                    <Camera className="w-8 h-8 text-muted-foreground group-hover:text-primary transition-colors" />
                  )}
                  {isUploading && (
                    <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                      <Loader2 className="w-6 h-6 text-white animate-spin" />
                    </div>
                  )}
                </button>
                <div className="flex-1 space-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleFilePick}
                    disabled={isUploading}
                    className="rounded-xl gap-2"
                    data-testid="button-upload-photo"
                  >
                    <Upload className="w-4 h-4" />
                    {photoSrc ? "Change photo" : "Upload photo"}
                  </Button>
                  <p className="text-xs text-muted-foreground">JPG, PNG or WebP. Max 10MB.</p>
                  {isUploading && (
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-orange-400 to-violet-600 transition-all" style={{ width: `${progress}%` }} />
                    </div>
                  )}
                </div>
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

            <div className="space-y-2">
              <Label htmlFor="bio">About You</Label>
              <Textarea
                id="bio"
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                placeholder="What makes you interesting? Share your vibe..."
                className="resize-none h-28 rounded-xl bg-muted/40"
              />
            </div>

            {formData.gender === "female" && (
              <div className="space-y-2 p-4 bg-primary/5 rounded-xl border border-primary/20">
                <Label className="text-primary font-semibold">Your starting call rate</Label>
                <p className="text-2xl font-bold">45 coins/min <span className="text-sm font-normal text-muted-foreground">(Level 1)</span></p>
                <p className="text-xs text-muted-foreground">You earn 40% of coins spent per minute. Rate increases by 10 coins/min for each level you reach.</p>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="referral">Referral Code <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Input
                id="referral"
                value={formData.referralCode}
                onChange={(e) => setFormData({ ...formData, referralCode: e.target.value.toUpperCase() })}
                placeholder="Enter code to get 20 bonus coins"
                className="h-12 rounded-xl bg-muted/40 uppercase"
                data-testid="input-referral-code"
              />
              <p className="text-xs text-muted-foreground">You and your friend both earn bonus coins after your first coin purchase.</p>
            </div>
          </div>
        )}

        {/* Step 3 */}
        {step === 3 && (
          <div className="space-y-4 max-w-lg">
            <p className="text-muted-foreground text-sm">Select up to 8 interests that match your vibe.</p>
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((interest) => {
                const selected = formData.interests.includes(interest);
                return (
                  <button
                    key={interest}
                    type="button"
                    onClick={() => toggleInterest(interest)}
                    disabled={!selected && formData.interests.length >= 8}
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
            {formData.interests.length > 0 && (
              <p className="text-xs text-muted-foreground">{formData.interests.length}/8 selected</p>
            )}
          </div>
        )}
      </div>

      {/* Footer Buttons */}
      <div className="px-6 pb-8 pt-4 border-t border-border bg-card/60 flex gap-3">
        {step > 1 && (
          <Button
            variant="outline"
            className="h-12 rounded-xl flex-none px-5"
            onClick={() => setStep((s) => s - 1)}
          >
            <ChevronLeft className="w-4 h-4" />
            Back
          </Button>
        )}
        {step < totalSteps ? (
          <Button className="flex-1 h-12 rounded-xl font-semibold gap-2 bg-gradient-to-r from-orange-400 to-violet-600 border-0" onClick={handleNext}>
            Continue <ChevronRight className="w-4 h-4" />
          </Button>
        ) : (
          <Button
            className="flex-1 h-12 rounded-xl font-semibold bg-gradient-to-r from-orange-400 to-violet-600 border-0 shadow-lg shadow-orange-500/25"
            onClick={handleSubmit}
            disabled={upsertProfile.isPending}
          >
            {upsertProfile.isPending ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
            Start Connecting 🔥
          </Button>
        )}
      </div>
    </div>
  );
}
