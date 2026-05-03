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
  ExternalLink, User, MapPin, Landmark, FileImage, AlertCircle,
  ShieldCheck, Bot, ClipboardCheck,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format }   from "date-fns";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

interface KycProfile {
  firebase_uid:           string;
  full_name:              string;
  pan_number:             string;
  pan_masked:             string | null;
  pan_name_from_api:      string | null;
  pan_match_score:        number | null;
  pan_verified:           boolean;
  pan_verify_provider:    string | null;
  pan_verify_error:       string | null;
  dob:                    string;
  address_line1:          string;
  address_line2:          string;
  city:                   string;
  state:                  string;
  pincode:                string;
  status:                 string;
  auto_verified:          boolean;
  rejection_reason:       string | null;
  submitted_at:           string;
  reviewed_at:            string | null;
  reviewed_by:            string | null;
  // joined
  display_name:           string | null;
  email:                  string | null;
  account_number:         string | null;
  account_number_masked:  string | null;
  ifsc_code:              string | null;
  bank_name:              string | null;
  bank_name_from_api:     string | null;
  bank_match_score:       number | null;
  bank_verify_provider:   string | null;
  bank_verify_error:      string | null;
  penny_drop_at:          string | null;
  upi_id:                 string | null;
  account_holder:         string | null;
  doc_types:              string[];
}

async function fetchKycList(adminUid: string): Promise<KycProfile[]> {
  const res = await fetch(`${BASE}/api/admin/kyc?adminUid=${encodeURIComponent(adminUid)}`);
  if (!res.ok) throw new Error("Failed to fetch KYC list");
  return res.json();
}

async function fetchDocUrls(uid: string, adminUid: string): Promise<Record<string, string>> {
  const res = await fetch(`${BASE}/api/admin/kyc/${encodeURIComponent(uid)}/documents?adminUid=${encodeURIComponent(adminUid)}`);
  if (!res.ok) throw new Error("Failed to fetch document URLs");
  return res.json();
}

const STATUS_STYLE: Record<string, string> = {
  not_started:  "text-muted-foreground border-border",
  pending:      "text-blue-500 border-blue-500/30",
  incomplete:   "text-orange-500 border-orange-500/30",
  under_review: "text-yellow-600 border-yellow-600/30",
  verified:     "text-green-600 border-green-600/30",
  rejected:     "text-destructive border-destructive/30",
};

const STATUS_LABEL: Record<string, string> = {
  not_started:  "Not Started",
  pending:      "Pending",
  incomplete:   "Incomplete",
  under_review: "Under Review",
  verified:     "Verified",
  rejected:     "Rejected",
};

function DocBadge({ type }: { type: string }) {
  const labels: Record<string, string> = { pan_card: "PAN Card", selfie: "Selfie", address_proof: "Address Proof" };
  return <span className="text-xs bg-muted px-2 py-0.5 rounded-full">{labels[type] ?? type}</span>;
}

function MatchScoreBadge({ score, label, apiName, submittedName }: {
  score: number | null;
  label: string;
  apiName: string | null;
  submittedName: string;
}) {
  if (score === null) return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="w-2 h-2 rounded-full bg-muted-foreground/40 inline-block" />
      <span>{label}: not checked</span>
    </div>
  );

  const color = score >= 80 ? "text-green-600" : score >= 60 ? "text-yellow-600" : "text-destructive";
  const bg    = score >= 80 ? "bg-green-600/10 border-green-600/30" : score >= 60 ? "bg-yellow-600/10 border-yellow-600/30" : "bg-destructive/10 border-destructive/30";

  return (
    <div className={`rounded-lg border p-2.5 space-y-1 text-xs ${bg}`}>
      <div className="flex items-center justify-between">
        <span className="font-medium text-foreground">{label} Match</span>
        <span className={`font-bold text-sm ${color}`}>{score}%</span>
      </div>
      <div className="space-y-0.5 text-muted-foreground">
        <p>Submitted: <span className="text-foreground font-mono">{submittedName || "—"}</span></p>
        <p>From API: <span className="text-foreground font-mono">{apiName || "—"}</span></p>
      </div>
      {score < 80 && (
        <p className={`${color} font-medium`}>
          {score < 60 ? "Poor match — review carefully" : "Partial match — verify manually"}
        </p>
      )}
    </div>
  );
}

function KycRow({ kyc, adminUid, onApprove, onReject }: {
  kyc: KycProfile; adminUid: string;
  onApprove: (uid: string) => void;
  onReject:  (kyc: KycProfile) => void;
}) {
  const { toast } = useToast();
  const [expanded, setExpanded] = useState(false);
  const [docUrls,  setDocUrls]  = useState<Record<string, string>>({});
  const [loadDocs, setLoadDocs] = useState(false);

  const loadDocUrls = async () => {
    if (Object.keys(docUrls).length > 0) return;
    setLoadDocs(true);
    try {
      const urls = await fetchDocUrls(kyc.firebase_uid, adminUid);
      setDocUrls(urls);
    } catch { toast({ title: "Failed to load document links", variant: "destructive" }); }
    finally   { setLoadDocs(false); }
  };

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    if (next && kyc.doc_types?.length > 0) loadDocUrls();
  };

  const canAct          = kyc.status === "under_review" || kyc.status === "pending";
  const hasVerification = kyc.pan_match_score !== null || kyc.bank_match_score !== null;
  const bothPassed      = (kyc.pan_match_score ?? 0) >= 80 && (kyc.bank_match_score ?? 0) >= 80;

  return (
    <div className="border border-border rounded-xl overflow-hidden">
      {/* Row header */}
      <button
        className="w-full flex items-center gap-4 px-4 py-3 hover:bg-muted/30 transition-colors text-left"
        onClick={toggle}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm">{kyc.display_name || kyc.full_name || "—"}</span>
            {kyc.email && <span className="text-xs text-muted-foreground truncate">{kyc.email}</span>}
          </div>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <Badge variant="outline" className={`text-[10px] h-5 ${STATUS_STYLE[kyc.status] || ""}`}>
              {STATUS_LABEL[kyc.status] || kyc.status}
            </Badge>
            {kyc.auto_verified && (
              <Badge variant="outline" className="text-[10px] h-5 text-purple-600 border-purple-500/30 gap-1">
                <Bot className="w-2.5 h-2.5" /> Auto-verified
              </Badge>
            )}
            {hasVerification && !kyc.auto_verified && (
              <Badge variant="outline" className={`text-[10px] h-5 gap-1 ${bothPassed ? "text-green-600 border-green-500/30" : "text-yellow-600 border-yellow-500/30"}`}>
                <ClipboardCheck className="w-2.5 h-2.5" />
                {bothPassed ? "Checks passed" : "Review needed"}
              </Badge>
            )}
            {kyc.submitted_at && (
              <span className="text-[10px] text-muted-foreground">
                {format(new Date(kyc.submitted_at), "MMM d, yyyy")}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {canAct && (
            <>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1 text-green-600 hover:bg-green-600/10"
                onClick={(e) => { e.stopPropagation(); onApprove(kyc.firebase_uid); }}>
                <CheckCircle className="w-3 h-3" /> Approve
              </Button>
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1 text-destructive hover:bg-destructive/10"
                onClick={(e) => { e.stopPropagation(); onReject(kyc); }}>
                <XCircle className="w-3 h-3" /> Reject
              </Button>
            </>
          )}
          {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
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
              <p><span className="text-muted-foreground">Full Name:</span> {kyc.full_name || "—"}</p>
              <p>
                <span className="text-muted-foreground">PAN:</span>{" "}
                <span className="font-mono">{kyc.pan_masked || kyc.pan_number || "—"}</span>
                {kyc.pan_verified && (
                  <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] text-green-600">
                    <ShieldCheck className="w-3 h-3" /> Verified
                  </span>
                )}
              </p>
              <p><span className="text-muted-foreground">DOB:</span> {kyc.dob ? format(new Date(kyc.dob), "dd MMM yyyy") : "—"}</p>
            </div>

            {/* Address */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> Address
              </p>
              <p>{kyc.address_line1 || "—"}</p>
              {kyc.address_line2 && <p>{kyc.address_line2}</p>}
              <p>{[kyc.city, kyc.state, kyc.pincode].filter(Boolean).join(", ") || "—"}</p>
            </div>

            {/* Bank */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5" /> Bank Details
              </p>
              <p><span className="text-muted-foreground">Holder:</span> {kyc.account_holder || "—"}</p>
              <p>
                <span className="text-muted-foreground">Account:</span>{" "}
                <span className="font-mono">{kyc.account_number_masked || kyc.account_number || "—"}</span>
              </p>
              <p><span className="text-muted-foreground">IFSC:</span> <span className="font-mono">{kyc.ifsc_code || "—"}</span></p>
              {(kyc.bank_name_from_api || kyc.bank_name) && (
                <p><span className="text-muted-foreground">Bank:</span> {kyc.bank_name_from_api || kyc.bank_name}</p>
              )}
              {kyc.upi_id && <p><span className="text-muted-foreground">UPI:</span> {kyc.upi_id}</p>}
              {kyc.penny_drop_at && (
                <p className="text-[11px] text-green-600 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Penny drop: {format(new Date(kyc.penny_drop_at), "dd MMM yyyy, HH:mm")}
                </p>
              )}
            </div>

            {/* Documents */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <FileImage className="w-3.5 h-3.5" /> Documents
              </p>
              {kyc.doc_types?.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    {kyc.doc_types.map((t) => <DocBadge key={t} type={t} />)}
                  </div>
                  {loadDocs ? (
                    <div className="flex items-center gap-1 text-muted-foreground text-xs">
                      <Loader2 className="w-3 h-3 animate-spin" /> Loading…
                    </div>
                  ) : Object.keys(docUrls).length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(docUrls).map(([type, url]) => (
                        <a key={type} href={url} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                          <ExternalLink className="w-3 h-3" />
                          View {type.replace(/_/g, " ")}
                        </a>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="text-muted-foreground text-xs flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> No documents uploaded
                </p>
              )}
            </div>
          </div>

          {/* API Verification scores */}
          {hasVerification && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <ClipboardCheck className="w-3.5 h-3.5" /> Automated Verification
                {kyc.pan_verify_provider && kyc.pan_verify_provider !== "none" && (
                  <span className="normal-case font-normal text-[10px] bg-muted px-1.5 py-0.5 rounded-full">
                    via {kyc.pan_verify_provider}
                  </span>
                )}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <MatchScoreBadge
                  label="PAN Name"
                  score={kyc.pan_match_score ?? null}
                  apiName={kyc.pan_name_from_api}
                  submittedName={kyc.full_name}
                />
                <MatchScoreBadge
                  label="Bank Account"
                  score={kyc.bank_match_score ?? null}
                  apiName={kyc.bank_name_from_api}
                  submittedName={kyc.account_holder || ""}
                />
              </div>
              {kyc.pan_verify_error && (
                <p className="text-[11px] text-destructive">PAN API: {kyc.pan_verify_error}</p>
              )}
              {kyc.bank_verify_error && (
                <p className="text-[11px] text-destructive">Bank API: {kyc.bank_verify_error}</p>
              )}
              {kyc.auto_verified && (
                <div className="flex items-center gap-2 text-xs text-purple-600 bg-purple-500/10 border border-purple-500/20 rounded-lg px-3 py-2">
                  <Bot className="w-4 h-4 shrink-0" />
                  <span>Automatically verified — both name scores met the 80% threshold. Admin can still override by rejecting.</span>
                </div>
              )}
            </div>
          )}

          {kyc.rejection_reason && (
            <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-3 text-xs text-destructive">
              <strong>Rejection reason:</strong> {kyc.rejection_reason}
            </div>
          )}

          {kyc.reviewed_at && kyc.reviewed_by && (
            <p className="text-[11px] text-muted-foreground">
              Reviewed {format(new Date(kyc.reviewed_at), "dd MMM yyyy, HH:mm")} by {kyc.reviewed_by === "system" ? "System (auto)" : kyc.reviewed_by}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function KycTab({ adminUid }: { adminUid: string }) {
  const { toast } = useToast();
  const qc        = useQueryClient();
  const [filter,       setFilter]       = useState<string>("all");
  const [rejectTarget, setRejectTarget] = useState<KycProfile | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const { data: kycList = [], isLoading, refetch } = useQuery({
    queryKey:  ["admin-kyc"],
    queryFn:   () => fetchKycList(adminUid),
    staleTime: 30_000,
  });

  const approveMutation = useMutation({
    mutationFn: async (uid: string) => {
      const res = await fetch(`${BASE}/api/admin/kyc/${encodeURIComponent(uid)}/approve`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body:   JSON.stringify({ adminUid }),
      });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error((b as Record<string, string>).error ?? "Failed"); }
    },
    onSuccess: () => { toast({ title: "KYC Approved" }); qc.invalidateQueries({ queryKey: ["admin-kyc"] }); },
    onError:   (e: Error) => toast({ title: e.message, variant: "destructive" }),
  });

  const rejectMutation = useMutation({
    mutationFn: async ({ uid, reason }: { uid: string; reason: string }) => {
      const res = await fetch(`${BASE}/api/admin/kyc/${encodeURIComponent(uid)}/reject`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body:   JSON.stringify({ adminUid, reason }),
      });
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error((b as Record<string, string>).error ?? "Failed"); }
    },
    onSuccess: () => {
      toast({ title: "KYC Rejected" });
      setRejectTarget(null); setRejectReason("");
      qc.invalidateQueries({ queryKey: ["admin-kyc"] });
    },
    onError: (e: Error) => toast({ title: e.message, variant: "destructive" }),
  });

  const FILTERS    = ["all", "under_review", "pending", "verified", "rejected", "incomplete"];
  const displayed  = filter === "all" ? kycList : kycList.filter((k) => k.status === filter);
  const pendingCnt = kycList.filter((k) => k.status === "under_review").length;
  const autoCnt    = kycList.filter((k) => k.auto_verified).length;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex items-center gap-3 flex-wrap">
        <h2 className="font-semibold">KYC Submissions</h2>
        {pendingCnt > 0 && (
          <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/30 border">
            {pendingCnt} under review
          </Badge>
        )}
        {autoCnt > 0 && (
          <Badge className="bg-purple-500/10 text-purple-600 border-purple-500/30 border gap-1">
            <Bot className="w-3 h-3" /> {autoCnt} auto-verified
          </Badge>
        )}
        <div className="flex gap-1 ml-auto flex-wrap">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`text-xs px-3 py-1 rounded-full border transition-colors ${filter === f ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:bg-muted/50"}`}>
              {f === "all" ? "All" : STATUS_LABEL[f] ?? f}
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      {/* Supabase setup note */}
      <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/5 p-3 text-xs text-yellow-700 space-y-1">
        <p className="font-semibold">Supabase Setup Required</p>
        <p>
          Run <code>kyc-setup.sql</code> then <code>kyc-verification-setup.sql</code> in Supabase SQL Editor,
          and create a private <code>kyc-documents</code> storage bucket.
          Set <code>SETU_CLIENT_ID</code> / <code>SETU_CLIENT_SECRET</code> env vars to enable automated PAN + bank verification.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : displayed.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          No KYC submissions{filter !== "all" ? ` with status "${filter}"` : ""}
        </div>
      ) : (
        <div className="space-y-3">
          {displayed.map((kyc) => (
            <KycRow key={kyc.firebase_uid} kyc={kyc} adminUid={adminUid}
              onApprove={(uid) => approveMutation.mutate(uid)}
              onReject={(k)   => { setRejectTarget(k); setRejectReason(""); }}
            />
          ))}
        </div>
      )}

      {/* Reject dialog */}
      <Dialog open={!!rejectTarget} onOpenChange={(o) => { if (!o) setRejectTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject KYC — {rejectTarget?.display_name || rejectTarget?.full_name}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">The reason will be shown to the host so they can correct and resubmit.</p>
          <Textarea
            placeholder="e.g. PAN card photo is blurry. Please upload a clear photo."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="min-h-[100px]"
          />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button variant="destructive"
              disabled={!rejectReason.trim() || rejectMutation.isPending}
              onClick={() => rejectTarget && rejectMutation.mutate({ uid: rejectTarget.firebase_uid, reason: rejectReason })}>
              {rejectMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Reject KYC
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
