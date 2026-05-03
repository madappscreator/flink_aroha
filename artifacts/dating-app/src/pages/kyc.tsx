import { useState, useRef, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  User, MapPin, FileImage, Landmark, CheckCircle2,
  ArrowLeft, ArrowRight, Loader2, Upload, X, Shield,
  ShieldCheck, ShieldQuestion, ShieldAlert, Clock,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

const STEPS = [
  { id: "personal",  label: "Personal Info", icon: User },
  { id: "address",   label: "Address",       icon: MapPin },
  { id: "documents", label: "Documents",     icon: FileImage },
  { id: "bank",      label: "Bank Details",  icon: Landmark },
];

type KycStatus = "not_started" | "incomplete" | "ready_to_submit" | "under_review" | "verified" | "rejected";

interface KycV2Status {
  overallStatus: KycStatus;
  profile: Record<string, string> | null;
  bank:    Record<string, string> | null;
  docs:    Array<{ doc_type: string; file_name: string; uploaded_at: string }>;
}

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${BASE}/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Request failed");
  return body;
}

async function uploadDocument(
  firebaseUid: string,
  docType: string,
  file: File,
): Promise<void> {
  const { signedUrl, path } = await apiFetch("/kyc/v2/document/upload-url", {
    method: "POST",
    body: JSON.stringify({ firebaseUid, docType, fileName: file.name }),
  });

  const uploadRes = await fetch(signedUrl, {
    method: "PUT",
    body: file,
    headers: { "Content-Type": file.type || "application/octet-stream" },
  });
  if (!uploadRes.ok) throw new Error("Upload to storage failed");

  await apiFetch("/kyc/v2/document/confirm", {
    method: "POST",
    body: JSON.stringify({ firebaseUid, docType, storagePath: path, fileName: file.name, mimeType: file.type }),
  });
}

// ── Status screen ─────────────────────────────────────────────────────────────
function StatusScreen({ status, rejectionReason, onResubmit }: { status: KycStatus; rejectionReason?: string | null; onResubmit: () => void }) {
  const [, navigate] = useLocation();

  if (status === "verified") return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6 px-6">
      <div className="w-20 h-20 rounded-full bg-green-500/10 flex items-center justify-center">
        <ShieldCheck className="w-10 h-10 text-green-600" />
      </div>
      <div><h1 className="text-2xl font-serif font-bold mb-2">KYC Verified</h1>
        <p className="text-muted-foreground">Your identity and bank details have been verified. You can now request payouts from your earnings.</p>
      </div>
      <Button className="rounded-full px-8" onClick={() => navigate("/earnings")}>Go to Earnings</Button>
    </div>
  );

  if (status === "under_review") return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6 px-6">
      <div className="w-20 h-20 rounded-full bg-yellow-500/10 flex items-center justify-center">
        <ShieldQuestion className="w-10 h-10 text-yellow-600" />
      </div>
      <div><h1 className="text-2xl font-serif font-bold mb-2">Under Review</h1>
        <p className="text-muted-foreground">Your KYC submission is being reviewed by our team. This usually takes 1–3 business days.</p>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 px-4 py-2.5 rounded-full">
        <Clock className="w-4 h-4" /> Expected: 1–3 business days
      </div>
      <Button variant="outline" className="rounded-full px-8" onClick={() => navigate("/earnings")}>Back to Earnings</Button>
    </div>
  );

  if (status === "rejected") return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6 px-6">
      <div className="w-20 h-20 rounded-full bg-destructive/10 flex items-center justify-center">
        <ShieldAlert className="w-10 h-10 text-destructive" />
      </div>
      <div><h1 className="text-2xl font-serif font-bold mb-2">KYC Rejected</h1>
        <p className="text-muted-foreground">{rejectionReason || "Your KYC submission was rejected. Please correct the issues and resubmit."}</p>
      </div>
      <Button className="rounded-full px-8" onClick={onResubmit}>Resubmit KYC</Button>
    </div>
  );

  return null;
}

// ── Doc upload widget ─────────────────────────────────────────────────────────
function DocUploader({
  label, hint, docType, existingName, firebaseUid,
  onDone, disabled,
}: {
  label: string; hint: string; docType: string; existingName?: string;
  firebaseUid: string; onDone: (done: boolean) => void; disabled?: boolean;
}) {
  const { toast } = useToast();
  const ref  = useRef<HTMLInputElement>(null);
  const [preview,    setPreview]    = useState<string | null>(null);
  const [uploading,  setUploading]  = useState(false);
  const [uploaded,   setUploaded]   = useState(!!existingName);
  const [uploadedName, setUploadedName] = useState(existingName ?? "");

  const handleFile = async (file: File) => {
    if (file.size > 10 * 1024 * 1024) { toast({ title: "File too large", description: "Max 10 MB", variant: "destructive" }); return; }
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    try {
      await uploadDocument(firebaseUid, docType, file);
      setUploaded(true);
      setUploadedName(file.name);
      onDone(true);
      toast({ title: "Uploaded", description: `${label} uploaded successfully` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      toast({ title: "Upload failed", description: msg, variant: "destructive" });
      setPreview(null);
      onDone(false);
    } finally {
      setUploading(false);
    }
  };

  const clear = () => { setPreview(null); setUploaded(false); setUploadedName(""); onDone(false); if (ref.current) ref.current.value = ""; };

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {preview || uploaded ? (
        <div className="relative rounded-xl border border-border overflow-hidden bg-muted/30">
          {preview && <img src={preview} alt={label} className="w-full max-h-48 object-contain" />}
          {!preview && uploaded && (
            <div className="p-4 flex items-center gap-2 text-sm">
              <CheckCircle2 className="w-4 h-4 text-green-600" />
              <span className="truncate text-green-600 font-medium">{uploadedName || "Uploaded"}</span>
            </div>
          )}
          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/60">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          )}
          {!uploading && !disabled && (
            <button onClick={clear} className="absolute top-2 right-2 w-6 h-6 rounded-full bg-destructive/80 flex items-center justify-center hover:bg-destructive">
              <X className="w-3.5 h-3.5 text-white" />
            </button>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading || disabled}
          onClick={() => ref.current?.click()}
          className="w-full border-2 border-dashed border-border rounded-xl p-6 flex flex-col items-center gap-2 text-sm text-muted-foreground hover:border-primary/50 hover:bg-primary/5 transition-colors disabled:opacity-50"
        >
          {uploading ? <Loader2 className="w-6 h-6 animate-spin text-primary" /> : <Upload className="w-6 h-6" />}
          <span>{uploading ? "Uploading…" : "Tap to upload"}</span>
          <span className="text-xs">JPG, PNG, PDF — max 10 MB</span>
        </button>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
      />
    </div>
  );
}

// ── Main KYC wizard ───────────────────────────────────────────────────────────
export default function KycPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  const [loading,     setLoading]     = useState(true);
  const [submitting,  setSubmitting]  = useState(false);
  const [step,        setStep]        = useState(0);
  const [kycStatus,   setKycStatus]   = useState<KycV2Status | null>(null);
  const [showWizard,  setShowWizard]  = useState(false);

  // Form state
  const [personal, setPersonal] = useState({ fullName: "", panNumber: "", dob: "" });
  const [address,  setAddress]  = useState({ addressLine1: "", addressLine2: "", city: "", state: "", pincode: "" });
  const [bank,     setBank]     = useState({ accountHolderName: "", accountNumber: "", confirmAccountNumber: "", ifscCode: "", bankName: "", upiId: "" });
  const [docsDone, setDocsDone] = useState<Record<string, boolean>>({ pan_card: false, selfie: false });
  const [fetchingBank, setFetchingBank] = useState(false);

  const fetchStatus = async () => {
    if (!user?.uid) return;
    try {
      const data = await apiFetch(`/kyc/v2/status?firebaseUid=${encodeURIComponent(user.uid)}`);
      setKycStatus(data);
      // Pre-fill from existing data
      if (data.profile) {
        setPersonal({ fullName: data.profile.full_name ?? "", panNumber: data.profile.pan_number ?? "", dob: data.profile.dob?.slice(0, 10) ?? "" });
        setAddress({ addressLine1: data.profile.address_line1 ?? "", addressLine2: data.profile.address_line2 ?? "", city: data.profile.city ?? "", state: data.profile.state ?? "", pincode: data.profile.pincode ?? "" });
      }
      if (data.bank) {
        setBank((b) => ({ ...b, accountHolderName: data.bank?.account_holder_name ?? "", accountNumber: data.bank?.account_number ?? "", ifscCode: data.bank?.ifsc_code ?? "", bankName: data.bank?.bank_name ?? "", upiId: data.bank?.upi_id ?? "" }));
      }
      if (data.docs) {
        const done: Record<string, boolean> = {};
        data.docs.forEach((d: { doc_type: string }) => { done[d.doc_type] = true; });
        setDocsDone((prev) => ({ ...prev, ...done }));
      }
      const s = data.overallStatus;
      setShowWizard(s === "not_started" || s === "incomplete" || s === "ready_to_submit" || s === "rejected");
    } catch {
      setShowWizard(true); // If Supabase not set up, show wizard anyway
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchStatus(); }, [user?.uid]);

  // Auto-fetch bank name from IFSC
  useEffect(() => {
    const ifsc = bank.ifscCode.toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return;
    setFetchingBank(true);
    fetch(`https://ifsc.razorpay.com/${ifsc}`)
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data?.BANK) setBank((b) => ({ ...b, bankName: data.BANK })); })
      .catch(() => {})
      .finally(() => setFetchingBank(false));
  }, [bank.ifscCode]);

  const uid = user?.uid ?? "";

  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  // Stable status screens
  if (kycStatus && !showWizard) {
    const s = kycStatus.overallStatus;
    if (s === "verified" || s === "under_review" || s === "rejected") {
      return (
        <StatusScreen
          status={s}
          rejectionReason={kycStatus.profile?.rejection_reason ?? null}
          onResubmit={() => setShowWizard(true)}
        />
      );
    }
  }

  // ── Step handlers ───────────────────────────────────────────────────────────
  const handlePersonalNext = async () => {
    if (!personal.fullName.trim() || !personal.panNumber.trim() || !personal.dob) {
      toast({ title: "All fields required", variant: "destructive" }); return;
    }
    setSubmitting(true);
    try {
      await apiFetch("/kyc/v2/profile", {
        method: "POST",
        body: JSON.stringify({ firebaseUid: uid, ...personal, ...address }),
      });
      setStep(1);
    } catch (err: unknown) {
      toast({ title: err instanceof Error ? err.message : "Failed", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddressNext = async () => {
    const { addressLine1, city, state, pincode } = address;
    if (!addressLine1.trim() || !city.trim() || !state.trim() || !pincode.trim()) {
      toast({ title: "All address fields required", variant: "destructive" }); return;
    }
    setSubmitting(true);
    try {
      await apiFetch("/kyc/v2/profile", {
        method: "POST",
        body: JSON.stringify({ firebaseUid: uid, ...personal, ...address }),
      });
      setStep(2);
    } catch (err: unknown) {
      toast({ title: err instanceof Error ? err.message : "Failed", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDocsNext = () => {
    if (!docsDone.pan_card) { toast({ title: "Upload your PAN card photo", variant: "destructive" }); return; }
    if (!docsDone.selfie)   { toast({ title: "Upload your selfie", variant: "destructive" }); return; }
    setStep(3);
  };

  const handleBankNext = async () => {
    const { accountHolderName, accountNumber, confirmAccountNumber, ifscCode } = bank;
    if (!accountHolderName.trim() || !accountNumber.trim() || !ifscCode.trim()) {
      toast({ title: "Required fields missing", variant: "destructive" }); return;
    }
    if (confirmAccountNumber && confirmAccountNumber !== accountNumber) {
      toast({ title: "Account numbers do not match", variant: "destructive" }); return;
    }
    setSubmitting(true);
    try {
      await apiFetch("/kyc/v2/bank", {
        method: "POST",
        body: JSON.stringify({ firebaseUid: uid, ...bank }),
      });
      // Submit for review
      await apiFetch("/kyc/v2/submit", { method: "POST", body: JSON.stringify({ firebaseUid: uid }) });
      await fetchStatus();
      setShowWizard(false);
      toast({ title: "KYC submitted!", description: "Our team will review your details within 1–3 business days." });
    } catch (err: unknown) {
      toast({ title: err instanceof Error ? err.message : "Failed", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const progress = ((step + 1) / STEPS.length) * 100;

  return (
    <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={() => navigate("/earnings")} className="p-2 rounded-full hover:bg-muted transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-serif font-bold">KYC Verification</h1>
          <p className="text-sm text-muted-foreground">Required to unlock earnings and payouts</p>
        </div>
      </div>

      {/* Step indicators */}
      <div className="space-y-3">
        <Progress value={progress} className="h-1.5" />
        <div className="flex justify-between">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            const done    = i < step;
            const current = i === step;
            return (
              <div key={s.id} className={`flex flex-col items-center gap-1 flex-1 ${i > 0 ? "border-l border-border" : ""}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${done ? "bg-green-500 text-white" : current ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                  {done ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </div>
                <span className={`text-[10px] font-medium text-center ${current ? "text-primary" : "text-muted-foreground"}`}>{s.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Step 0: Personal Info ── */}
      {step === 0 && (
        <Card className="border-none shadow-sm">
          <CardContent className="p-6 space-y-5">
            <div>
              <h2 className="font-semibold text-lg mb-1">Personal Information</h2>
              <p className="text-sm text-muted-foreground">Enter your details exactly as on your PAN card</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fullName">Full Legal Name <span className="text-destructive">*</span></Label>
              <Input id="fullName" placeholder="As on PAN card" value={personal.fullName} onChange={(e) => setPersonal({ ...personal, fullName: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pan">PAN Number <span className="text-destructive">*</span></Label>
              <Input id="pan" placeholder="ABCDE1234F" value={personal.panNumber} maxLength={10}
                onChange={(e) => setPersonal({ ...personal, panNumber: e.target.value.toUpperCase() })} className="font-mono tracking-widest" />
              <p className="text-xs text-muted-foreground">10-character alphanumeric code on your PAN card</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dob">Date of Birth <span className="text-destructive">*</span></Label>
              <Input id="dob" type="date" value={personal.dob} onChange={(e) => setPersonal({ ...personal, dob: e.target.value })}
                max={new Date(Date.now() - 18 * 365.25 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)} />
            </div>
            <Button className="w-full rounded-full" onClick={handlePersonalNext} disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Continue <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ── Step 1: Address ── */}
      {step === 1 && (
        <Card className="border-none shadow-sm">
          <CardContent className="p-6 space-y-5">
            <div>
              <h2 className="font-semibold text-lg mb-1">Residential Address</h2>
              <p className="text-sm text-muted-foreground">Current Indian address for KYC verification</p>
            </div>
            <div className="space-y-2">
              <Label>Address Line 1 <span className="text-destructive">*</span></Label>
              <Input placeholder="House no., Street, Area" value={address.addressLine1} onChange={(e) => setAddress({ ...address, addressLine1: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Address Line 2 <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Input placeholder="Landmark, Colony" value={address.addressLine2} onChange={(e) => setAddress({ ...address, addressLine2: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>City <span className="text-destructive">*</span></Label>
                <Input placeholder="Mumbai" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>State <span className="text-destructive">*</span></Label>
                <Input placeholder="Maharashtra" value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Pincode <span className="text-destructive">*</span></Label>
              <Input placeholder="400001" maxLength={6} value={address.pincode} onChange={(e) => setAddress({ ...address, pincode: e.target.value.replace(/\D/g, "") })} />
            </div>
            <div className="flex gap-3">
              <Button variant="outline" className="rounded-full flex-1" onClick={() => setStep(0)} disabled={submitting}>
                <ArrowLeft className="w-4 h-4 mr-1" /> Back
              </Button>
              <Button className="rounded-full flex-1" onClick={handleAddressNext} disabled={submitting}>
                {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Continue <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Step 2: Documents ── */}
      {step === 2 && (
        <Card className="border-none shadow-sm">
          <CardContent className="p-6 space-y-6">
            <div>
              <h2 className="font-semibold text-lg mb-1">Upload Documents</h2>
              <p className="text-sm text-muted-foreground">Clear photos required — no blur, no cutoff edges</p>
            </div>
            <DocUploader
              label="PAN Card Photo"
              hint="Photo of the front of your PAN card, clearly showing the PAN number and your name."
              docType="pan_card"
              firebaseUid={uid}
              existingName={kycStatus?.docs.find((d) => d.doc_type === "pan_card")?.file_name}
              onDone={(done) => setDocsDone((prev) => ({ ...prev, pan_card: done }))}
            />
            <DocUploader
              label="Selfie with PAN Card"
              hint="Hold your PAN card next to your face and take a clear selfie. Both your face and PAN must be visible."
              docType="selfie"
              firebaseUid={uid}
              existingName={kycStatus?.docs.find((d) => d.doc_type === "selfie")?.file_name}
              onDone={(done) => setDocsDone((prev) => ({ ...prev, selfie: done }))}
            />
            <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground space-y-1">
              <p className="font-medium">Tips for accepted photos:</p>
              <p>• Good lighting, no shadows or glare</p>
              <p>• All text on documents must be clearly readable</p>
              <p>• Files must be under 10 MB (JPG, PNG, PDF)</p>
            </div>
            <div className="flex gap-3">
              <Button variant="outline" className="rounded-full flex-1" onClick={() => setStep(1)}>
                <ArrowLeft className="w-4 h-4 mr-1" /> Back
              </Button>
              <Button className="rounded-full flex-1" onClick={handleDocsNext} disabled={!docsDone.pan_card || !docsDone.selfie}>
                Continue <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Step 3: Bank Details ── */}
      {step === 3 && (
        <Card className="border-none shadow-sm">
          <CardContent className="p-6 space-y-5">
            <div>
              <h2 className="font-semibold text-lg mb-1">Bank Account Details</h2>
              <p className="text-sm text-muted-foreground">Earnings will be transferred to this account</p>
            </div>
            <div className="space-y-2">
              <Label>Account Holder Name <span className="text-destructive">*</span></Label>
              <Input placeholder="As in bank records" value={bank.accountHolderName} onChange={(e) => setBank({ ...bank, accountHolderName: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Account Number <span className="text-destructive">*</span></Label>
              <Input placeholder="Enter account number" value={bank.accountNumber} onChange={(e) => setBank({ ...bank, accountNumber: e.target.value.replace(/\D/g, "") })} />
            </div>
            <div className="space-y-2">
              <Label>Confirm Account Number <span className="text-destructive">*</span></Label>
              <Input placeholder="Re-enter account number" value={bank.confirmAccountNumber}
                onPaste={(e) => e.preventDefault()}
                onChange={(e) => setBank({ ...bank, confirmAccountNumber: e.target.value.replace(/\D/g, "") })} />
              {bank.confirmAccountNumber && bank.confirmAccountNumber !== bank.accountNumber && (
                <p className="text-xs text-destructive">Account numbers do not match</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>IFSC Code <span className="text-destructive">*</span></Label>
              <div className="relative">
                <Input placeholder="SBIN0001234" maxLength={11} value={bank.ifscCode} className="font-mono tracking-widest uppercase"
                  onChange={(e) => setBank({ ...bank, ifscCode: e.target.value.toUpperCase() })} />
                {fetchingBank && <Loader2 className="absolute right-3 top-2.5 w-4 h-4 animate-spin text-muted-foreground" />}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Bank Name</Label>
              <Input placeholder="Auto-filled from IFSC" value={bank.bankName} onChange={(e) => setBank({ ...bank, bankName: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>UPI ID <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Input placeholder="yourname@upi" value={bank.upiId} onChange={(e) => setBank({ ...bank, upiId: e.target.value })} />
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground flex gap-2">
              <Shield className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Your bank details are encrypted and stored securely. They are only used for processing your earnings withdrawals.</span>
            </div>
            <div className="flex gap-3">
              <Button variant="outline" className="rounded-full flex-1" onClick={() => setStep(2)} disabled={submitting}>
                <ArrowLeft className="w-4 h-4 mr-1" /> Back
              </Button>
              <Button className="rounded-full flex-1" onClick={handleBankNext} disabled={submitting}>
                {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Submit for Review
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
