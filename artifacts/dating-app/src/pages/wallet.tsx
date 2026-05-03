import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useGetCoinWallet, useGetCoinPackages, useGetMyProfile } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Flame, History, Lock, Percent, Sparkles, Ticket, Video, Wallet as WalletIcon, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { useRazorpay } from "@/hooks/use-razorpay";

export default function Wallet() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const { purchaseCoins } = useRazorpay();
  const [purchasingId, setPurchasingId] = useState<string | null>(null);

  const { data: wallet, isLoading: walletLoading, refetch: refetchWallet } = useGetCoinWallet(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const { data: profile, isLoading: profileLoading, refetch: refetchProfile } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const { data: packages, isLoading: packagesLoading } = useGetCoinPackages();

  const handlePurchase = async (packageId: string) => {
    if (!user?.uid || purchasingId) return;
    setPurchasingId(packageId);
    try {
      const result = await purchaseCoins(packageId, user.uid);
      toast({
        title:       `+${result.coinsAdded} coins added!`,
        description: `Your new balance is ${result.newBalance} coins.`,
      });
      await Promise.all([refetchWallet(), refetchProfile()]);
    } catch (err: any) {
      const msg = err?.message ?? "Payment failed";
      if (!msg.includes("cancelled")) {
        toast({ title: "Payment issue", description: msg, variant: "destructive" });
      }
    } finally {
      setPurchasingId(null);
    }
  };

  if (walletLoading || packagesLoading || profileLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="w-full h-40 rounded-3xl" />
        <Skeleton className="w-full h-64 rounded-3xl" />
      </div>
    );
  }

  if (profile?.gender === "female") {
    return (
      <div className="p-6 sm:p-10 flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6">
        <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
          <WalletIcon className="w-10 h-10 text-primary" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-serif">Earnings Account</h1>
          <p className="text-muted-foreground max-w-md">
            Hosts don't purchase coins — you earn them from video calls and gifts.
            Track your balance and request payouts in Earnings.
          </p>
        </div>
        <Button onClick={() => navigate("/earnings")} className="rounded-full px-8">
          Go to Earnings
        </Button>
      </div>
    );
  }

  const isFirstPurchase   = profile?.hasEverPurchased === false;
  const streakDiscountPct = profile?.streakDiscountPct ?? 0;

  const effectiveUsd = (usd: number) =>
    streakDiscountPct > 0
      ? Math.round(usd * (1 - streakDiscountPct / 100) * 100) / 100
      : usd;

  return (
    <div className="p-4 sm:p-6 space-y-8">
      <div>
        <h1 className="text-3xl font-serif mb-2">Wallet</h1>
        <p className="text-muted-foreground">Purchase coins and manage your balance.</p>
      </div>

      {/* First-purchase bonus banner */}
      {isFirstPurchase && (
        <div className="flex items-start gap-3 rounded-2xl bg-gradient-to-r from-orange-400/15 to-amber-400/15 border border-orange-400/30 p-4">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-amber-500 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-bold text-sm">First top-up bonus — get 30% extra coins on any pack!</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Automatically applied at checkout — one time only.
            </p>
          </div>
        </div>
      )}

      {/* Streak discount banner */}
      {streakDiscountPct > 0 && (
        <div className="flex items-start gap-3 rounded-2xl bg-gradient-to-r from-violet-500/15 to-fuchsia-500/15 border border-violet-500/30 p-4">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center shrink-0">
            <Percent className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-bold text-sm">{streakDiscountPct}% streak discount active</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Applied automatically to your next coin purchase. Resets after use.
            </p>
          </div>
        </div>
      )}

      {/* Balance Card */}
      <Card className="bg-gradient-to-br from-primary to-accent text-white border-none shadow-lg overflow-hidden relative">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Flame className="w-32 h-32" />
        </div>
        <CardContent className="p-8 relative z-10">
          <p className="text-white/80 text-sm font-medium mb-1 uppercase tracking-wider">Available Balance</p>
          <div className="flex items-end gap-3">
            <span className="text-6xl font-serif font-bold">{wallet?.balance ?? 0}</span>
            <span className="text-xl mb-2 font-medium">coins</span>
          </div>
          <p className="text-white/70 text-xs mt-2">≈ ${((wallet?.balance ?? 0) * 0.01).toFixed(2)} USD value</p>
        </CardContent>
      </Card>

      {/* Calling Cards */}
      <div>
        <h2 className="text-xl font-serif font-semibold mb-4">Calling Cards</h2>
        <div className="grid grid-cols-2 gap-4">
          <Card className="border-none shadow-sm bg-card/50">
            <CardContent className="p-5">
              <Ticket className="w-7 h-7 text-orange-500 mb-2" />
              <p className="text-sm text-muted-foreground mb-1">Random Call Cards</p>
              <p className="text-3xl font-serif font-bold">{profile?.randomCallCards ?? 0}</p>
              <p className="text-xs text-muted-foreground mt-1">Free 30s random calls. 1 free per day.</p>
            </CardContent>
          </Card>
          <Card className="border-none shadow-sm bg-card/50">
            <CardContent className="p-5">
              <Video className="w-7 h-7 text-violet-500 mb-2" />
              <p className="text-sm text-muted-foreground mb-1">Video Call Cards</p>
              <p className="text-3xl font-serif font-bold">{profile?.videoCallCards ?? 0}</p>
              <p className="text-xs text-muted-foreground mt-1">Bonus tickets. Earn 3 on Day 7 streak.</p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Frozen wallet warning */}
      {wallet?.walletFrozen && (
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4">
          <Lock className="w-5 h-5 mt-0.5 text-destructive shrink-0" />
          <div>
            <p className="font-semibold text-destructive text-sm">Your wallet has been temporarily frozen. Contact support.</p>
            <p className="text-xs text-muted-foreground mt-0.5">Coin purchases are disabled pending review.</p>
          </div>
        </div>
      )}

      {/* Packages */}
      <div>
        <h2 className="text-xl font-serif font-semibold mb-4">Buy Coins</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {packages?.map((pkg) => {
            const discounted     = effectiveUsd(pkg.usd);
            const hasDiscount    = discounted < pkg.usd;
            const totalCoins     = Math.floor(pkg.coins * (1 + pkg.bonusPct / 100));
            const totalWithBonus = isFirstPurchase ? Math.floor(totalCoins * 1.30) : totalCoins;
            const isPurchasing   = purchasingId === pkg.id;

            return (
              <Card
                key={pkg.id}
                className={`relative overflow-hidden transition-all hover:shadow-md ${
                  pkg.badge ? "border-primary shadow-primary/10" : ""
                } ${wallet?.walletFrozen ? "opacity-50 pointer-events-none" : ""}`}
              >
                {pkg.badge && (
                  <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-[10px] font-bold px-3 py-1 rounded-bl-lg uppercase tracking-wider">
                    {pkg.badge}
                  </div>
                )}
                <CardContent className="p-6">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">{pkg.label}</p>
                      <h3 className="font-bold text-2xl">{totalWithBonus}</h3>
                      <p className="text-sm text-muted-foreground">coins</p>
                    </div>
                    <div className="flex flex-col items-end gap-1 mt-1">
                      {pkg.bonusPct > 0 && (
                        <Badge variant="outline" className="text-accent border-accent/30 text-[10px]">
                          +{pkg.bonusPct}% bonus
                        </Badge>
                      )}
                      {isFirstPurchase && (
                        <Badge variant="outline" className="text-orange-500 border-orange-500/30 text-[10px]">
                          +30% first buy
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button
                    className="w-full rounded-full"
                    variant={pkg.badge ? "default" : "outline"}
                    onClick={() => handlePurchase(pkg.id)}
                    disabled={!!wallet?.walletFrozen || !!purchasingId}
                  >
                    {isPurchasing ? (
                      <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Processing…</>
                    ) : wallet?.walletFrozen ? (
                      <><Lock className="w-3 h-3 mr-1" /> Frozen</>
                    ) : hasDiscount ? (
                      <span className="flex items-center gap-1.5">
                        <span className="line-through text-xs opacity-60">${pkg.usd.toFixed(2)}</span>
                        <span>${discounted.toFixed(2)}</span>
                      </span>
                    ) : (
                      `$${pkg.usd.toFixed(2)}`
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="text-xs text-center text-muted-foreground mt-4">
          Secure payments via Razorpay · Coins never expire · USD pricing
        </p>
      </div>

      {/* Transaction History */}
      <div>
        <h2 className="text-xl font-serif font-semibold mb-4 flex items-center gap-2">
          <History className="w-5 h-5" /> Recent Transactions
        </h2>
        <Card className="border-none shadow-sm bg-card/50">
          <CardContent className="p-0">
            {wallet?.transactions && wallet.transactions.length > 0 ? (
              <div className="divide-y divide-border">
                {wallet.transactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between p-4">
                    <div>
                      <p className="font-medium">{tx.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(tx.createdAt), "MMM d, yyyy h:mm a")}
                      </p>
                    </div>
                    <span
                      className={`font-bold ${
                        tx.type === "credit" || tx.type === "purchase"
                          ? "text-green-500"
                          : "text-foreground"
                      }`}
                    >
                      {tx.type === "credit" || tx.type === "purchase" ? "+" : "-"}
                      {tx.amount}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-muted-foreground">No transactions yet</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
