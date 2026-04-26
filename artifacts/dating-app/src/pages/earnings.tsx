import { useAuth } from "@/lib/auth-context";
import { useGetEarningsSummary, useRequestWithdrawal } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { Flame, IndianRupee, Clock, Video, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

export default function Earnings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [withdrawalAmount, setWithdrawalAmount] = useState("");
  const [upiId, setUpiId] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const { data: summary, isLoading, refetch } = useGetEarningsSummary(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const requestWithdrawal = useRequestWithdrawal();

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !summary) return;
    
    const coins = parseInt(withdrawalAmount);
    if (isNaN(coins) || coins <= 0) {
      toast({ title: "Invalid amount", variant: "destructive" });
      return;
    }
    if (coins > summary.availableCoins) {
      toast({ title: "Insufficient balance", variant: "destructive" });
      return;
    }

    try {
      await requestWithdrawal.mutateAsync({
        data: {
          firebaseUid: user.uid,
          coins,
          upiId
        }
      });
      toast({ title: "Withdrawal requested successfully!" });
      setIsDialogOpen(false);
      setWithdrawalAmount("");
      setUpiId("");
      refetch();
    } catch (error) {
      toast({ title: "Failed to request withdrawal", variant: "destructive" });
    }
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

  return (
    <div className="p-4 sm:p-6 space-y-8">
      <div>
        <h1 className="text-3xl font-serif mb-2">Earnings</h1>
        <p className="text-muted-foreground">Track your income from video calls.</p>
      </div>

      <Card className="bg-gradient-to-br from-accent to-primary text-white border-none shadow-lg overflow-hidden relative">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Flame className="w-32 h-32" />
        </div>
        <CardContent className="p-8 relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <p className="text-white/80 text-sm font-medium mb-1 uppercase tracking-wider">Available to Withdraw</p>
            <div className="flex items-end gap-3">
              <span className="text-6xl font-serif font-bold">{summary?.availableCoins || 0}</span>
              <span className="text-xl mb-2 font-medium">coins</span>
            </div>
            <p className="text-white/70 text-sm mt-2 flex items-center gap-1">
              <IndianRupee className="w-3.5 h-3.5" /> ≈ {((summary?.availableCoins || 0) * 0.78).toFixed(2)} INR
            </p>
          </div>

          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="rounded-full bg-white text-primary hover:bg-white/90 border-0 h-12 px-8 font-bold shadow-lg">
                Withdraw Funds
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Request Withdrawal</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleWithdraw} className="space-y-6 mt-4">
                <div className="space-y-2">
                  <Label>Coins to withdraw (Max: {summary?.availableCoins})</Label>
                  <Input 
                    type="number" 
                    value={withdrawalAmount}
                    onChange={(e) => setWithdrawalAmount(e.target.value)}
                    placeholder="e.g. 1000"
                    max={summary?.availableCoins}
                  />
                  <p className="text-xs text-muted-foreground">Conversion rate: 1 coin = ₹0.78. Payout threshold: 50,000 coins (≈ ₹39,000).</p>
                </div>
                <div className="space-y-2">
                  <Label>UPI ID</Label>
                  <Input 
                    type="text" 
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="user@upi"
                  />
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

      <div>
        <h2 className="text-xl font-serif font-semibold mb-4">Withdrawal History</h2>
        <Card className="border-none shadow-sm bg-card/50">
          <CardContent className="p-0">
            {summary?.withdrawalHistory && summary.withdrawalHistory.length > 0 ? (
              <div className="divide-y divide-border">
                {summary.withdrawalHistory.map((req) => (
                  <div key={req.id} className="flex items-center justify-between p-4">
                    <div>
                      <p className="font-medium">{req.coins} coins (₹{req.amountInr})</p>
                      <p className="text-xs text-muted-foreground">{format(new Date(req.createdAt), 'MMM d, yyyy')}</p>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className={`text-xs font-bold px-2 py-1 rounded-full ${
                        req.status === 'completed' ? 'bg-green-500/10 text-green-500' :
                        req.status === 'pending' ? 'bg-yellow-500/10 text-yellow-600' :
                        'bg-muted text-muted-foreground'
                      }`}>
                        {req.status.toUpperCase()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-muted-foreground">
                No withdrawals yet
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
