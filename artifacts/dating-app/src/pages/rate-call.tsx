import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { useGetMyProfile } from "@workspace/api-client-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { resolvePhotoUrl } from "@/lib/photo-url";
import { Star, Loader2, CheckCircle2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const FLAG_OPTIONS = [
  { id: "respectful",    label: "Was respectful" },
  { id: "uncomfortable", label: "Made me uncomfortable" },
  { id: "shared_contact",label: "Tried to share contact" },
] as const;

type FlagId = typeof FLAG_OPTIONS[number]["id"];

export default function RateCall() {
  const [, setLocation] = useLocation();
  const { user }        = useAuth();
  const { toast }       = useToast();

  const params     = new URLSearchParams(window.location.search);
  const callId     = params.get("callId")     || "";
  const peerUid    = params.get("peerUid")    || "";
  const peerName   = params.get("peerName")   || "Your call partner";
  const peerPhoto  = params.get("peerPhoto")  || "";
  const peerGender = params.get("peerGender") || "female";

  const { data: myProfile } = useGetMyProfile(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );
  const myGender = myProfile?.gender ?? "male";

  const [stars,     setStars]     = useState(0);
  const [hovered,   setHovered]   = useState(0);
  const [comment,   setComment]   = useState("");
  const [flags,     setFlags]     = useState<FlagId[]>([]);
  const [submitting,setSubmitting]= useState(false);
  const [done,      setDone]      = useState(false);

  const resolvedPhoto = peerPhoto ? resolvePhotoUrl(peerPhoto) : undefined;

  const toggleFlag = (id: FlagId) => {
    setFlags((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]
    );
  };

  const handleSubmit = async () => {
    if (!user || !callId || !peerUid || stars === 0) return;
    setSubmitting(true);
    try {
      await fetch("/api/ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          callId,
          ratedByUid:      user.uid,
          ratedUserUid:    peerUid,
          ratedUserGender: peerGender,
          stars,
          comment:  myGender === "male"   ? comment.trim() || undefined : undefined,
          flags:    myGender === "female" ? flags           : undefined,
        }),
      });
      setDone(true);
      setTimeout(() => setLocation("/discover"), 1800);
    } catch {
      toast({ title: "Could not save rating", variant: "destructive" });
      setSubmitting(false);
    }
  };

  const handleSkip = () => setLocation("/discover");

  if (done) {
    return (
      <div className="fixed inset-0 bg-background flex flex-col items-center justify-center gap-4 z-50">
        <CheckCircle2 className="w-16 h-16 text-green-500" />
        <p className="text-xl font-semibold">Thanks for the feedback!</p>
      </div>
    );
  }

  const displayStars = hovered || stars;

  return (
    <div className="fixed inset-0 bg-background flex flex-col items-center justify-center z-50 p-6">
      <div className="w-full max-w-sm flex flex-col items-center gap-6">

        {/* Avatar + name */}
        <div className="flex flex-col items-center gap-3">
          <Avatar className="w-20 h-20 border-4 border-border shadow-lg">
            <AvatarImage src={resolvedPhoto} />
            <AvatarFallback className="text-2xl font-serif bg-primary/10">
              {peerName[0]?.toUpperCase() ?? "?"}
            </AvatarFallback>
          </Avatar>
          <div className="text-center">
            <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Rate your call with</p>
            <h2 className="text-2xl font-serif font-bold">{peerName}</h2>
          </div>
        </div>

        {/* Stars */}
        <div className="flex items-center gap-2">
          {[1, 2, 3, 4, 5].map((s) => (
            <button
              key={s}
              onMouseEnter={() => setHovered(s)}
              onMouseLeave={() => setHovered(0)}
              onClick={() => setStars(s)}
              className="transition-transform hover:scale-110 focus:outline-none"
              aria-label={`${s} star${s > 1 ? "s" : ""}`}
            >
              <Star
                className="w-10 h-10 transition-colors"
                fill={displayStars >= s ? "#f59e0b" : "none"}
                stroke={displayStars >= s ? "#f59e0b" : "currentColor"}
                strokeWidth={1.5}
              />
            </button>
          ))}
        </div>

        {stars > 0 && (
          <p className="text-sm text-muted-foreground -mt-2">
            {["", "Poor", "Fair", "Good", "Great", "Excellent"][stars]}
          </p>
        )}

        {/* Man → optional comment */}
        {myGender === "male" && (
          <div className="w-full">
            <Textarea
              placeholder="Leave a comment (optional)"
              maxLength={100}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="resize-none rounded-2xl text-sm"
              rows={3}
            />
            <p className="text-xs text-muted-foreground text-right mt-1">{comment.length}/100</p>
          </div>
        )}

        {/* Woman → flag chips */}
        {myGender === "female" && (
          <div className="w-full flex flex-col gap-2">
            <p className="text-sm text-muted-foreground text-center">How was the interaction?</p>
            <div className="flex flex-wrap justify-center gap-2">
              {FLAG_OPTIONS.map((opt) => {
                const active = flags.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    onClick={() => toggleFlag(opt.id)}
                    className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted text-muted-foreground border-border hover:bg-muted/80"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="w-full flex flex-col gap-3">
          <Button
            onClick={handleSubmit}
            disabled={stars === 0 || submitting}
            className="w-full h-12 rounded-full text-base font-semibold bg-gradient-to-r from-orange-400 to-violet-600 border-0 text-white"
          >
            {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : "Submit Rating"}
          </Button>
          <Button
            variant="ghost"
            onClick={handleSkip}
            disabled={submitting}
            className="w-full text-muted-foreground"
          >
            Skip
          </Button>
        </div>
      </div>
    </div>
  );
}
