import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { doc, getDoc } from "firebase/firestore";
import { db as firestoreDb } from "@/lib/firebase";
import { Loader2, Users, Flag, FileText, Banknote, TrendingUp, LogOut, Shield, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import UsersTab from "./users-tab";
import ReportsTab from "./reports-tab";
import WithdrawalsTab from "./withdrawals-tab";
import FlaggedTab from "./flagged-tab";
import RevenueTab from "./revenue-tab";
import KycTab from "./kyc-tab";

const TABS = [
  { id: "users",       label: "Users",       icon: Users      },
  { id: "kyc",         label: "KYC",         icon: ShieldCheck },
  { id: "reports",     label: "Reports",     icon: FileText   },
  { id: "withdrawals", label: "Withdrawals", icon: Banknote   },
  { id: "flagged",     label: "Flagged",     icon: Flag       },
  { id: "revenue",     label: "Revenue",     icon: TrendingUp  },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function AdminDashboard() {
  const { user, loading, signOut } = useAuth();
  const [, setLocation]  = useLocation();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("users");

  useEffect(() => {
    if (loading) return;
    if (!user) { setLocation("/auth/login?redirect=/admin"); return; }

    getDoc(doc(firestoreDb, "users", user.uid))
      .then((snap) => {
        const data = snap.data();
        if (data?.isAdmin === true || data?.role === "admin") {
          setIsAdmin(true);
        } else {
          setIsAdmin(false);
        }
      })
      .catch(() => setIsAdmin(false));
  }, [user, loading, setLocation]);

  if (loading || isAdmin === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAdmin) {
    setLocation("/discover");
    return null;
  }

  const uid = user!.uid;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-screen-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <img src="/logo-icon.png" alt="Flink Aroha" className="w-8 h-8 rounded-lg object-cover" />
          <span className="font-bold text-base">Flink Aroha</span>
          <div className="flex items-center gap-1 ml-1 px-2 py-0.5 rounded-full bg-violet-500/10 border border-violet-500/20">
            <Shield className="w-3 h-3 text-violet-400" />
            <span className="text-xs font-medium text-violet-400">Admin</span>
          </div>
          <div className="flex-1" />
          <Button variant="ghost" size="sm" onClick={() => setLocation("/discover")} className="text-xs">
            ← Back to app
          </Button>
          <Button variant="ghost" size="sm" onClick={signOut} className="text-xs gap-1">
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </Button>
        </div>
      </header>

      {/* Tab navigation */}
      <div className="border-b border-border bg-card/40">
        <div className="max-w-screen-2xl mx-auto px-4 flex gap-1 overflow-x-auto">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                activeTab === id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 max-w-screen-2xl mx-auto w-full px-4 py-6">
        {activeTab === "users"       && <UsersTab       adminUid={uid} />}
        {activeTab === "kyc"         && <KycTab         adminUid={uid} />}
        {activeTab === "reports"     && <ReportsTab     adminUid={uid} />}
        {activeTab === "withdrawals" && <WithdrawalsTab adminUid={uid} />}
        {activeTab === "flagged"     && <FlaggedTab     adminUid={uid} />}
        {activeTab === "revenue"     && <RevenueTab     adminUid={uid} />}
      </div>
    </div>
  );
}
