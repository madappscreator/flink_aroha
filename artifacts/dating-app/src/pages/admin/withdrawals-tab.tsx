import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, RefreshCw, CheckCircle, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface AdminWithdrawal {
  id:              string;
  firebaseUid:     string;
  displayName:     string | null;
  gender:          string | null;
  coins:           number;
  amountUsd:       string;
  status:          string;
  rejectionReason: string | null;
  createdAt:       string;
  fullName:        string | null;
  bankAccount:     string | null;
  payoutInfo:      string | null;
  payoutEmail:     string | null;
  countryCode:     string | null;
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

async function fetchWithdrawals(adminUid: string): Promise<AdminWithdrawal[]> {
  const res = await fetch(`${BASE}/api/admin/withdrawals?adminUid=${encodeURIComponent(adminUid)}`);
  if (!res.ok) throw new Error("Failed to fetch withdrawals");
  return res.json();
}

const STATUS_STYLE: Record<string, string> = {
  pending:    "text-yellow-600 border-yellow-600/30",
  processing: "text-blue-500 border-blue-500/30",
  completed:  "text-green-600 border-green-600/30",
  rejected:   "text-destructive border-destructive/30",
};

export default function WithdrawalsTab({ adminUid }: { adminUid: string }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [rejectTarget, setRejectTarget] = useState<AdminWithdrawal | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const { data: withdrawals = [], isLoading, refetch } = useQuery({
    queryKey:  ["admin-withdrawals"],
    queryFn:   () => fetchWithdrawals(adminUid),
    staleTime: 30_000,
  });

  const approveMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${BASE}/api/admin/withdrawals/${id}/approve`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUid }),
      });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => { toast({ title: "Approved" }); qc.invalidateQueries({ queryKey: ["admin-withdrawals"] }); },
    onError:   () => toast({ title: "Action failed", variant: "destructive" }),
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const res = await fetch(`${BASE}/api/admin/withdrawals/${id}/reject`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUid, reason }),
      });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => {
      toast({ title: "Rejected" });
      setRejectTarget(null);
      setRejectReason("");
      qc.invalidateQueries({ queryKey: ["admin-withdrawals"] });
    },
    onError: () => toast({ title: "Action failed", variant: "destructive" }),
  });

  const pending = withdrawals.filter((w) => w.status === "pending");
  const others  = withdrawals.filter((w) => w.status !== "pending");

  const renderRow = (w: AdminWithdrawal, i: number) => (
    <tr key={w.id} className={`border-b border-border last:border-0 ${i % 2 === 0 ? "" : "bg-muted/20"}`}>
      <td className="px-4 py-3">
        <div className="font-medium text-sm">{w.displayName || "—"}</div>
        <div className="text-xs text-muted-foreground">{w.firebaseUid.slice(0, 8)}…</div>
      </td>
      <td className="px-4 py-3 text-right font-mono text-sm">{w.coins.toLocaleString()}</td>
      <td className="px-4 py-3 text-right font-mono text-sm">₹{parseFloat(w.amountUsd).toFixed(2)}</td>
      <td className="px-4 py-3 text-xs text-muted-foreground">
        <div className="font-medium">{w.fullName || "—"}</div>
        {w.payoutEmail && <div>Payout: {w.payoutEmail}</div>}
        {w.bankAccount && <div>Bank: {w.bankAccount}</div>}
        {w.payoutInfo  && <div>Bank/UPI: {w.payoutInfo}</div>}
        {w.countryCode && <div className="text-muted-foreground/70">{w.countryCode}</div>}
      </td>
      <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(w.createdAt).toLocaleDateString()}</td>
      <td className="px-4 py-3">
        <Badge variant="outline" className={`text-xs capitalize ${STATUS_STYLE[w.status] || ""}`}>
          {w.status}
        </Badge>
        {w.rejectionReason && (
          <div className="text-xs text-muted-foreground mt-0.5 max-w-[120px] truncate" title={w.rejectionReason}>
            {w.rejectionReason}
          </div>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex justify-end gap-1.5">
          {w.status === "pending" && (
            <>
              <Button
                variant="ghost" size="sm"
                className="h-7 px-2 text-xs gap-1 text-green-600 hover:bg-green-600/10"
                disabled={approveMutation.isPending}
                onClick={() => approveMutation.mutate(w.id)}
              >
                <CheckCircle className="w-3 h-3" /> Approve
              </Button>
              <Button
                variant="ghost" size="sm"
                className="h-7 px-2 text-xs gap-1 text-destructive hover:bg-destructive/10"
                onClick={() => { setRejectTarget(w); setRejectReason(""); }}
              >
                <XCircle className="w-3 h-3" /> Reject
              </Button>
            </>
          )}
        </div>
      </td>
    </tr>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <h2 className="font-semibold">Withdrawal Requests</h2>
        <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/30 border">{pending.length} pending</Badge>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="ml-auto gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          {pending.length > 0 && (
            <div className="rounded-lg border border-yellow-500/30 overflow-hidden">
              <div className="bg-yellow-500/5 px-4 py-2 text-xs font-semibold text-yellow-600 border-b border-yellow-500/20">
                Pending — awaiting action
              </div>
              <table className="w-full text-sm"><TableHead /><tbody>{pending.map(renderRow)}</tbody></table>
            </div>
          )}
          {others.length > 0 && (
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="bg-muted/30 px-4 py-2 text-xs font-semibold text-muted-foreground border-b border-border">
                Previous requests
              </div>
              <table className="w-full text-sm"><TableHead /><tbody>{others.map(renderRow)}</tbody></table>
            </div>
          )}
          {withdrawals.length === 0 && (
            <div className="text-center py-16 text-muted-foreground">No withdrawal requests</div>
          )}
        </>
      )}

      {/* Reject dialog */}
      <Dialog open={!!rejectTarget} onOpenChange={(o) => { if (!o) setRejectTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject withdrawal</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Rejecting ₹{rejectTarget ? parseFloat(rejectTarget.amountUsd).toFixed(2) : ""} request
            from <strong>{rejectTarget?.displayName}</strong>.
          </p>
          <Textarea
            placeholder="Reason for rejection…"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="min-h-[80px]"
          />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!rejectReason.trim() || rejectMutation.isPending}
              onClick={() => rejectTarget && rejectMutation.mutate({ id: rejectTarget.id, reason: rejectReason })}
            >
              {rejectMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TableHead() {
  return (
    <thead className="bg-muted/40 border-b border-border">
      <tr>
        <th className="text-left px-4 py-3 font-medium text-muted-foreground text-sm">User</th>
        <th className="text-right px-4 py-3 font-medium text-muted-foreground text-sm">Coins</th>
        <th className="text-right px-4 py-3 font-medium text-muted-foreground text-sm">Amount (INR)</th>
        <th className="text-left px-4 py-3 font-medium text-muted-foreground text-sm">Payout Details</th>
        <th className="text-left px-4 py-3 font-medium text-muted-foreground text-sm">Date</th>
        <th className="text-left px-4 py-3 font-medium text-muted-foreground text-sm">Status</th>
        <th className="text-right px-4 py-3 font-medium text-muted-foreground text-sm">Actions</th>
      </tr>
    </thead>
  );
}
