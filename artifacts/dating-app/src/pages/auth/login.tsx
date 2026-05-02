import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { signInWithGoogle } from "@/lib/firebase";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
import { useLocation } from "wouter";
import { useGetMyProfile } from "@workspace/api-client-react";
import { getUserDob } from "@/lib/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Flame, Loader2, Eye, EyeOff, ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const { toast } = useToast();

  const { data: profile, isLoading: profileLoading, error: profileError } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid, retry: false } }
  );

  useEffect(() => {
    if (!loading && user && !profileLoading) {
      if (profile) {
        // Check Firestore DOB — existing users who predate age-verification
        // must complete the gate before entering the app.
        getUserDob(user.uid).then((dob) => {
          setLocation(dob ? "/discover" : "/age-gate");
        });
      } else if (profileError) {
        setLocation("/onboarding");
      }
    }
  }, [user, loading, profile, profileError, profileLoading, setLocation]);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      await signInWithGoogle();
    } catch (error: any) {
      toast({ title: "Sign-in failed", description: error?.message || "Please try again.", variant: "destructive" });
      setIsLoggingIn(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setIsLoggingIn(true);
    const auth = getAuth();
    try {
      if (mode === "login") {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        await createUserWithEmailAndPassword(auth, email, password);
      }
    } catch (error: any) {
      const msg =
        error?.code === "auth/invalid-credential" ? "Wrong email or password." :
        error?.code === "auth/email-already-in-use" ? "Email already in use. Try signing in." :
        error?.code === "auth/weak-password" ? "Password must be at least 6 characters." :
        error?.message || "Something went wrong.";
      toast({ title: "Authentication failed", description: msg, variant: "destructive" });
      setIsLoggingIn(false);
    }
  };

  if (loading || (user && profileLoading)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex bg-background overflow-hidden">
      {/* Left Panel — Branding (desktop only) */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-12 bg-gradient-to-br from-orange-500 via-orange-400 to-violet-600 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          {[...Array(6)].map((_, i) => (
            <div
              key={i}
              className="absolute rounded-full border border-white"
              style={{
                width: `${(i + 1) * 15}vw`,
                height: `${(i + 1) * 15}vw`,
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
              }}
            />
          ))}
        </div>
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
            <Flame className="w-6 h-6 text-white" />
          </div>
          <span className="text-2xl font-bold text-white" style={{ fontFamily: "'Playfair Display', serif" }}>
            Flink Arora
          </span>
        </div>
        <div className="relative z-10">
          <h2 className="text-5xl font-bold text-white leading-tight mb-4" style={{ fontFamily: "'Playfair Display', serif" }}>
            Find your<br />perfect vibe.
          </h2>
          <p className="text-white/80 text-xl max-w-sm leading-relaxed">
            Connect with real people through live video calls. Premium experiences, real connections.
          </p>
        </div>
        <div className="relative z-10 flex gap-4">
          {["10K+ Users", "HD Video", "Safe & Secure"].map((text) => (
            <div key={text} className="bg-white/15 backdrop-blur-sm rounded-full px-4 py-2">
              <span className="text-white text-sm font-medium">{text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Panel — Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 relative">
        <div className="absolute top-[-15%] right-[-10%] w-72 h-72 bg-primary/10 rounded-full blur-[80px] pointer-events-none" />
        <div className="absolute bottom-[-10%] left-[-5%] w-60 h-60 bg-accent/10 rounded-full blur-[80px] pointer-events-none" />

        <div className="w-full max-w-md relative z-10">
          {/* Mobile Logo */}
          <div className="lg:hidden flex items-center justify-center gap-3 mb-10">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center shadow-lg">
              <Flame className="w-6 h-6 text-white" />
            </div>
            <span className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', serif" }}>
              Flink Arora
            </span>
          </div>

          <h1 className="text-3xl font-bold mb-2">{mode === "login" ? "Welcome back" : "Join Flink Arora"}</h1>
          <p className="text-muted-foreground mb-8">
            {mode === "login" ? "Sign in to continue your journey." : "Create your account and start connecting."}
          </p>

          {/* Google Button */}
          <Button
            variant="outline"
            className="w-full h-12 gap-3 rounded-xl border-border/80 hover:bg-muted/50 font-medium mb-6"
            onClick={handleGoogleLogin}
            disabled={isLoggingIn}
          >
            {isLoggingIn ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            )}
            Continue with Google
          </Button>

          <div className="relative mb-6">
            <Separator />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-background px-3 text-xs text-muted-foreground uppercase tracking-wider">
              or
            </span>
          </div>

          {/* Email/Password Form */}
          <form onSubmit={handleEmailAuth} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-medium">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-xl bg-muted/40 border-border/60"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-medium">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Min. 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 rounded-xl bg-muted/40 border-border/60 pr-12"
                  required
                />
                <button
                  type="button"
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full h-12 rounded-xl font-semibold gap-2 bg-gradient-to-r from-orange-400 to-violet-600 border-0 hover:opacity-90 transition-opacity shadow-lg shadow-orange-500/25"
              disabled={isLoggingIn}
            >
              {isLoggingIn ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
              {mode === "login" ? "Sign In" : "Create Account"}
              {!isLoggingIn && <ArrowRight className="w-4 h-4" />}
            </Button>
          </form>

          <p className="text-center text-sm mt-6 text-muted-foreground">
            {mode === "login" ? "New here? " : "Already have an account? "}
            <button
              onClick={() => setMode(mode === "login" ? "signup" : "login")}
              className="text-primary font-semibold hover:underline"
            >
              {mode === "login" ? "Create account" : "Sign in"}
            </button>
          </p>

          <p className="text-center text-xs text-muted-foreground mt-6 leading-relaxed">
            By continuing, you agree to our{" "}
            <span className="underline cursor-pointer">Terms of Service</span> and{" "}
            <span className="underline cursor-pointer">Privacy Policy</span>.
            <br />You must be 18+ to use this app.
          </p>
        </div>
      </div>
    </div>
  );
}
