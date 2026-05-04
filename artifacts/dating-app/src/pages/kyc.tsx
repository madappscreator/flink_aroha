import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  User, Landmark, Shield, CheckCircle2,
  ArrowLeft, ArrowRight, Loader2,
  ShieldCheck, ShieldAlert, Clock,
  Building2, MapPin, AlertCircle, Info,
  RefreshCw,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

const STEPS = [
  { id: "personal", label: "Personal",   icon: User },
  { id: "bank",     label: "Bank",       icon: Landmark },
  { id: "review",   label: "Review",     icon: Shield },
];

const PAN_RE   = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_RE  = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCNO_RE = /^[0-9]{9,18}$/;

type SubmissionStatus = "pending" | "bank_verification" | "verified" | "rejected" | "resubmitted";

interface KycStatusData {
  submitted:         boolean;
  status:            SubmissionStatus | null;
  legalName?:        string | null;
  panMasked?:        string | null;
  bankAccountMasked?:string | null;
  bankIfsc?:         string | null;
  bankName?:         string | null;
  accountType?:      string | null;
  rejectionReason?:  string | null;
  submittedAt?:      string | null;
  reviewedAt?:       string | null;
}

async function apiFetch(path: string, opts?: RequestInit) {
  const res  = await fetch(`${BASE}/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const body = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) throw new Error((body.error as string) ?? "Request failed");
  return body;
}

// ── Status screen ──────────────────────────────────────────────────────────────
function StatusScreen({
  data,
  onResubmit,
}: {
  data: KycStatusData;
  onResubmit: () => void;
}) {
  const [, navigate] = useLocation();
  const { status, rejectionReason, submittedAt, legalName } = data;

  if (status === "verified") return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6 px-6">
      <div className="w-20 h-20 rounded-full bg-green-500/10 flex items-center justify-center">
        <ShieldCheck className="w-10 h-10 text-green-600" />
      </div>
      <div>
        <h1 className="text-2xl font-serif font-bold mb-2">KYC Verified</h1>
        <p className="text-muted-foreground text-sm max-w-xs">
          Your identity and bank details have been verified. You can now request payouts from your earnings.
        </p>
      </div>
      <Button className="rounded-full px-8" onClick={() => navigate("/earnings")}>
        Go to Earnings
      </Button>
    </div>
  );

  if (status === "pending" || status === "bank_verification") return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6 px-6">
      <div className="w-20 h-20 rounded-full bg-yellow-500/10 flex items-center justify-center">
        <Clock className="w-10 h-10 text-yellow-600" />
      </div>
      <div>
        <h1 className="text-2xl font-serif font-bold mb-2">Under Review</h1>
        <p className="text-muted-foreground text-sm max-w-xs">
          Your KYC submission is being reviewed. This usually takes 1–2 business days.
        </p>
        {legalName && (
          <p className="text-xs text-muted-foreground mt-2">Submitted as: <span className="font-medium text-foreground">{legalName}</span></p>
        )}
        {submittedAt && (
          <p className="text-xs text-muted-foreground mt-1">
            Submitted on {new Date(submittedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
          </p>
        )}
      </div>
      <Button variant="outline" className="rounded-full px-8" onClick={() => navigate("/earnings")}>
        Back to Earnings
      </Button>
    </div>
  );

  if (status === "rejected") return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6 px-6">
      <div className="w-20 h-20 rounded-full bg-destructive/10 flex items-center justify-center">
        <ShieldAlert className="w-10 h-10 text-destructive" />
      </div>
      <div className="space-y-2">
        <h1 className="text-2xl font-serif font-bold">KYC Rejected</h1>
        {rejectionReason && (
          <div className="max-w-sm text-left bg-destructive/10 border border-destructive/30 rounded-xl px-4 py-3">
            <p className="text-xs font-semibold text-destructive mb-1">Reason</p>
            <p className="text-sm text-destructive/90">{rejectionReason}</p>
          </div>
        )}
        <p className="text-muted-foreground text-sm max-w-xs">
          Please correct the issue and resubmit your KYC details.
        </p>
      </div>
      <Button className="rounded-full px-8 gap-2" onClick={onResubmit}>
        <RefreshCw className="w-4 h-4" /> Resubmit KYC
      </Button>
    </div>
  );

  return null;
}

// ── Step indicator ────────────────────────────────────────────────────────────
function StepBar({ step }: { step: number }) {
  return (
    <div className="flex items-center justify-center gap-2 mb-6">
      {STEPS.map((s, i) => {
        const Icon    = s.icon;
        const done    = i < step;
        const current = i === step;
        return (
          <div key={s.id} className="flex items-center gap-2">
            <div className={`flex flex-col items-center gap-1`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors
                ${done    ? "bg-primary text-primary-foreground"
                : current ? "bg-primary/10 text-primary ring-2 ring-primary/30"
                : "bg-muted text-muted-foreground"}`}>
                {done ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
              </div>
              <span className={`text-[10px] font-medium ${current ? "text-primary" : done ? "text-primary/70" : "text-muted-foreground"}`}>
                {s.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`w-8 h-0.5 mb-4 ${done ? "bg-primary" : "bg-muted"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── IFSC lookup result banner ─────────────────────────────────────────────────
function IfscBanner({ result }: {
  result: { valid: boolean; bankName: string | null; branch: string | null; city: string | null } | null;
}) {
  if (!result) return null;
  if (!result.valid) return (
    <div className="flex items-center gap-2 text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-lg px-3 py-2">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" /> IFSC not found — please check and try again
    </div>
  );
  return (
    <div className="flex items-start gap-2 text-xs bg-green-500/10 border border-green-500/20 rounded-lg px-3 py-2 text-green-700">
      <Building2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
      <div>
        <span className="font-medium">{result.bankName}</span>
        {result.branch && <span className="text-green-600/80"> — {result.branch}</span>}
        {result.city   && (
          <span className="flex items-center gap-0.5 text-green-600/70 mt-0.5">
            <MapPin className="w-3 h-3" /> {result.city}
          </span>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// Main component
// ══════════════════════════════════════════════════════════════════════════════
export default function KycPage() {
  const { user }        = useAuth();
  const { toast }       = useToast();
  const [, navigate]    = useLocation();

  // Loading / status
  const [loading,     setLoading]     = useState(true);
  const [statusData,  setStatusData]  = useState<KycStatusData | null>(null);
  const [forceForm,   setForceForm]   = useState(false);

  // Step state
  const [step,        setStep]        = useState(0);
  const [submitting,  setSubmitting]  = useState(false);

  // Step 0 — Personal
  const [legalName, setLegalName]   = useState("");
  const [dob,       setDob]         = useState("");
  const [panNumber, setPanNumber]   = useState("");
  const [panError,  setPanError]    = useState("");

  // Step 1 — Bank
  const [accNo,      setAccNo]      = useState("");
  const [accNoConf,  setAccNoConf]  = useState("");
  const [ifscCode,   setIfscCode]   = useState("");
  const [accType,    setAccType]    = useState<"savings" | "current">("savings");
  const [ifscResult, setIfscResult] = useState<{
    valid: boolean; bankName: string | null; branch: string | null; city: string | null;
    state: string | null; address: string | null;
  } | null>(null);
  const [ifscLoading, setIfscLoading] = useState(false);
  const ifscTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load status on mount
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const data = await apiFetch(`/kyc/v3/status?firebaseUid=${encodeURIComponent(user.uid)}`);
        setStatusData(data as unknown as KycStatusData);
      } catch {
        setStatusData({ submitted: false, status: null });
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  // IFSC debounced lookup
  const lookupIfsc = useCallback((code: string) => {
    if (ifscTimerRef.current) clearTimeout(ifscTimerRef.current);
    const clean = code.trim().toUpperCase();
    if (!IFSC_RE.test(clean)) {
      setIfscResult(null);
      return;
    }
    setIfscLoading(true);
    ifscTimerRef.current = setTimeout(async () => {
      try {
        const data = await apiFetch(`/kyc/ifsc/${encodeURIComponent(clean)}`);
        setIfscResult(data as typeof ifscResult);
      } catch {
        setIfscResult({ valid: false, bankName: null, branch: null, city: null, state: null, address: null });
      } finally {
        setIfscLoading(false);
      }
    }, 600);
  }, []);

  // ── Validation helpers ───────────────────────────────────────────────────────
  const step0Valid = () => {
    if (!legalName.trim()) return false;
    if (!dob) return false;
    if (!PAN_RE.test(panNumber.trim().toUpperCase())) return false;
    const dob_ = new Date(dob);
    const age  = new Date().getFullYear() - dob_.getFullYear();
    return age >= 18;
  };

  const step1Valid = () => {
    if (!ACCNO_RE.test(accNo.replace(/\s/g, ""))) return false;
    if (accNo.replace(/\s/g, "") !== accNoConf.replace(/\s/g, "")) return false;
    if (!IFSC_RE.test(ifscCode.trim().toUpperCase())) return false;
    return true;
  };

  // ── Navigation ───────────────────────────────────────────────────────────────
  const handleNext = () => {
    if (step === 0 && !step0Valid()) {
      toast({ title: "Please complete all fields correctly", variant: "destructive" });
      return;
    }
    if (step === 1 && !step1Valid()) {
      toast({ title: "Please check your bank details", variant: "destructive" });
      return;
    }
    setStep((s) => s + 1);
  };

  // ── Submit ───────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!user) return;
    setSubmitting(true);
    try {
      await apiFetch("/kyc/v3/submit", {
        method: "POST",
        body: JSON.stringify({
          firebaseUid:         user.uid,
          legalName:           legalName.trim(),
          dob,
          panNumber:           panNumber.trim().toUpperCase(),
          bankAccountNumber:   accNo.replace(/\s/g, ""),
          confirmAccountNumber:accNoConf.replace(/\s/g, ""),
          bankIfsc:            ifscCode.trim().toUpperCase(),
          accountType:         accType,
          bankName:            ifscResult?.bankName ?? "",
          bankBranch:          ifscResult?.branch   ?? "",
          bankCity:            ifscResult?.city     ?? "",
        }),
      });
      toast({ title: "KYC submitted successfully" });
      // Refresh status
      const fresh = await apiFetch(`/kyc/v3/status?firebaseUid=${encodeURIComponent(user.uid)}`);
      setStatusData(fresh as unknown as KycStatusData);
      setForceForm(false);
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : "Submission failed", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  // ── Redirect non-hosts ────────────────────────────────────────────────────────
  if (loading) return (
    <div className="flex justify-center items-center min-h-[60vh]">
      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
    </div>
  );

  // Show status screen if already submitted (and not forcing resubmit)
  if (statusData?.submitted && statusData.status && !forceForm) {
    return (
      <div className="min-h-screen bg-background px-4 py-8 max-w-md mx-auto">
        <button onClick={() => navigate("/earnings")} className="flex items-center gap-1 text-sm text-muted-foreground mb-6">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <StatusScreen
          data={statusData}
          onResubmit={() => { setForceForm(true); setStep(0); }}
        />
      </div>
    );
  }

  // ── Form ─────────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background px-4 py-8 max-w-md mx-auto">
      {/* Back button */}
      <button
        className="flex items-center gap-1 text-sm text-muted-foreground mb-6"
        onClick={() => step > 0 ? setStep((s) => s - 1) : navigate("/earnings")}
      >
        <ArrowLeft className="w-4 h-4" />
        {step > 0 ? "Back" : "Earnings"}
      </button>

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-serif font-bold">KYC Verification</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Complete identity verification to enable payouts
        </p>
      </div>

      {/* Step bar */}
      <StepBar step={step} />

      {/* Step 0 — Personal Info */}
      {step === 0 && (
        <Card>
          <CardContent className="pt-6 space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="legalName">Full Legal Name <span className="text-destructive">*</span></Label>
              <Input
                id="legalName"
                placeholder="As on your PAN card"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
              />
              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Info className="w-3 h-3" /> Must exactly match your PAN card
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dob">Date of Birth <span className="text-destructive">*</span></Label>
              <Input
                id="dob"
                type="date"
                value={dob}
                max={new Date(Date.now() - 18 * 365.25 * 24 * 3600 * 1000).toISOString().split("T")[0]}
                onChange={(e) => setDob(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pan">PAN Number <span className="text-destructive">*</span></Label>
              <Input
                id="pan"
                placeholder="ABCDE1234F"
                value={panNumber}
                maxLength={10}
                className="font-mono uppercase"
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setPanNumber(val);
                  setPanError(val.length === 10 && !PAN_RE.test(val) ? "Invalid PAN format" : "");
                }}
                onBlur={() => {
                  if (panNumber && !PAN_RE.test(panNumber.trim().toUpperCase()))
                    setPanError("Invalid PAN — format must be ABCDE1234F");
                }}
              />
              {panError && <p className="text-xs text-destructive">{panError}</p>}
              <p className="text-[11px] text-muted-foreground">10-character alphanumeric (e.g. ABCDE1234F)</p>
            </div>

            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2.5 text-xs text-amber-700 flex items-start gap-2">
              <Shield className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>Your PAN number is encrypted with AES-256 before storage and is never shared.</span>
            </div>

            <Button className="w-full rounded-full gap-2" onClick={handleNext} disabled={!step0Valid()}>
              Continue <ArrowRight className="w-4 h-4" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Step 1 — Bank Details */}
      {step === 1 && (
        <Card>
          <CardContent className="pt-6 space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="accNo">Bank Account Number <span className="text-destructive">*</span></Label>
              <Input
                id="accNo"
                placeholder="Enter account number"
                value={accNo}
                className="font-mono"
                inputMode="numeric"
                onChange={(e) => setAccNo(e.target.value.replace(/\D/g, ""))}
              />
              {accNo && !ACCNO_RE.test(accNo) && (
                <p className="text-xs text-destructive">Must be 9–18 digits</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="accNoConf">Confirm Account Number <span className="text-destructive">*</span></Label>
              <Input
                id="accNoConf"
                placeholder="Re-enter account number"
                value={accNoConf}
                className="font-mono"
                inputMode="numeric"
                onChange={(e) => setAccNoConf(e.target.value.replace(/\D/g, ""))}
              />
              {accNoConf && accNo !== accNoConf && (
                <p className="text-xs text-destructive">Account numbers do not match</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ifsc">IFSC Code <span className="text-destructive">*</span></Label>
              <div className="relative">
                <Input
                  id="ifsc"
                  placeholder="SBIN0001234"
                  value={ifscCode}
                  maxLength={11}
                  className="font-mono uppercase pr-8"
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase();
                    setIfscCode(val);
                    lookupIfsc(val);
                  }}
                />
                {ifscLoading && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                )}
              </div>
              <IfscBanner result={ifscResult} />
              <p className="text-[11px] text-muted-foreground">11-character bank branch code — found on your cheque book</p>
            </div>

            <div className="space-y-2">
              <Label>Account Type <span className="text-destructive">*</span></Label>
              <div className="grid grid-cols-2 gap-2">
                {(["savings", "current"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setAccType(type)}
                    className={`py-2.5 rounded-xl border text-sm font-medium capitalize transition-colors
                      ${accType === type
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border text-muted-foreground hover:bg-muted/50"}`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2.5 text-xs text-amber-700 flex items-start gap-2">
              <Shield className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>Account number is encrypted with AES-256 before storage. We use IFSC to verify bank branch details.</span>
            </div>

            <Button className="w-full rounded-full gap-2" onClick={handleNext} disabled={!step1Valid()}>
              Review <ArrowRight className="w-4 h-4" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Step 2 — Review & Confirm */}
      {step === 2 && (
        <Card>
          <CardContent className="pt-6 space-y-5">
            <p className="text-sm text-muted-foreground">
              Please review your details before submitting. Once submitted, your KYC will be reviewed within 1–2 business days.
            </p>

            {/* Personal summary */}
            <div className="space-y-3 rounded-xl bg-muted/30 border border-border p-4">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Personal Info
              </p>
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-medium">{legalName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Date of Birth</span>
                  <span>{dob ? new Date(dob).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">PAN</span>
                  <span className="font-mono">{panNumber.slice(0, 5)}****{panNumber.slice(-1)}</span>
                </div>
              </div>
            </div>

            {/* Bank summary */}
            <div className="space-y-3 rounded-xl bg-muted/30 border border-border p-4">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5" /> Bank Details
              </p>
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Account</span>
                  <span className="font-mono">{"*".repeat(Math.max(0, accNo.length - 4))}{accNo.slice(-4)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">IFSC</span>
                  <span className="font-mono">{ifscCode.toUpperCase()}</span>
                </div>
                {ifscResult?.bankName && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Bank</span>
                    <span>{ifscResult.bankName}</span>
                  </div>
                )}
                {ifscResult?.branch && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Branch</span>
                    <span>{ifscResult.branch}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Type</span>
                  <span className="capitalize">{accType}</span>
                </div>
              </div>
            </div>

            <div className="bg-muted/50 border border-border rounded-lg px-3 py-2.5 text-xs text-muted-foreground">
              By submitting, you confirm that the information provided is accurate and belongs to you.
              False information may result in account suspension.
            </div>

            <Button
              className="w-full rounded-full gap-2"
              onClick={handleSubmit}
              disabled={submitting}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              {submitting ? "Submitting…" : "Submit KYC"}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
