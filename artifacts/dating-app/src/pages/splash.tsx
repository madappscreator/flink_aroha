import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { useGetMyProfile } from "@workspace/api-client-react";
import { Flame } from "lucide-react";
import { getUserDob } from "@/lib/firestore";

export default function Splash() {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const [animPhase, setAnimPhase] = useState(0);

  const { data: profile, isLoading: profileLoading, error: profileError } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid, retry: false } }
  );

  useEffect(() => {
    const t1 = setTimeout(() => setAnimPhase(1), 300);
    const t2 = setTimeout(() => setAnimPhase(2), 900);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  useEffect(() => {
    if (animPhase < 2) return;
    if (loading || (user && profileLoading)) return;

    const timer = setTimeout(async () => {
      if (!user) {
        setLocation("/auth/login");
      } else if (profile) {
        // Existing user — check they have completed age verification.
        const dob = await getUserDob(user.uid);
        setLocation(dob ? "/discover" : "/age-gate");
      } else {
        setLocation("/onboarding");
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [animPhase, loading, user, profile, profileLoading, profileError, setLocation]);

  return (
    <div className="fixed inset-0 bg-background flex flex-col items-center justify-center overflow-hidden">
      {/* Animated background orbs */}
      <div
        className="absolute top-[-20%] left-[-20%] w-[70vw] h-[70vw] rounded-full pointer-events-none"
        style={{
          background: "radial-gradient(circle, rgba(251,146,60,0.25) 0%, transparent 70%)",
          transform: `scale(${animPhase >= 1 ? 1 : 0.3})`,
          transition: "transform 1.2s cubic-bezier(0.16,1,0.3,1)",
        }}
      />
      <div
        className="absolute bottom-[-20%] right-[-20%] w-[70vw] h-[70vw] rounded-full pointer-events-none"
        style={{
          background: "radial-gradient(circle, rgba(139,92,246,0.25) 0%, transparent 70%)",
          transform: `scale(${animPhase >= 1 ? 1 : 0.3})`,
          transition: "transform 1.4s cubic-bezier(0.16,1,0.3,1) 0.1s",
        }}
      />

      <div
        className="relative z-10 flex flex-col items-center gap-6"
        style={{
          opacity: animPhase >= 1 ? 1 : 0,
          transform: `translateY(${animPhase >= 1 ? 0 : 30}px)`,
          transition: "all 0.8s cubic-bezier(0.16,1,0.3,1)",
        }}
      >
        {/* Logo */}
        <div className="relative">
          <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center shadow-2xl shadow-orange-500/30">
            <Flame className="w-12 h-12 text-white" />
          </div>
          <div className="absolute -inset-1 rounded-3xl bg-gradient-to-br from-orange-400/30 to-violet-600/30 blur-lg -z-10" />
        </div>

        <div className="text-center">
          <h1
            className="text-5xl font-bold text-foreground tracking-tight"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Flink Arora
          </h1>
          <p className="text-muted-foreground mt-2 text-lg">Connect. Spark. Vibe.</p>
        </div>

        {/* Loading dots */}
        <div className="flex gap-2 mt-4" style={{ opacity: animPhase >= 2 ? 1 : 0, transition: "opacity 0.4s" }}>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-primary"
              style={{
                animation: `bounce 1.2s ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </div>
      </div>

      <style>{`
        @keyframes bounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
          30% { transform: translateY(-8px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
