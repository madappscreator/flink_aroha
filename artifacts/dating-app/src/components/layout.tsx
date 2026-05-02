import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { Link, useLocation } from "wouter";
import { Compass, Wallet, MessageSquare, History as HistoryIcon, User, TrendingUp } from "lucide-react";
import { useGetMyProfile } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { resolvePhotoUrl } from "@/lib/photo-url";

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [location, setLocation] = useLocation();

  const { data: profile, isLoading: profileLoading } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  useEffect(() => {
    if (!loading && !user) {
      setLocation("/auth/login");
    }
  }, [user, loading, setLocation]);

  if (loading || (user && profileLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)" }}>
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-2xl overflow-hidden" style={{ boxShadow: "0 0 30px rgba(255,138,0,0.3)" }}>
            <img src="/logo-icon.png" alt="Flink Aroha" className="w-full h-full object-cover" />
          </div>
          <Skeleton className="h-3 w-24 rounded-full opacity-20" />
        </div>
      </div>
    );
  }

  const isFemale = profile?.gender === "female";

  const navItems = [
    { name: "Discover", href: "/discover", icon: Compass, emoji: "🔥" },
    { name: "Messages", href: "/messages", icon: MessageSquare, emoji: "💬" },
    ...(isFemale
      ? [{ name: "Earnings", href: "/earnings", icon: TrendingUp, emoji: "📈" }]
      : [{ name: "Wallet", href: "/wallet", icon: Wallet, emoji: "💰" }]),
    { name: "History", href: "/history", icon: HistoryIcon, emoji: "📋" },
    { name: "Profile", href: "/profile/me", icon: User, emoji: "👤" },
  ];

  const isActive = (href: string) =>
    location === href || location.startsWith(href + "/");

  const accentGrad = "linear-gradient(135deg, #FF8A00, #FF3D6D)";

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row pb-16 md:pb-0" style={{ background: "linear-gradient(160deg, #0A0015 0%, #14002A 55%, #1F0038 100%)" }}>

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 p-4 sticky top-0 h-screen"
        style={{ background: "rgba(10,0,21,0.8)", backdropFilter: "blur(20px)", borderRight: "1px solid rgba(255,255,255,0.07)" }}>
        <Link href="/discover" className="flex items-center gap-3 px-3 py-5 mb-6 group">
          <img src="/logo-icon.png" alt="Flink Aroha" className="w-9 h-9 rounded-xl object-cover transition-shadow group-hover:shadow-lg"
            style={{ boxShadow: "0 0 14px rgba(255,138,0,0.3)" }} />
          <img src="/logo-brand.png" alt="Flink Aroha" className="h-6 object-contain" />
        </Link>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 relative"
              style={isActive(item.href) ? {
                background: "rgba(255,138,0,0.1)",
                color: "#FF8A00",
                fontWeight: 600,
              } : {
                color: "rgba(255,255,255,0.45)",
              }}
            >
              {isActive(item.href) && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 rounded-r-full" style={{ background: accentGrad }} />
              )}
              <item.icon className="w-5 h-5" />
              {item.name}
            </Link>
          ))}
        </nav>

        {profile && (
          <Link href="/profile/me" className="mt-auto pt-4 flex items-center gap-3 px-3 py-3 rounded-xl transition-all group"
            style={{ borderTop: "1px solid rgba(255,255,255,0.07)" }}>
            <div className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0" style={{ boxShadow: "0 0 0 2px rgba(255,138,0,0.2)" }}>
              {profile.photoUrl ? (
                <img src={resolvePhotoUrl(profile.photoUrl)} alt={profile.displayName} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-white font-bold text-sm" style={{ background: accentGrad }}>
                  {profile.displayName?.charAt(0)}
                </div>
              )}
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-semibold truncate text-white">{profile.displayName}</p>
              <p className="text-xs flex items-center gap-1" style={{ color: "rgba(255,255,255,0.4)" }}>
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                {profile.coinBalance ?? 0} coins
              </p>
            </div>
          </Link>
        )}
      </aside>

      {/* Main Content */}
      <main className="flex-1 relative overflow-y-auto">
        {/* Mobile Top Bar */}
        <div className="md:hidden flex items-center justify-between px-4 py-3 sticky top-0 z-20"
          style={{ background: "rgba(10,0,21,0.85)", backdropFilter: "blur(20px)", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
          <Link href="/discover" className="flex items-center gap-2">
            <img src="/logo-icon.png" alt="Flink Aroha" className="w-8 h-8 rounded-lg object-cover" style={{ boxShadow: "0 0 10px rgba(255,138,0,0.3)" }} />
            <img src="/logo-brand.png" alt="Flink Aroha" className="h-5 object-contain" />
          </Link>
          {profile && (
            <Link href="/wallet" className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold transition-opacity hover:opacity-80"
              style={{ background: "rgba(255,138,0,0.12)", color: "#FF8A00", border: "1px solid rgba(255,138,0,0.25)" }}>
              🪙 {profile.coinBalance ?? 0}
            </Link>
          )}
        </div>

        <div className="w-full max-w-5xl mx-auto">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 safe-area-pb"
        style={{ background: "rgba(10,0,21,0.92)", backdropFilter: "blur(24px)", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
        <div className="flex items-center justify-around h-16 px-2">
          {navItems.map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className="flex flex-col items-center justify-center flex-1 h-full gap-0.5 transition-all"
            >
              <div className="p-1.5 rounded-xl transition-all" style={isActive(item.href) ? { background: "rgba(255,138,0,0.12)" } : {}}>
                <item.icon className="w-5 h-5 transition-colors" style={{ color: isActive(item.href) ? "#FF8A00" : "rgba(255,255,255,0.35)" }} />
              </div>
              <span className="text-[9px] font-semibold leading-none transition-colors" style={{ color: isActive(item.href) ? "#FF8A00" : "rgba(255,255,255,0.35)" }}>
                {item.name}
              </span>
              {isActive(item.href) && (
                <span className="w-1 h-1 rounded-full mt-0.5" style={{ background: "#FF8A00", boxShadow: "0 0 6px #FF8A00" }} />
              )}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
