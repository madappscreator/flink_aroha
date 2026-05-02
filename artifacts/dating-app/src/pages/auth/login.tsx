import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { signInWithGoogle } from "@/lib/firebase";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
import { useLocation, useSearch } from "wouter";
import { useGetMyProfile } from "@workspace/api-client-react";
import { getUserDob } from "@/lib/firestore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Loader2, Eye, EyeOff, ArrowRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const { toast } = useToast();

  // Read ?redirect= param so protected pages (e.g. /admin) survive the login round-trip
  const redirectTo = new URLSearchParams(search).get("redirect") ?? null;

  const { data: profile, isLoading: profileLoading, error: profileError } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid, retry: false } }
  );

  useEffect(() => {
    if (!loading && user && !profileLoading) {
      // If there's an explicit redirect target (e.g. /admin), honour it first
      if (redirectTo) {
        setLocation(redirectTo);
        return;
      }
      if (profile) {
        getUserDob(user.uid).then((dob) => {
          setLocation(dob ? "/discover" : "/age-gate");
        });
      } else if (profileError) {
        setLocation("/onboarding");
      }
    }
  }, [user, loading, profile, profileError, profileLoading, setLocation, redirectTo]);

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
      <div className="min-h-screen flex items-center justify-center" style={{ background: "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)" }}>
        <Loader2 className="h-8 w-8 animate-spin" style={{ color: "#FF8A00" }} />
      </div>
    );
  }

  const inputStyle = {
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.12)",
    color: "#fff",
  };

  return (
    <div className="min-h-screen w-full flex overflow-hidden" style={{ background: "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)" }}>

      {/* Left Panel — Branding (desktop only) */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-14 relative overflow-hidden"
        style={{ background: "linear-gradient(145deg, rgba(255,138,0,0.08), rgba(255,61,109,0.08), rgba(209,0,255,0.06))", borderRight: "1px solid rgba(255,255,255,0.07)" }}>
        {/* Ambient orbs */}
        <div className="absolute top-[-5%] left-[-5%] w-96 h-96 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(255,138,0,0.15) 0%, transparent 70%)" }} />
        <div className="absolute bottom-[-10%] right-[-5%] w-[30rem] h-[30rem] rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(209,0,255,0.12) 0%, transparent 70%)" }} />

        {/* Large Brand Logo — centered in the panel */}
        <div className="relative z-10 flex-1 flex items-center justify-center">
          <div style={{ textAlign: "center" }}>
            <img
              src="/logo-brand-nobg.png"
              alt="Flink Aroha"
              style={{
                width: "100%",
                maxWidth: 420,
                objectFit: "contain",
                filter: "drop-shadow(0 0 32px rgba(255,138,0,0.35)) drop-shadow(0 0 64px rgba(209,0,255,0.2))",
              }}
            />
          </div>
        </div>

        {/* Hero text */}
        <div className="relative z-10 space-y-4">
          <h2 className="text-4xl font-bold text-white leading-tight">
            Find your<br />
            <span style={{
              background: "linear-gradient(135deg, #FF8A00, #FF3D6D)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              backgroundClip: "text",
            }}>
              perfect vibe.
            </span>
          </h2>
          <p className="text-white/55 text-base max-w-sm leading-relaxed">
            Connect with real people through live video calls. Premium experiences, real connections.
          </p>

          {/* Social proof */}
          <div className="flex gap-3 flex-wrap pt-2">
            {["10K+ Users", "HD Video", "Safe & Secure"].map((text) => (
              <div key={text} className="px-4 py-2 rounded-full text-sm font-medium text-white/80" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>
                {text}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Panel — Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 relative">
        {/* Ambient glow */}
        <div className="absolute top-[-10%] right-[-5%] w-72 h-72 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(255,138,0,0.08) 0%, transparent 70%)" }} />
        <div className="absolute bottom-[-5%] left-[-5%] w-60 h-60 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(209,0,255,0.08) 0%, transparent 70%)" }} />

        <div className="w-full max-w-md relative z-10">
          {/* Mobile Logo */}
          <div className="lg:hidden flex flex-col items-center gap-4 mb-10">
            <div className="relative">
              <img src="/logo-icon.png" alt="Flink Aroha" className="w-16 h-16 rounded-2xl object-cover" style={{ boxShadow: "0 0 30px rgba(255,138,0,0.4)" }} />
            </div>
            <img src="/logo-brand.png" alt="Flink Aroha" className="h-8 object-contain" />
          </div>

          <h1 className="text-3xl font-bold mb-1.5 text-white">
            {mode === "login" ? "Welcome back" : "Join Flink Aroha"}
          </h1>
          <p className="mb-8" style={{ color: "rgba(255,255,255,0.5)" }}>
            {mode === "login" ? "Sign in to continue your journey." : "Create your account and start connecting."}
          </p>

          {/* Google Button */}
          <button
            className="w-full h-13 flex items-center justify-center gap-3 rounded-2xl py-3.5 font-semibold text-white transition-all active:scale-[0.98]"
            style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)" }}
            onClick={handleGoogleLogin}
            disabled={isLoggingIn}
          >
            {isLoggingIn ? (
              <Loader2 className="w-5 h-5 animate-spin" style={{ color: "#FF8A00" }} />
            ) : (
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
            )}
            Continue with Google
          </button>

          <div className="relative my-6">
            <Separator style={{ backgroundColor: "rgba(255,255,255,0.08)" }} />
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-3 text-xs uppercase tracking-wider" style={{ background: "#14002A", color: "rgba(255,255,255,0.35)" }}>
              or
            </span>
          </div>

          {/* Email/Password Form */}
          <form onSubmit={handleEmailAuth} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-sm font-medium" style={{ color: "rgba(255,255,255,0.7)" }}>Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-13 rounded-xl placeholder:text-white/25 focus-visible:ring-1 border-0"
                style={{ ...inputStyle, height: "52px" }}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-medium" style={{ color: "rgba(255,255,255,0.7)" }}>Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Min. 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-13 rounded-xl placeholder:text-white/25 pr-12 focus-visible:ring-1 border-0"
                  style={{ ...inputStyle, height: "52px" }}
                  required
                />
                <button
                  type="button"
                  className="absolute right-4 top-1/2 -translate-y-1/2 transition-opacity hover:opacity-100 opacity-50"
                  style={{ color: "#fff" }}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-13 rounded-xl font-bold text-white flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60"
              style={{
                background: "linear-gradient(135deg, #FF8A00, #FF3D6D)",
                boxShadow: "0 4px 24px rgba(255,61,109,0.35)",
                height: "52px",
              }}
              disabled={isLoggingIn}
            >
              {isLoggingIn ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
              {mode === "login" ? "Sign In" : "Create Account"}
              {!isLoggingIn && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <p className="text-center text-sm mt-6" style={{ color: "rgba(255,255,255,0.45)" }}>
            {mode === "login" ? "New here? " : "Already have an account? "}
            <button
              onClick={() => setMode(mode === "login" ? "signup" : "login")}
              className="font-bold transition-opacity hover:opacity-80"
              style={{ color: "#FF8A00" }}
            >
              {mode === "login" ? "Create account" : "Sign in"}
            </button>
          </p>

          <p className="text-center text-xs mt-6 leading-relaxed" style={{ color: "rgba(255,255,255,0.3)" }}>
            By continuing, you agree to our{" "}
            <span className="underline cursor-pointer hover:opacity-70">Terms of Service</span> and{" "}
            <span className="underline cursor-pointer hover:opacity-70">Privacy Policy</span>.
            <br />You must be 18+ to use this app.
          </p>
        </div>
      </div>
    </div>
  );
}
