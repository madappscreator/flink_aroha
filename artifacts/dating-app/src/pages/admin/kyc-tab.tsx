import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button }   from "@/components/ui/button";
import { Badge }    from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Loader2, RefreshCw, CheckCircle, XCircle, ChevronDown, ChevronUp,
  User, Landmark, AlertCircle, ShieldCheck, Building2, MapPin,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format }   from "date-fns";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

// ── Types ──────────────────────────────────────────────────────────────────────
interface KycSubmission {
  id:                 string;
  userId:             string;
  legalName:          string;
  panMasked:          string;
  dob:                string;
  bankAccountMasked:  string;
  bankIfsc:           string;
  bankName:           string | null;
  bankBranch:         string | null;
  bankCity:           string | null;
  accountType:        string;
  status:             string;
  rejectionReason:    string | null;
  submittedAt:        string;
  reviewedAt:         string | null;
  reviewedBy:         string | null;
  displayName:        string | null;
  email:              string | null;
}

async function fetchSubmissions(adminUid: string): Promise<KycSubmission[]> {
  const res = await fetch(`${BASE}/api/admin/kyc-submissions?adminUid=${encodeURIComponent(adminUid)}`);
  if (!res.ok) throw new Error("Failed to fetch KYC submissions");
  return res.json() as Promise<KycSubmission[]>;
}

// ── Style maps ────────────────────────────────────────────────────────────────
const STATUS_STYLE: Record<string, string> = {
  pending:           "text-yellow-600 border-yellow-500/30",
  bank_verification: "text-blue-600  border-blue-500/30",
  verified:          "text-green-600 border-green-600/30",
  rejected:          "text-destructive border-destructive/30",
  resubmitted:       "text-purple-600 border-purple-500/30",
};

const STATUS_LABEL: Record<string, string> = {
  pending:           "Pending Review",
  bank_verification: "Bank Verification",
  verified:          "Verified",
  rejected:          "Rejected",
  resubmitted:       "Resubmitted",
};

// ── Single row component ──────────────────────────────────────────────────────
function SubmissionRow({
  sub,
  adminUid,
  onApprove,
  onReject,
}: {
  sub:      KycSubmission;
  adminUid: string;
  onApprove:(id: string) => void;
  onReject: (sub: KycSubmission) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const canAct = sub.status === "pending" || sub.status === "bank_verification" || sub.status === "resubmitted";

  return (
    <div className="border border-border rounded-xl overflow-hidden">
      {/* Header row */}
      <button
        className="w-full flex items-center gap-4 px-4 py-3 hover:bg-muted/30 transition-colors text-left"
        onClick={() => setExpanded((e) => !e)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm">{sub.displayName || sub.legalName || "—"}</span>
            {sub.email && <span className="text-xs text-muted-foreground truncate">{sub.email}</span>}
          </div>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <Badge variant="outline" className={`text-[10px] h-5 ${STATUS_STYLE[sub.status] ?? ""}`}>
              {STATUS_LABEL[sub.status] ?? sub.status}
            </Badge>
            <span className="text-[10px] text-muted-foreground">
              {format(new Date(sub.submittedAt), "MMM d, yyyy")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canAct && (
            <>
              <Button
                variant="ghost" size="sm"
                className="h-7 px-2 text-xs gap-1 text-green-600 hover:bg-green-600/10"
                onClick={(e) => { e.stopPropagation(); onApprove(sub.id); }}
              >
                <CheckCircle className="w-3 h-3" /> Approve
              </Button>
              <Button
                variant="ghost" size="sm"
                className="h-7 px-2 text-xs gap-1 text-destructive hover:bg-destructive/10"
                onClick={(e) => { e.stopPropagation(); onReject(sub); }}
              >
                <XCircle className="w-3 h-3" /> Reject
              </Button>
            </>
          )}
          {expanded
            ? <ChevronUp  className="w-4 h-4 text-muted-foreground" />
            : <ChevronDown className="w-4 h-4 text-muted-foreground" />
          }
        </div>
      </button>

      {/* Expanded details */}
      {expanded && (
        <div className="border-t border-border bg-muted/10 px-4 py-4 space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

            {/* Personal */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Personal Info
              </p>
              <p><span className="text-muted-foreground">Legal Name:</span> {sub.legalName}</p>
              <p><span className="text-muted-foreground">PAN:</span> <span className="font-mono">{sub.panMasked}</span></p>
              <p><span className="text-muted-foreground">DOB:</span> {sub.dob ? format(new Date(sub.dob), "dd MMM yyyy") : "—"}</p>
            </div>

            {/* Bank */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5" /> Bank Details
              </p>
              <p>
                <span className="text-muted-foreground">Account:</span>{" "}
                <span className="font-mono">{sub.bankAccountMasked}</span>
              </p>
              <p><span className="text-muted-foreground">IFSC:</span> <span className="font-mono">{sub.bankIfsc}</span></p>
              {sub.bankName && (
                <p className="flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-muted-foreground" />
                  {sub.bankName}
                  {sub.bankBranch && <span className="text-muted-foreground">— {sub.bankBranch}</span>}
                </p>
              )}
              {sub.bankCity && (
                <p className="flex items-center gap-1 text-muted-foreground text-xs">
                  <MapPin className="w-3 h-3" /> {sub.bankCity}
                </p>
              )}
              <p><span className="text-muted-foreground">Type:</span> <span className="capitalize">{sub.accountType}</span></p>
            </div>
          </div>

          {sub.rejectionReason && (
            <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-3 text-xs text-destructive">
              <strong>Rejection reason:</strong> {sub.rejectionReason}
            </div>
          )}

          {sub.reviewedAt && sub.reviewedBy && (
            <p className="text-[11px] text-muted-foreground">
              Reviewed {format(new Date(sub.reviewedAt), "dd MMM yyyy, HH:mm")} by{" "}
              {sub.reviewedBy === "system" ? "System (auto)" : sub.reviewedBy}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// Main KycTab component
// ══════════════════════════════════════════════════════════════════════════════
export default function KycTab({ adminUid }: { adminUid: string }) {
  const { toast } = useToast();
  const qc        = useQueryClient();
  const [filter,       setFilter]       = useState("all");
  const [rejectTarget, setRejectTarget] = useState<KycSubmission | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const { data: list = [], isLoading, refetch } = useQuery({
    queryKey:  ["admin-kyc-submissions"],
    queryFn:   () => fetchSubmissions(adminUid),
    staleTime: 30_000,
  });

  const approveMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${BASE}/api/admin/kyc-submissions/${encodeURIComponent(id)}/approve`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUid }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({})) as Record<string, string>;
        throw new Error(b.error ?? "Failed");
      }
    },
    onSuccess: () => {
      toast({ title: "KYC Approved" });
      qc.invalidateQueries({ queryKey: ["admin-kyc-submissions"] });
    },
    onError: (e: Error) => toast({ title: e.message, variant: "destructive" }),
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const res = await fetch(`${BASE}/api/admin/kyc-submissions/${encodeURIComponent(id)}/reject`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUid, reason }),
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({})) as Record<string, string>;
        throw new Error(b.error ?? "Failed");
      }
    },
    onSuccess: () => {
      toast({ title: "KYC Rejected" });
      setRejectTarget(null);
      setRejectReason("");
      qc.invalidateQueries({ queryKey: ["admin-kyc-submissions"] });
    },
    onError: (e: Error) => toast({ title: e.message, variant: "destructive" }),
  });

  const FILTERS   = ["all", "pending", "bank_verification", "verified", "rejected"];
  const displayed = filter === "all" ? list : list.filter((s) => s.status === filter);
  const pendingCnt = list.filter((s) => s.status === "pending" || s.status === "bank_verification" || s.status === "resubmitted").length;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex items-center gap-3 flex-wrap">
        <h2 className="font-semibold">KYC Submissions</h2>
        {pendingCnt > 0 && (
          <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/30 border">
            {pendingCnt} pending
          </Badge>
        )}
        <div className="flex gap-1 ml-auto flex-wrap">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`text-xs px-3 py-1 rounded-full border transition-colors
                ${filter === f
                  ? "bg-primary text-primary-foreground border-primary"
                  : "border-border text-muted-foreground hover:bg-muted/50"}`}
            >
              {f === "all" ? "All" : (STATUS_LABEL[f] ?? f)}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      {/* Info banner */}
      <div className="rounded-lg border border-green-500/30 bg-green-500/5 p-3 text-xs text-green-700 flex items-start gap-2">
        <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
        <div>
          <p className="font-semibold">Postgres-native KYC</p>
          <p className="text-green-700/80 mt-0.5">
            Submissions below use the v3 system — encrypted PAN + bank account stored directly in Postgres.
            No Supabase or paid verification API required.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : displayed.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground flex flex-col items-center gap-2">
          <AlertCircle className="w-6 h-6 text-muted-foreground/50" />
          <p>No KYC submissions{filter !== "all" ? ` with status "${filter}"` : ""}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {displayed.map((sub) => (
            <SubmissionRow
              key={sub.id}
              sub={sub}
              adminUid={adminUid}
              onApprove={(id) => approveMutation.mutate(id)}
              onReject={(s) => { setRejectTarget(s); setRejectReason(""); }}
            />
          ))}
        </div>
      )}

      {/* Reject dialog */}
      <Dialog open={!!rejectTarget} onOpenChange={(o) => { if (!o) setRejectTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Reject KYC — {rejectTarget?.displayName || rejectTarget?.legalName}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            The reason will be shown to the host so they can correct and resubmit.
          </p>
          <Textarea
            placeholder="e.g. PAN details do not match. Please resubmit with your correct PAN number."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="min-h-[100px]"
          />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!rejectReason.trim() || rejectMutation.isPending}
              onClick={() =>
                rejectTarget && rejectMutation.mutate({ id: rejectTarget.id, reason: rejectReason })
              }
            >
              {rejectMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Reject KYC
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
