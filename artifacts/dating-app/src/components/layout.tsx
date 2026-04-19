import { useAuth } from "@/lib/auth-context";
import { Link, useLocation } from "wouter";
import { Compass, Wallet, HeartPulse, MessageSquare, History as HistoryIcon, User } from "lucide-react";
import { useGetMyProfile } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const [location] = useLocation();

  const { data: profile, isLoading: profileLoading } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  if (loading || profileLoading) {
    return <div className="min-h-screen bg-background flex items-center justify-center"><Skeleton className="h-12 w-12 rounded-full" /></div>;
  }

  // Define navigation based on gender
  const isFemale = profile?.gender === "female";
  
  const navItems = [
    { name: "Discover", href: "/discover", icon: Compass },
    { name: "Messages", href: "/messages", icon: MessageSquare },
    { name: isFemale ? "Earnings" : "Wallet", href: isFemale ? "/earnings" : "/wallet", icon: isFemale ? HeartPulse : Wallet },
    { name: "History", href: "/history", icon: HistoryIcon },
  ];

  return (
    <div className="min-h-[100dvh] bg-background text-foreground flex flex-col md:flex-row pb-16 md:pb-0">
      
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex flex-col w-64 border-r border-border bg-card p-4">
        <div className="flex items-center gap-3 px-2 py-6 mb-4">
          <HeartPulse className="w-8 h-8 text-primary" />
          <h1 className="text-2xl font-serif font-bold text-primary">SoulCall</h1>
        </div>
        
        <nav className="flex-1 space-y-2">
          {navItems.map((item) => {
            const isActive = location === item.href || location.startsWith(item.href + '/');
            return (
              <Link key={item.name} href={item.href} className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${isActive ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted text-muted-foreground hover:text-foreground"}`}>
                <item.icon className="w-5 h-5" />
                {item.name}
              </Link>
            );
          })}
        </nav>
        
        {profile && (
          <div className="mt-auto pt-4 border-t border-border flex items-center gap-3 px-2">
            <div className="w-10 h-10 rounded-full bg-muted overflow-hidden flex-shrink-0">
              {profile.photoUrl ? (
                <img src={profile.photoUrl} alt={profile.displayName} className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6 m-2 text-muted-foreground" />
              )}
            </div>
            <div className="overflow-hidden">
              <p className="text-sm font-medium truncate">{profile.displayName}</p>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-green-500 inline-block"></span>
                {profile.coinBalance} coins
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <main className="flex-1 relative overflow-y-auto bg-background/50">
        <div className="md:hidden flex items-center justify-between p-4 border-b border-border bg-card/80 backdrop-blur-md sticky top-0 z-10">
          <h1 className="text-xl font-serif font-bold text-primary">SoulCall</h1>
          {profile && (
             <div className="flex items-center gap-2 text-sm font-medium">
               <span className="text-primary">{profile.coinBalance}</span>
               <HeartPulse className="w-4 h-4 text-primary" />
             </div>
          )}
        </div>
        <div className="w-full max-w-4xl mx-auto">
          {children}
        </div>
      </main>

      {/* Bottom Nav for Mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 border-t border-border bg-card/90 backdrop-blur-md z-50 px-2 pb-safe">
        <div className="flex items-center justify-around h-16">
          {navItems.map((item) => {
            const isActive = location === item.href || location.startsWith(item.href + '/');
            return (
              <Link key={item.name} href={item.href} className={`flex flex-col items-center justify-center w-16 h-full space-y-1 ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                <item.icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{item.name}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
