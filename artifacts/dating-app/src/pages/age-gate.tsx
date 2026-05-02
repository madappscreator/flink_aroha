import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Flame, AlertCircle, Loader2, ShieldCheck } from "lucide-react";
import { saveUserDob } from "@/lib/firestore";
import { useToast } from "@/hooks/use-toast";

function calculateAge(dob: string): number {
  if (!dob) return 0;
  const today = new Date();
  const birth = new Date(dob);
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

const MAX_DOB = new Date(
  new Date().setFullYear(new Date().getFullYear() - 18)
)
  .toISOString()
  .split("T")[0];

export default function AgeGate() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [dob, setDob] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [ageError, setAgeError] = useState("");
  const [saving, setSaving] = useState(false);

  const age = calculateAge(dob);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAgeError("");

    if (!dob) {
      setAgeError("Please enter your date of birth.");
      return;
    }
    if (age < 18) {
      setAgeError("You must be 18 or older to use Flink Arora.");
      return;
    }
    if (!confirmed) {
      toast({
        title: "Please confirm you are 18 or older to continue.",
        variant: "destructive",
      });
      return;
    }
    if (!user) {
      setLocation("/auth/login");
      return;
    }

    setSaving(true);
    try {
      await saveUserDob(user.uid, dob);
      setLocation("/discover");
    } catch (err) {
      toast({
        title: "Failed to save your details. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      {/* Background orbs */}
      <div className="fixed top-[-20%] left-[-20%] w-[60vw] h-[60vw] rounded-full pointer-events-none opacity-30"
        style={{ background: "radial-gradient(circle, rgba(251,146,60,0.3) 0%, transparent 70%)" }} />
      <div className="fixed bottom-[-20%] right-[-20%] w-[60vw] h-[60vw] rounded-full pointer-events-none opacity-30"
        style={{ background: "radial-gradient(circle, rgba(139,92,246,0.3) 0%, transparent 70%)" }} />

      <div className="relative z-10 w-full max-w-md">
        {/* Logo */}
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center shadow-lg">
            <Flame className="w-5 h-5 text-white" />
          </div>
          <span className="text-2xl font-bold" style={{ fontFamily: "'Playfair Display', serif" }}>
            Flink Arora
          </span>
        </div>

        {/* Card */}
        <div className="bg-card rounded-3xl border border-border p-8 shadow-lg space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Age Verification</h1>
              <p className="text-sm text-muted-foreground">You must be 18+ to continue</p>
            </div>
          </div>

          <p className="text-sm text-muted-foreground leading-relaxed">
            Flink Arora is an adult platform. We need to confirm your age before
            you can access the app.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="dob">
                Date of Birth{" "}
                <span className="text-muted-foreground text-xs">(must be 18+)</span>
              </Label>
              <Input
                id="dob"
                type="date"
                value={dob}
                onChange={(e) => {
                  setDob(e.target.value);
                  setAgeError("");
                }}
                max={MAX_DOB}
                className="h-12 rounded-xl bg-muted/40"
                required
              />
              {dob && age >= 18 && (
                <p className="text-xs text-green-500 font-medium">
                  Age: {age} years ✓
                </p>
              )}
              {ageError && (
                <div className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-lg">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {ageError}
                </div>
              )}
            </div>

            {/* Confirmation checkbox */}
            <div className="flex items-start gap-3 p-4 rounded-xl bg-muted/40 border border-border">
              <Checkbox
                id="age-confirm"
                checked={confirmed}
                onCheckedChange={(v) => setConfirmed(!!v)}
                className="mt-0.5"
              />
              <Label
                htmlFor="age-confirm"
                className="text-sm leading-relaxed cursor-pointer select-none"
              >
                I confirm I am 18 years of age or older and I agree to Flink
                Arora's Terms of Service and Privacy Policy.
              </Label>
            </div>

            <Button
              type="submit"
              disabled={saving || !confirmed}
              className="w-full h-12 rounded-xl font-semibold bg-gradient-to-r from-orange-400 to-violet-600 border-0 shadow-lg shadow-orange-500/25 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
              ) : null}
              Confirm & Continue
            </Button>
          </form>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Providing a false date of birth is a violation of our Terms of Service.
        </p>
      </div>
    </div>
  );
}
