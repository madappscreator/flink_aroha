import { useAuth } from "@/lib/auth-context";
import { useGetCoinWallet, useGetCoinPackages, useCreateCoinOrder, useGetMyProfile } from "@workspace/api-client-react";
import { usePaypal } from "@/hooks/use-paypal";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Flame, History, Loader2, Lock, Percent, Sparkles, Ticket, Video, Wallet as WalletIcon } from "lucide-react";
import { format } from "date-fns";
import { useState, useEffect, useRef } from "react";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";

export default function Wallet() {
  const { user } = useAuth();
  const { toast } = useToast();
  const { openCheckout } = usePaypal();
  const [, navigate] = useLocation();
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [capturingPayment, setCapturingPayment] = useState(false);
  const captureCalledRef = useRef(false);

  const { data: wallet, isLoading: walletLoading, refetch } = useGetCoinWallet(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const { data: profile, isLoading: profileLoading } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const { data: packages, isLoading: packagesLoading } = useGetCoinPackages();

  const createOrder = useCreateCoinOrder();

  // Handle PayPal redirect-back — capture the order then credit coins
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get("payment");
    const paypalOrderId = params.get("token"); // PayPal appends ?token=ORDER_ID&PayerID=…

    if (paymentStatus === "cancelled") {
      toast({ title: "Payment cancelled", variant: "destructive" });
      window.history.replaceState({}, "", window.location.pathname);
      return;
    }

    if (paymentStatus === "success" && paypalOrderId && user?.uid && !captureCalledRef.current) {
      captureCalledRef.current = true;
      setCapturingPayment(true);
      window.history.replaceState({}, "", window.location.pathname);

      const BASE = (import.meta.env.BASE_URL ?? "").replace(/\/$/, "");
      fetch(`${BASE}/api/coins/capture`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ firebaseUid: user.uid, orderId: paypalOrderId }),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error(await res.text());
          return res.json() as Promise<{ success: boolean; coins: number }>;
        })
        .then(({ coins }) => {
          toast({
            title:       "Payment successful! 🎉",
            description: `${coins} coins have been added to your wallet.`,
          });
          [500, 3_000, 8_000].forEach((d) => setTimeout(() => refetch(), d));
        })
        .catch(() => {
          toast({
            title:       "Payment received",
            description: "Your coins may take a moment to appear. Refresh if they don't show up.",
            variant:     "destructive",
          });
          [2_000, 8_000, 20_000].forEach((d) => setTimeout(() => refetch(), d));
        })
        .finally(() => setCapturingPayment(false));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const handlePurchase = async (packageId: string) => {
    if (!user) return;
    setProcessingId(packageId);
    try {
      const session = await createOrder.mutateAsync({
        data: { firebaseUid: user.uid, packageId }
      });

      await openCheckout(session.checkoutUrl, () => {
        refetch();
      });
    } catch {
      toast({ title: "Order creation failed", variant: "destructive" });
    } finally {
      setProcessingId(null);
    }
  };

  if (walletLoading || packagesLoading || profileLoading || capturingPayment) {
    return (
      <div className="p-6 space-y-6">
        {capturingPayment && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-primary/10 border border-primary/20 p-6">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <p className="font-semibold text-primary">Processing your payment…</p>
            <p className="text-xs text-muted-foreground">Hang tight, we're confirming your order with PayPal.</p>
          </div>
        )}
        <Skeleton className="w-full h-40 rounded-3xl" />
        <Skeleton className="w-full h-64 rounded-3xl" />
      </div>
    );
  }

  // Female / host accounts earn coins instead of buying them.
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

  const isFirstPurchase  = profile?.hasEverPurchased === false;
  const streakDiscountPct = profile?.streakDiscountPct ?? 0;

  const effectivePrice = (priceUsd: number) =>
    streakDiscountPct > 0
      ? Math.ceil(priceUsd * (1 - streakDiscountPct / 100) * 100) / 100
      : priceUsd;

  return (
    <div className="p-4 sm:p-6 space-y-8">
      <div>
        <h1 className="text-3xl font-serif mb-2">Wallet</h1>
        <p className="text-muted-foreground">Manage your coins for video calls.</p>
      </div>

      {/* First purchase bonus banner */}
      {isFirstPurchase && (
        <div className="flex items-start gap-3 rounded-2xl bg-gradient-to-r from-orange-400/15 to-amber-400/15 border border-orange-400/30 p-4">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-orange-400 to-amber-500 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-bold text-sm">First Top-Up Bonus — 30% Extra Coins!</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Buy any coin pack today and receive an extra 30% coins on top of the listed amount — automatically applied at checkout.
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
            <p className="font-bold text-sm">{streakDiscountPct}% Streak Discount Active</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Your login streak earned you a discount! It applies automatically to your next coin purchase.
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
            <span className="text-6xl font-serif font-bold">{wallet?.balance || 0}</span>
            <span className="text-xl mb-2 font-medium">coins</span>
          </div>
          <p className="text-white/70 text-xs mt-2">≈ ${((wallet?.balance || 0) * 0.01).toFixed(2)} USD value</p>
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
              <p className="text-3xl font-serif font-bold" data-testid="text-random-cards">{profile?.randomCallCards ?? 0}</p>
              <p className="text-xs text-muted-foreground mt-1">Free 30s random calls. 1 free per day.</p>
            </CardContent>
          </Card>
          <Card className="border-none shadow-sm bg-card/50">
            <CardContent className="p-5">
              <Video className="w-7 h-7 text-violet-500 mb-2" />
              <p className="text-sm text-muted-foreground mb-1">Video Call Cards</p>
              <p className="text-3xl font-serif font-bold" data-testid="text-video-cards">{profile?.videoCallCards ?? 0}</p>
              <p className="text-xs text-muted-foreground mt-1">Bonus video tickets. Earn 3 on Day 7 streak.</p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Frozen wallet warning */}
      {wallet?.walletFrozen && (
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4">
          <Lock className="w-5 h-5 mt-0.5 text-destructive shrink-0" />
          <div>
            <p className="font-semibold text-destructive text-sm">Wallet Frozen</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Your wallet has been frozen due to chargeback activity. Coin purchases are
              disabled. Please contact support to resolve this.
            </p>
          </div>
        </div>
      )}

      {/* Packages */}
      <div>
        <h2 className="text-xl font-serif font-semibold mb-4">Buy Coins</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {packages?.map((pkg) => {
            const discounted = effectivePrice(pkg.priceUsd);
            const hasDiscount = discounted < pkg.priceUsd;
            return (
              <Card
                key={pkg.id}
                className={`relative overflow-hidden transition-all hover:shadow-md ${
                  pkg.popular ? "border-primary shadow-primary/10" : ""
                } ${wallet?.walletFrozen ? "opacity-50 pointer-events-none" : ""}`}
              >
                {pkg.popular && (
                  <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-[10px] font-bold px-3 py-1 rounded-bl-lg uppercase tracking-wider">
                    Popular
                  </div>
                )}
                <CardContent className="p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="font-bold text-2xl">{pkg.coins}</h3>
                      <p className="text-sm text-muted-foreground">Coins</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {pkg.bonusCoins > 0 && (
                        <span className="bg-accent/10 text-accent px-2 py-1 rounded text-xs font-bold">
                          +{pkg.bonusCoins} Bonus
                        </span>
                      )}
                      {isFirstPurchase && (
                        <span className="bg-orange-400/10 text-orange-500 px-2 py-1 rounded text-xs font-bold">
                          +30% First Bonus
                        </span>
                      )}
                    </div>
                  </div>
                  <Button
                    className="w-full rounded-full"
                    variant={pkg.popular ? "default" : "outline"}
                    onClick={() => handlePurchase(pkg.id)}
                    disabled={processingId === pkg.id || !!wallet?.walletFrozen}
                  >
                    {processingId === pkg.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : wallet?.walletFrozen ? (
                      <><Lock className="w-3 h-3 mr-1" /> Frozen</>
                    ) : hasDiscount ? (
                      <span className="flex items-center gap-1.5">
                        <span className="line-through text-xs opacity-60">${pkg.priceUsd.toFixed(2)}</span>
                        <span>${discounted.toFixed(2)}</span>
                      </span>
                    ) : (
                      `$${pkg.priceUsd.toFixed(2)}`
                    )}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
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
                      <p className="text-xs text-muted-foreground">{format(new Date(tx.createdAt), 'MMM d, yyyy h:mm a')}</p>
                    </div>
                    <span className={`font-bold ${tx.type === 'credit' || tx.type === 'purchase' ? 'text-green-500' : 'text-foreground'}`}>
                      {tx.type === 'credit' || tx.type === 'purchase' ? '+' : '-'}{tx.amount}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-muted-foreground">
                No transactions yet
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
