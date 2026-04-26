import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { Link, useLocation } from "wouter";
import { Compass, Wallet, Flame, MessageSquare, History as HistoryIcon, User, TrendingUp } from "lucide-react";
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
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center">
            <Flame className="w-8 h-8 text-white" />
          </div>
          <Skeleton className="h-3 w-24 rounded-full" />
        </div>
      </div>
    );
  }

  const isFemale = profile?.gender === "female";

  const navItems = [
    { name: "Discover", href: "/discover", icon: Compass },
    { name: "Messages", href: "/messages", icon: MessageSquare },
    ...(isFemale
      ? [{ name: "Earnings", href: "/earnings", icon: TrendingUp }]
      : [{ name: "Wallet", href: "/wallet", icon: Wallet }]),
    { name: "History", href: "/history", icon: HistoryIcon },
    { name: "Profile", href: "/profile/me", icon: User },
  ];

  const isActive = (href: string) =>
    location === href || location.startsWith(href + "/");

  return (
    <div className="min-h-[100dvh] bg-background text-foreground flex flex-col md:flex-row pb-16 md:pb-0">

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 border-r border-border bg-card/60 backdrop-blur-sm p-4 sticky top-0 h-screen">
        <Link href="/discover" className="flex items-center gap-3 px-3 py-5 mb-6 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center shadow-lg shadow-orange-500/20 group-hover:shadow-orange-500/40 transition-shadow">
            <Flame className="w-5 h-5 text-white" />
          </div>
          <span
            className="text-2xl font-bold text-foreground tracking-tight"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Flink Arora
          </span>
        </Link>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                isActive(item.href)
                  ? "bg-primary/10 text-primary font-semibold shadow-sm"
                  : "hover:bg-muted/80 text-muted-foreground hover:text-foreground"
              }`}
            >
              <item.icon className="w-5 h-5" />
              {item.name}
            </Link>
          ))}
        </nav>

        {profile && (
          <Link href="/profile/me" className="mt-auto pt-4 border-t border-border flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-muted/50 transition-colors group">
            <div className="w-10 h-10 rounded-full bg-muted overflow-hidden flex-shrink-0 ring-2 ring-transparent group-hover:ring-primary/30 transition-all">
              {profile.photoUrl ? (
                <img src={resolvePhotoUrl(profile.photoUrl)} alt={profile.displayName} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-bold">
                  {profile.displayName?.charAt(0)}
                </div>
              )}
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-semibold truncate">{profile.displayName}</p>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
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
        <div className="md:hidden flex items-center justify-between px-4 py-3 border-b border-border bg-card/80 backdrop-blur-md sticky top-0 z-20">
          <Link href="/discover" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-400 to-violet-600 flex items-center justify-center">
              <Flame className="w-4 h-4 text-white" />
            </div>
            <span
              className="text-lg font-bold text-foreground"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Flink Arora
            </span>
          </Link>
          {profile && (
            <Link href="/wallet" className="flex items-center gap-1.5 bg-primary/10 text-primary rounded-full px-3 py-1.5 text-sm font-semibold">
              <Flame className="w-3.5 h-3.5" />
              {profile.coinBalance ?? 0}
            </Link>
          )}
        </div>

        <div className="w-full max-w-5xl mx-auto">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 border-t border-border bg-card/95 backdrop-blur-xl z-50 safe-area-pb">
        <div className="flex items-center justify-around h-16 px-2">
          {navItems.map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className={`flex flex-col items-center justify-center flex-1 h-full gap-1 transition-all ${
                isActive(item.href) ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <div className={`p-1.5 rounded-xl transition-all ${isActive(item.href) ? "bg-primary/10" : ""}`}>
                <item.icon className="w-5 h-5" />
              </div>
              <span className="text-[9px] font-medium leading-none">{item.name}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
