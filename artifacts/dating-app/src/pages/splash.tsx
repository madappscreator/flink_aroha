import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { useGetMyProfile } from "@workspace/api-client-react";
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
        const dob = await getUserDob(user.uid);
        setLocation(dob ? "/discover" : "/age-gate");
      } else {
        setLocation("/onboarding");
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [animPhase, loading, user, profile, profileLoading, profileError, setLocation]);

  return (
    <div
      className="fixed inset-0 flex flex-col items-center justify-center overflow-hidden"
      style={{ background: "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)" }}
    >
      {/* Ambient glow orbs */}
      <div
        className="absolute pointer-events-none rounded-full"
        style={{
          width: "60vw", height: "60vw",
          top: "-10%", left: "-10%",
          background: "radial-gradient(circle, rgba(255,138,0,0.12) 0%, transparent 70%)",
          transform: `scale(${animPhase >= 1 ? 1 : 0.2})`,
          transition: "transform 1.4s cubic-bezier(0.16,1,0.3,1)",
        }}
      />
      <div
        className="absolute pointer-events-none rounded-full"
        style={{
          width: "70vw", height: "70vw",
          bottom: "-15%", right: "-15%",
          background: "radial-gradient(circle, rgba(209,0,255,0.10) 0%, transparent 70%)",
          transform: `scale(${animPhase >= 1 ? 1 : 0.2})`,
          transition: "transform 1.6s cubic-bezier(0.16,1,0.3,1) 0.1s",
        }}
      />
      <div
        className="absolute pointer-events-none rounded-full"
        style={{
          width: "40vw", height: "40vw",
          top: "30%", right: "5%",
          background: "radial-gradient(circle, rgba(255,61,109,0.08) 0%, transparent 70%)",
          transform: `scale(${animPhase >= 1 ? 1 : 0.2})`,
          transition: "transform 1.8s cubic-bezier(0.16,1,0.3,1) 0.2s",
        }}
      />

      <div
        className="relative z-10 flex flex-col items-center gap-8"
        style={{
          opacity: animPhase >= 1 ? 1 : 0,
          transform: `translateY(${animPhase >= 1 ? 0 : 40}px)`,
          transition: "all 0.9s cubic-bezier(0.16,1,0.3,1)",
        }}
      >
        {/* Logo */}
        <div className="relative">
          <div
            className="w-28 h-28 rounded-[28px] overflow-hidden flex items-center justify-center"
            style={{ boxShadow: "0 0 40px rgba(255,138,0,0.4), 0 0 80px rgba(255,61,109,0.2)" }}
          >
            <img
              src="/logo-icon.png"
              alt="Flink Aroha"
              className="w-full h-full object-cover"
            />
          </div>
          {/* Glow ring */}
          <div
            className="absolute -inset-2 rounded-[32px] -z-10"
            style={{
              background: "linear-gradient(135deg, #FF8A00, #FF3D6D, #D100FF)",
              opacity: 0.25,
              filter: "blur(12px)",
            }}
          />
        </div>

        {/* Brand wordmark */}
        <div className="text-center">
          <img
            src="/logo-brand.png"
            alt="Flink Aroha — Real-Time Connections"
            className="h-14 object-contain mx-auto"
            style={{ filter: "brightness(1.05)" }}
          />
        </div>

        {/* Loading dots */}
        <div
          className="flex gap-2.5 mt-2"
          style={{ opacity: animPhase >= 2 ? 1 : 0, transition: "opacity 0.4s 0.2s" }}
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full"
              style={{
                background: "linear-gradient(135deg, #FF8A00, #FF3D6D)",
                animation: `bounce-dot 1.2s ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
