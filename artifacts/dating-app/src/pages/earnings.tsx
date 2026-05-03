import { useAuth } from "@/lib/auth-context";
import {
  useGetEarningsSummary,
  useRequestWithdrawal,
  useGetKycStatus,
  useSubmitKyc,
  useGetMyProfile,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import {
  Flame,
  IndianRupee,
  Clock,
  Video,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
  CalendarClock,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

const STATUS_LABEL: Record<string, string> = {
  pending:    "Pending",
  processing: "Processing",
  completed:  "Paid",
  rejected:   "Rejected",
};

const STATUS_STYLE: Record<string, string> = {
  completed:  "bg-green-500/10 text-green-600",
  pending:    "bg-yellow-500/10 text-yellow-600",
  processing: "bg-blue-500/10 text-blue-600",
  rejected:   "bg-destructive/10 text-destructive",
};

function formatCountdown(until: Date): string {
  const ms = Math.max(0, until.getTime() - Date.now());
  const totalHours = Math.ceil(ms / (1000 * 60 * 60));
  if (totalHours < 24) return `${totalHours}h`;
  const days = Math.ceil(totalHours / 24);
  return `${days} day${days !== 1 ? "s" : ""}`;
}

export default function Earnings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [withdrawDialogOpen, setWithdrawDialogOpen] = useState(false);
  const [kycDialogOpen, setKycDialogOpen] = useState(false);
  const [kycForm, setKycForm] = useState({
    fullName:          "",
    countryCode:       "",
    bankAccountNumber: "",
    payoutInfo:        "",
    payoutEmail:       "",
  });

  const { data: summary, isLoading, refetch } = useGetEarningsSummary(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const { data: kyc, refetch: refetchKyc } = useGetKycStatus(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const requestWithdrawal = useRequestWithdrawal();
  const submitKyc         = useSubmitKyc();

  const { data: profile } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );
  const acceptGuestCalls = profile?.acceptGuestCalls ?? true;

  const rate     = (summary as any)?.coinToInrRate ?? 0.50;
  const minCoins = summary?.minimumCoinsRequired ?? 500;
  const minInr   = (minCoins * rate).toFixed(2);

  const kycVerified       = !!summary?.kycVerified;
  const hasPendingRequest = (summary?.pendingWithdrawal ?? 0) > 0;

  const withdrawalCooldownUntil: Date | null = (() => {
    const raw = (summary as unknown as Record<string, unknown>)?.withdrawalCooldownUntil;
    if (!raw || typeof raw !== "string") return null;
    const d = new Date(raw);
    return d > new Date() ? d : null;
  })();

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !summary) return;

    const coins = parseInt(withdrawalAmount, 10);
    if (isNaN(coins) || coins <= 0) {
      toast({ title: "Enter a valid coin amount", variant: "destructive" });
      return;
    }
    if (coins < minCoins) {
      toast({ title: `Minimum ${minCoins} coins (₹${minInr}) required`, variant: "destructive" });
      return;
    }
    if (coins > summary.availableCoins) {
      toast({ title: "Insufficient balance", variant: "destructive" });
      return;
    }

    try {
      await requestWithdrawal.mutateAsync({ data: { firebaseUid: user.uid, coins } });
      toast({
        title: "Withdrawal requested",
        description: "Your request is pending admin approval. Coins will be deducted only when approved.",
      });
      setWithdrawDialogOpen(false);
      setWithdrawalAmount("");
      refetch();
    } catch (error: unknown) {
      const e = error as { response?: { data?: { error?: string } }; message?: string };
      const msg = e?.response?.data?.error || e?.message || "Failed to request withdrawal";
      toast({ title: msg, variant: "destructive" });
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const hasPayoutEmail = !!kycForm.payoutEmail.trim();
    const hasBankWire    = !!(kycForm.bankAccountNumber.trim() && kycForm.payoutInfo.trim());

    if (!hasPayoutEmail && !hasBankWire) {
      toast({
        title:       "Payout method required",
        description: "Please provide a payout email OR bank account + SWIFT/BIC code.",
        variant:     "destructive",
      });
      return;
    }

    try {
      await submitKyc.mutateAsync({
        data: {
          firebaseUid:       user.uid,
          fullName:          kycForm.fullName,
          countryCode:       kycForm.countryCode,
          bankAccountNumber: kycForm.bankAccountNumber || null,
          payoutInfo:        kycForm.payoutInfo || null,
          payoutEmail:       kycForm.payoutEmail || null,
        },
      });
      toast({ title: "KYC submitted", description: "We'll review your details and notify you once verified." });
      setKycDialogOpen(false);
      refetchKyc();
      refetch();
    } catch (error: unknown) {
      const e = error as { response?: { data?: { error?: string } }; message?: string };
      const msg = e?.response?.data?.error || e?.message || "Failed to submit KYC";
      toast({ title: msg, variant: "destructive" });
    }
  };

  const openKycDialog = () => {
    if (kyc?.submitted) {
      setKycForm({
        fullName:          kyc.fullName          ?? "",
        countryCode:       (kyc as any).countryCode       ?? "",
        bankAccountNumber: kyc.bankAccountNumber ?? "",
        payoutInfo:        (kyc as any).payoutInfo        ?? "",
        payoutEmail:       (kyc as any).payoutEmail       ?? "",
      });
    }
    setKycDialogOpen(true);
  };

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="w-full h-40 rounded-3xl" />
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-32 rounded-3xl" />
          <Skeleton className="h-32 rounded-3xl" />
        </div>
      </div>
    );
  }

  const kycStatus  = summary?.kycStatus ?? null;
  const kycCanEdit = !kycStatus || kycStatus === "rejected";

  let kycBanner: React.ReactNode = null;
  if (kycStatus === "verified") {
    kycBanner = (
      <Card className="border-green-500/30 bg-green-500/5">
        <CardContent className="p-4 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-green-600" />
          <div className="flex-1">
            <p className="font-medium text-sm">KYC Verified</p>
            <p className="text-xs text-muted-foreground">Your payout details are verified. You can request withdrawals.</p>
          </div>
        </CardContent>
      </Card>
    );
  } else if (kycStatus === "pending") {
    kycBanner = (
      <Card className="border-yellow-500/30 bg-yellow-500/5">
        <CardContent className="p-4 flex items-center gap-3">
          <ShieldQuestion className="w-5 h-5 text-yellow-600" />
          <div className="flex-1">
            <p className="font-medium text-sm">KYC Under Review</p>
            <p className="text-xs text-muted-foreground">Our team is reviewing your KYC. Withdrawals unlock once approved.</p>
          </div>
        </CardContent>
      </Card>
    );
  } else if (kycStatus === "rejected") {
    kycBanner = (
      <Card className="border-destructive/40 bg-destructive/5">
        <CardContent className="p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-destructive mt-0.5" />
          <div className="flex-1">
            <p className="font-medium text-sm">KYC Rejected</p>
            <p className="text-xs text-muted-foreground mb-3">
              {kyc?.rejectionReason || "Please review your details and resubmit."}
            </p>
            <Button size="sm" variant="outline" onClick={openKycDialog}>Resubmit KYC</Button>
          </div>
        </CardContent>
      </Card>
    );
  } else {
    kycBanner = (
      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-primary mt-0.5" />
          <div className="flex-1">
            <p className="font-medium text-sm">Complete KYC to withdraw</p>
            <p className="text-xs text-muted-foreground mb-3">
              We need to verify your identity and payout details before you can receive payouts.
            </p>
            <Button size="sm" onClick={openKycDialog}>Submit KYC</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const withdrawDisabledReason = !kycVerified
    ? "Complete KYC verification to enable withdrawals."
    : hasPendingRequest
    ? "You already have a withdrawal request pending approval."
    : withdrawalCooldownUntil
    ? `One withdrawal per 7 days. Available in ${formatCountdown(withdrawalCooldownUntil)}.`
    : (summary?.availableCoins ?? 0) < minCoins
    ? `Minimum ${minCoins} coins (₹${minInr}) required.`
    : null;

  return (
    <div className="p-4 sm:p-6 space-y-6 pb-24">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-serif mb-2">Earnings</h1>
          <p className="text-muted-foreground">Track your income from video calls.</p>
        </div>
        <div className={`mt-1 shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${acceptGuestCalls ? "bg-green-500/10 text-green-600" : "bg-muted text-muted-foreground"}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${acceptGuestCalls ? "bg-green-500" : "bg-muted-foreground"}`} />
          Guest calls: {acceptGuestCalls ? "On" : "Off"}
        </div>
      </div>

      {kycBanner}

      {/* 7-day cooldown banner */}
      {withdrawalCooldownUntil && kycVerified && !hasPendingRequest && (
        <Card className="border-blue-500/30 bg-blue-500/5">
          <CardContent className="p-4 flex items-center gap-3">
            <CalendarClock className="w-5 h-5 text-blue-600 shrink-0" />
            <div>
              <p className="font-medium text-sm">Next withdrawal available in {formatCountdown(withdrawalCooldownUntil)}</p>
              <p className="text-xs text-muted-foreground">
                You can request one withdrawal every 7 days. Available on{" "}
                {format(withdrawalCooldownUntil, "MMM d, yyyy")}.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Balance card */}
      <Card className="bg-gradient-to-br from-accent to-primary text-white border-none shadow-lg overflow-hidden relative">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Flame className="w-32 h-32" />
        </div>
        <CardContent className="p-8 relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="text-white/80 text-sm font-medium mb-1 uppercase tracking-wider">
              Available to Withdraw
            </p>
            <div className="flex items-end gap-3">
              <span className="text-6xl font-serif font-bold">{summary?.availableCoins || 0}</span>
              <span className="text-xl mb-2 font-medium">coins</span>
            </div>
            <p className="text-white/70 text-sm mt-2 flex items-center gap-1">
              <IndianRupee className="w-3.5 h-3.5" /> ≈ ₹{((summary?.availableCoins || 0) * rate).toFixed(2)}
            </p>
            <p className="text-white/70 text-xs mt-1">
              Minimum withdrawal: {minCoins} coins (~₹{minInr})
              {!summary?.firstWithdrawalCompleted ? " for your first payout" : ""}
            </p>
          </div>

          <Dialog
            open={withdrawDialogOpen}
            onOpenChange={(open) => {
              if (open && withdrawDisabledReason) {
                toast({ title: withdrawDisabledReason, variant: "destructive" });
                return;
              }
              setWithdrawDialogOpen(open);
            }}
          >
            <DialogTrigger asChild>
              <Button
                className="rounded-full bg-white text-primary hover:bg-white/90 border-0 h-12 px-8 font-bold shadow-lg disabled:opacity-60"
                disabled={!!withdrawDisabledReason}
              >
                Withdraw Funds
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Request Withdrawal</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleWithdraw} className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label>Coins to withdraw (Max: {summary?.availableCoins})</Label>
                  <Input
                    type="number"
                    value={withdrawalAmount}
                    onChange={(e) => setWithdrawalAmount(e.target.value)}
                    placeholder={`Min. ${minCoins}`}
                    min={minCoins}
                    max={summary?.availableCoins}
                  />
                  <p className="text-xs text-muted-foreground">
                    Rate: 1 coin = ₹{rate.toFixed(2)}. Minimum: {minCoins} coins (~₹{minInr}).
                  </p>
                </div>
                <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                  Payout will be sent via your registered payout account from KYC.
                  Coins are deducted from your balance only after the request is approved.
                </div>
                <Button type="submit" className="w-full rounded-full" disabled={requestWithdrawal.isPending}>
                  {requestWithdrawal.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Submit Request
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="border-none shadow-sm bg-card/50">
          <CardContent className="p-6">
            <Video className="w-8 h-8 text-primary mb-3 opacity-80" />
            <p className="text-sm text-muted-foreground mb-1">Total Calls</p>
            <p className="text-3xl font-serif font-bold">{summary?.totalCalls || 0}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm bg-card/50">
          <CardContent className="p-6">
            <Clock className="w-8 h-8 text-accent mb-3 opacity-80" />
            <p className="text-sm text-muted-foreground mb-1">Total Minutes</p>
            <p className="text-3xl font-serif font-bold">{summary?.totalCallMinutes || 0}</p>
          </CardContent>
        </Card>
      </div>

      {/* Withdrawal History */}
      <div>
        <h2 className="text-xl font-serif font-semibold mb-4">Withdrawal History</h2>
        <Card className="border-none shadow-sm bg-card/50">
          <CardContent className="p-0">
            {summary?.withdrawalHistory && summary.withdrawalHistory.length > 0 ? (
              <div className="divide-y divide-border">
                {summary.withdrawalHistory.map((req) => (
                  <div key={req.id} className="flex items-center justify-between p-4">
                    <div>
                      <p className="font-medium">
                        {req.coins} coins&nbsp;
                        <span className="text-muted-foreground font-normal">(₹{(req as any).amountInr?.toFixed(2) ?? "—"})</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(req.createdAt), "MMM d, yyyy")}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        STATUS_STYLE[req.status] ?? "bg-muted text-muted-foreground"
                      }`}
                    >
                      {STATUS_LABEL[req.status] ?? req.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-muted-foreground">No withdrawals yet</div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* KYC Dialog */}
      <Dialog open={kycDialogOpen} onOpenChange={setKycDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{kyc?.submitted ? "Update KYC Details" : "Submit KYC"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmitKyc} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Full Legal Name</Label>
              <Input
                value={kycForm.fullName}
                onChange={(e) => setKycForm({ ...kycForm, fullName: e.target.value })}
                placeholder="e.g. Jane Smith"
                required
                disabled={!kycCanEdit}
              />
            </div>
            <div className="space-y-2">
              <Label>Country</Label>
              <Input
                value={kycForm.countryCode}
                onChange={(e) => setKycForm({ ...kycForm, countryCode: e.target.value })}
                placeholder="e.g. United States, Philippines, India…"
                required
                disabled={!kycCanEdit}
              />
            </div>

            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide pt-1">
              Payout Method — provide at least one
            </p>

            <div className="space-y-2">
              <Label>Payout Email</Label>
              <Input
                value={kycForm.payoutEmail}
                onChange={(e) => setKycForm({ ...kycForm, payoutEmail: e.target.value })}
                placeholder="your-payout@email.com"
                type="email"
                disabled={!kycCanEdit}
              />
            </div>

            <p className="text-xs text-center text-muted-foreground">— or bank wire —</p>

            <div className="space-y-2">
              <Label>Bank Account Number / IBAN</Label>
              <Input
                value={kycForm.bankAccountNumber}
                onChange={(e) => setKycForm({ ...kycForm, bankAccountNumber: e.target.value })}
                placeholder="Account number or IBAN"
                disabled={!kycCanEdit}
              />
            </div>
            <div className="space-y-2">
              <Label>SWIFT / BIC Code</Label>
              <Input
                value={kycForm.payoutInfo}
                onChange={(e) => setKycForm({ ...kycForm, payoutInfo: e.target.value.toUpperCase() })}
                placeholder="e.g. CHASUS33"
                disabled={!kycCanEdit}
              />
            </div>

            {kycCanEdit ? (
              <Button type="submit" className="w-full rounded-full" disabled={submitKyc.isPending}>
                {submitKyc.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                {kyc?.status === "rejected" ? "Resubmit KYC" : "Submit KYC"}
              </Button>
            ) : (
              <p className="text-xs text-center text-muted-foreground">
                Your KYC is currently {kycStatus}. You can resubmit only if it is rejected.
              </p>
            )}
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
