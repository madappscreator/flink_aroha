import { useState, useEffect } from "react";
import { Ban, Flag, MoreVertical, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth-context";
import {
  blockUser,
  unblockUser,
  isUserBlocked,
  submitReport,
  REPORT_REASON_LABELS,
  type ReportReason,
} from "@/lib/firestore";

interface BlockReportMenuProps {
  targetUid: string;
  targetName: string;
  targetPhoto?: string;
  /** "chat" renders a single MoreVertical icon button with a dropdown.
   *  "profile" renders a standalone MoreVertical button (placed top-right on profile page). */
  variant?: "chat" | "profile";
  /** Called after a block is confirmed — use to navigate away or refresh. */
  onBlock?: () => void;
}

const REASONS = Object.entries(REPORT_REASON_LABELS) as [ReportReason, string][];

export default function BlockReportMenu({
  targetUid,
  targetName,
  targetPhoto,
  variant = "chat",
  onBlock,
}: BlockReportMenuProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [blocked, setBlocked] = useState(false);
  const [blockDialog, setBlockDialog] = useState(false);
  const [reportDialog, setReportDialog] = useState(false);
  const [reportDone, setReportDone] = useState(false);
  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) return;
    isUserBlocked(user.uid, targetUid).then(setBlocked);
  }, [user, targetUid]);

  const handleBlock = async () => {
    if (!user) return;
    setSubmitting(true);
    try {
      if (blocked) {
        await unblockUser(user.uid, targetUid);
        setBlocked(false);
        toast({ title: `${targetName} unblocked` });
      } else {
        await blockUser(user.uid, {
          uid: targetUid,
          displayName: targetName,
          photoUrl: targetPhoto,
        });
        setBlocked(true);
        toast({ title: `${targetName} blocked`, description: "They can no longer contact you." });
        onBlock?.();
      }
    } catch {
      toast({ title: "Something went wrong", variant: "destructive" });
    } finally {
      setSubmitting(false);
      setBlockDialog(false);
    }
  };

  const handleReport = async () => {
    if (!user || !selectedReason) return;
    setSubmitting(true);
    try {
      await submitReport({
        reporterUid: user.uid,
        reportedUid: targetUid,
        reason: selectedReason,
        description,
      });
      setReportDone(true);
    } catch {
      toast({ title: "Could not submit report. Please try again.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const resetReport = () => {
    setReportDialog(false);
    setReportDone(false);
    setSelectedReason(null);
    setDescription("");
    setSubmitting(false);
  };

  const triggerButton =
    variant === "chat" ? (
      <Button variant="ghost" size="icon" className="rounded-full w-9 h-9 shrink-0">
        <MoreVertical className="w-5 h-5" />
      </Button>
    ) : (
      <Button
        variant="ghost"
        size="icon"
        className="absolute top-4 right-4 z-20 bg-black/30 hover:bg-black/50 text-white rounded-full backdrop-blur-sm w-10 h-10"
      >
        <MoreVertical className="w-5 h-5" />
      </Button>
    );

  return (
    <>
      {/* ── Trigger + Dropdown ── */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{triggerButton}</DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem
            className="gap-2 cursor-pointer"
            onClick={() => setBlockDialog(true)}
          >
            <Ban className="w-4 h-4 text-muted-foreground" />
            {blocked ? `Unblock ${targetName}` : `Block ${targetName}`}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="gap-2 cursor-pointer text-destructive focus:text-destructive"
            onClick={() => setReportDialog(true)}
          >
            <Flag className="w-4 h-4" />
            Report {targetName}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* ── Block Confirmation Dialog ── */}
      <Dialog open={blockDialog} onOpenChange={setBlockDialog}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ban className="w-5 h-5 text-destructive" />
              {blocked ? "Unblock" : "Block"} {targetName}?
            </DialogTitle>
            <DialogDescription>
              {blocked
                ? `${targetName} will be able to message and call you again.`
                : `${targetName} won't be able to message you, call you, or see your profile.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setBlockDialog(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              variant={blocked ? "default" : "destructive"}
              onClick={handleBlock}
              disabled={submitting}
            >
              {submitting ? "Please wait…" : blocked ? "Unblock" : "Block"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Report Dialog ── */}
      <Dialog
        open={reportDialog}
        onOpenChange={(open) => {
          if (!open) resetReport();
        }}
      >
        <DialogContent className="sm:max-w-md">
          {reportDone ? (
            <div className="py-6 flex flex-col items-center text-center gap-4">
              <div className="w-14 h-14 rounded-full bg-green-500/10 flex items-center justify-center">
                <ShieldAlert className="w-7 h-7 text-green-500" />
              </div>
              <div>
                <h3 className="text-lg font-semibold mb-1">Report submitted</h3>
                <p className="text-sm text-muted-foreground">
                  Our team will review within 24 hours.
                </p>
              </div>
              <Button className="rounded-full w-full" onClick={resetReport}>
                Done
              </Button>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Flag className="w-5 h-5 text-destructive" />
                  Report {targetName}
                </DialogTitle>
                <DialogDescription>
                  Select a reason. Reports are confidential.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2 mt-1">
                {REASONS.map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => setSelectedReason(value)}
                    className={`w-full text-left px-4 py-3 rounded-xl text-sm border transition-all ${
                      selectedReason === value
                        ? "border-primary bg-primary/5 text-primary font-medium"
                        : "border-border hover:bg-muted/50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {selectedReason === "other" && (
                <Textarea
                  placeholder="Describe what happened (optional)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-2 resize-none rounded-xl"
                  rows={3}
                />
              )}

              <DialogFooter className="flex-row gap-2 sm:justify-end mt-2">
                <Button variant="outline" onClick={resetReport} disabled={submitting}>
                  Cancel
                </Button>
                <Button
                  onClick={handleReport}
                  disabled={!selectedReason || submitting}
                  className="bg-destructive hover:bg-destructive/90 text-white"
                >
                  {submitting ? "Submitting…" : "Submit Report"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
