import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import AgoraRTC, {
  IAgoraRTCClient,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
} from "agora-rtc-sdk-ng";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Loader2,
  Sparkles,
  Heart,
  ArrowRight,
  WifiOff,
  Users,
} from "lucide-react";
import { resolvePhotoUrl } from "@/lib/photo-url";

const GUEST_KEY = "guestCallUsed";

type Status =
  | "ready"
  | "already_used"
  | "starting"
  | "waiting"
  | "connected"
  | "ended"
  | "no_hosts"
  | "error";

interface MatchData {
  token: string;
  channelName: string;
  appId: string;
  agoraUid: number;
  hostName: string;
  hostPhoto: string | null;
  durationSeconds: number;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function BrandHeader() {
  return (
    <div className="flex items-center gap-2 p-5">
      <img src="/logo-icon.png" alt="Flink Aroha" className="w-8 h-8 rounded-xl object-cover" />
      <span
        className="font-bold text-base"
        style={{
          background: "linear-gradient(90deg,#FF8A00,#FF3D6D,#D100FF)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
        }}
      >
        Flink Aroha
      </span>
    </div>
  );
}

function ReadyScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: "linear-gradient(160deg,#0A0015,#1F0038)" }}>
      <BrandHeader />
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-8">
        <div
          className="w-28 h-28 rounded-full flex items-center justify-center shadow-2xl"
          style={{ background: "linear-gradient(135deg,#FF8A00,#FF3D6D,#D100FF)" }}
        >
          <Video className="w-14 h-14 text-white" />
        </div>
        <div className="space-y-3">
          <h1 className="text-4xl font-bold text-white">Try a Free Call</h1>
          <p className="text-white/60 text-lg leading-relaxed max-w-xs">
            Connect with a real person on a 30-second video call — no account needed.
          </p>
        </div>
        <div className="space-y-3 w-full max-w-sm">
          <Button
            className="w-full h-14 text-lg font-bold rounded-2xl border-0 shadow-2xl shadow-pink-600/30"
            style={{ background: "linear-gradient(90deg,#FF8A00,#FF3D6D,#D100FF)" }}
            onClick={onStart}
          >
            <Video className="w-5 h-5 mr-2" />
            Start Free Call
          </Button>
          <p className="text-white/30 text-xs">
            Your camera &amp; microphone will be requested. 1 free call per device.
          </p>
        </div>
        <div className="flex items-center gap-6 text-white/40 text-sm">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            30 seconds free
          </div>
          <div className="flex items-center gap-1.5">
            <Heart className="w-4 h-4" />
            Real people
          </div>
          <div className="flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            No account needed
          </div>
        </div>
      </div>
    </div>
  );
}

function SignupCTA({ reason }: { reason: "used" | "ended" | "no_hosts" }) {
  const [, setLocation] = useLocation();

  const messages = {
    ended: {
      icon: <Heart className="w-14 h-14 text-white" />,
      title: "Your free call ended!",
      body: "Create a free account to keep connecting — unlimited calls, gifts, and more await you.",
      cta: "Create Free Account",
    },
    used: {
      icon: <Sparkles className="w-14 h-14 text-white" />,
      title: "You've used your free call",
      body: "Sign up to unlock unlimited calls and never miss a connection again.",
      cta: "Create Free Account",
    },
    no_hosts: {
      icon: <WifiOff className="w-14 h-14 text-white" />,
      title: "No hosts online right now",
      body: "Create an account and we'll notify you when someone is available to connect.",
      cta: "Sign Up & Get Notified",
    },
  };

  const { icon, title, body, cta } = messages[reason];

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "linear-gradient(160deg,#0A0015,#1F0038)" }}>
      <BrandHeader />
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-8">
        <div
          className="w-28 h-28 rounded-full flex items-center justify-center shadow-2xl"
          style={{ background: "linear-gradient(135deg,#FF8A00,#FF3D6D,#D100FF)" }}
        >
          {icon}
        </div>
        <div className="space-y-3">
          <h1 className="text-4xl font-bold text-white">{title}</h1>
          <p className="text-white/60 text-lg leading-relaxed max-w-sm">{body}</p>
        </div>
        <div className="space-y-3 w-full max-w-sm">
          <Button
            className="w-full h-14 text-lg font-bold rounded-2xl border-0 shadow-2xl shadow-pink-600/30"
            style={{ background: "linear-gradient(90deg,#FF8A00,#FF3D6D,#D100FF)" }}
            onClick={() => setLocation("/auth/login")}
          >
            {cta}
            <ArrowRight className="w-5 h-5 ml-2" />
          </Button>
          <Button
            variant="ghost"
            className="w-full text-white/40 hover:text-white/60"
            onClick={() => setLocation("/landing")}
          >
            Back to home
          </Button>
        </div>
        <p className="text-white/25 text-xs max-w-xs">
          100% free to join. No credit card required.
        </p>
      </div>
    </div>
  );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-6"
      style={{ background: "linear-gradient(160deg,#0A0015,#1F0038)" }}>
      <BrandHeader />
      <WifiOff className="w-16 h-16 text-white/30" />
      <div>
        <h2 className="text-2xl font-bold text-white mb-2">Something went wrong</h2>
        <p className="text-white/50 text-sm">{message}</p>
      </div>
      <Button
        variant="outline"
        className="border-white/20 text-white/70 hover:bg-white/10"
        onClick={onRetry}
      >
        Go back
      </Button>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function GuestCall() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<Status>("ready");
  const [errorMsg, setErrorMsg] = useState("");
  const [matchData, setMatchData] = useState<MatchData | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const clientRef        = useRef<IAgoraRTCClient | null>(null);
  const audioRef         = useRef<IMicrophoneAudioTrack | null>(null);
  const videoRef         = useRef<ICameraVideoTrack | null>(null);
  const localVideoRef    = useRef<HTMLDivElement>(null);
  const remoteVideoRef   = useRef<HTMLDivElement>(null);
  const timerRef         = useRef<ReturnType<typeof setInterval> | null>(null);
  const waitTimerRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasRemoteRef     = useRef(false);
  const endingRef        = useRef(false);

  // Check localStorage on mount
  useEffect(() => {
    if (localStorage.getItem(GUEST_KEY)) {
      setStatus("already_used");
    }
  }, []);

  const cleanup = useCallback(async () => {
    if (timerRef.current)    clearInterval(timerRef.current);
    if (waitTimerRef.current) clearTimeout(waitTimerRef.current);
    timerRef.current    = null;
    waitTimerRef.current = null;
    try {
      audioRef.current?.stop();
      audioRef.current?.close();
      videoRef.current?.stop();
      videoRef.current?.close();
      await clientRef.current?.leave();
    } catch { /* non-fatal */ }
    audioRef.current  = null;
    videoRef.current  = null;
    clientRef.current = null;
  }, []);

  const handleEndCall = useCallback(async () => {
    if (endingRef.current) return;
    endingRef.current = true;
    await cleanup();
    setStatus("ended");
  }, [cleanup]);

  useEffect(() => {
    return () => { cleanup(); };
  }, [cleanup]);

  const startCall = async () => {
    localStorage.setItem(GUEST_KEY, "1");
    setStatus("starting");
    endingRef.current = false;

    try {
      const res = await fetch("/api/guest-call/match", { method: "POST" });
      if (!res.ok) {
        const data = await res.json() as { error?: string; alreadyUsed?: boolean };
        if (res.status === 429 || data.alreadyUsed) { setStatus("already_used"); return; }
        if (res.status === 404)                      { setStatus("no_hosts");     return; }
        throw new Error(data.error || "Could not connect");
      }

      const match = (await res.json()) as MatchData;
      setMatchData(match);
      setSecondsLeft(match.durationSeconds);

      // ── Init Agora ──────────────────────────────────────────────────────
      const agoraClient = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
      clientRef.current = agoraClient;

      agoraClient.on("user-published", async (remoteUser, mediaType) => {
        await agoraClient.subscribe(remoteUser, mediaType);
        if (mediaType === "video" && remoteVideoRef.current) {
          remoteUser.videoTrack?.play(remoteVideoRef.current);
          setHasRemoteVideo(true);
          hasRemoteRef.current = true;
          setStatus("connected");
          if (waitTimerRef.current) {
            clearTimeout(waitTimerRef.current);
            waitTimerRef.current = null;
          }
        }
        if (mediaType === "audio") remoteUser.audioTrack?.play();
      });

      agoraClient.on("user-unpublished", (_user, mediaType) => {
        if (mediaType === "video") setHasRemoteVideo(false);
      });

      agoraClient.on("user-left", () => { handleEndCall(); });

      await agoraClient.join(match.appId, match.channelName, match.token, match.agoraUid);

      const [audioTrack, videoTrack] = await AgoraRTC.createMicrophoneAndCameraTracks();
      audioRef.current = audioTrack;
      videoRef.current = videoTrack;

      if (localVideoRef.current) videoTrack.play(localVideoRef.current);
      await agoraClient.publish([audioTrack, videoTrack]);

      setStatus("waiting");

      // ── Countdown timer ─────────────────────────────────────────────────
      let secs = match.durationSeconds;
      timerRef.current = setInterval(() => {
        secs -= 1;
        setSecondsLeft(secs);
        if (secs <= 0) {
          clearInterval(timerRef.current!);
          timerRef.current = null;
          handleEndCall();
        }
      }, 1_000);

      // Auto-end if host doesn't join within 20 s
      waitTimerRef.current = setTimeout(() => {
        if (!hasRemoteRef.current) handleEndCall();
      }, 20_000);

    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      setErrorMsg(msg);
      setStatus("error");
      await cleanup();
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    audioRef.current.setEnabled(isMuted);
    setIsMuted((m) => !m);
  };

  const toggleVideo = () => {
    if (!videoRef.current) return;
    videoRef.current.setEnabled(isVideoOff);
    setIsVideoOff((v) => !v);
  };

  const formatTime = (s: number) => {
    const m = Math.floor(Math.max(0, s) / 60);
    const r = Math.max(0, s) % 60;
    return `${m}:${r.toString().padStart(2, "0")}`;
  };

  // ── Screen routing ───────────────────────────────────────────────────────
  if (status === "ready")        return <ReadyScreen onStart={startCall} />;
  if (status === "already_used") return <SignupCTA reason="used" />;
  if (status === "no_hosts")     return <SignupCTA reason="no_hosts" />;
  if (status === "ended")        return <SignupCTA reason="ended" />;
  if (status === "error")        return <ErrorScreen message={errorMsg} onRetry={() => setLocation("/users")} />;

  // ── In-call view (starting | waiting | connected) ────────────────────────
  return (
    <div className="relative w-full h-dvh bg-black overflow-hidden">

      {/* Remote video full-screen */}
      <div ref={remoteVideoRef} className="absolute inset-0 w-full h-full" />

      {/* Waiting / connecting overlay */}
      {!hasRemoteVideo && matchData && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black/75">
          <Avatar className="w-24 h-24 border-4 border-white/20 shadow-2xl">
            {matchData.hostPhoto ? (
              <AvatarFallback className="text-3xl bg-white/10 text-white">
                {matchData.hostName.charAt(0)}
              </AvatarFallback>
            ) : (
              <AvatarFallback className="text-3xl bg-white/10 text-white">
                {matchData.hostName.charAt(0)}
              </AvatarFallback>
            )}
            {matchData.hostPhoto && (
              <img
                src={resolvePhotoUrl(matchData.hostPhoto)}
                alt={matchData.hostName}
                className="absolute inset-0 w-full h-full object-cover rounded-full"
              />
            )}
          </Avatar>
          <p className="text-white font-semibold text-xl">{matchData.hostName}</p>
          <div className="flex items-center gap-2 text-white/50">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-sm">Connecting…</span>
          </div>
        </div>
      )}

      {/* Local video PiP */}
      <div
        ref={localVideoRef}
        className="absolute top-4 right-4 w-28 h-40 rounded-2xl overflow-hidden border-2 border-white/20 shadow-2xl bg-zinc-900"
      />

      {/* Top bar */}
      <div className="absolute top-0 left-0 right-0 p-4 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent pointer-events-none">
        <div className="flex items-center gap-2">
          <img src="/logo-icon.png" alt="Flink Aroha" className="w-7 h-7 rounded-lg" />
          <span className="text-white/60 text-sm font-medium">Free Trial Call</span>
        </div>
        {(status === "waiting" || status === "connected") && (
          <div className="bg-black/50 backdrop-blur-sm rounded-full px-4 py-1.5 border border-white/15 pointer-events-auto">
            <span
              className={`font-mono font-bold text-sm ${secondsLeft <= 10 ? "text-red-400" : "text-white"}`}
            >
              {formatTime(secondsLeft)}
            </span>
          </div>
        )}
      </div>

      {/* Starting overlay */}
      {status === "starting" && (
        <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center gap-5">
          <div
            className="w-20 h-20 rounded-full flex items-center justify-center"
            style={{ background: "linear-gradient(135deg,#FF8A00,#FF3D6D,#D100FF)" }}
          >
            <Loader2 className="w-10 h-10 text-white animate-spin" />
          </div>
          <p className="text-white/70 text-sm">Finding a match…</p>
        </div>
      )}

      {/* Controls */}
      <div className="absolute bottom-10 left-0 right-0 flex items-center justify-center gap-6">
        <button
          onClick={toggleMute}
          className="w-14 h-14 rounded-full bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white active:scale-95 transition-transform"
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </button>

        <button
          onClick={handleEndCall}
          className="w-16 h-16 rounded-full bg-red-500 flex items-center justify-center text-white shadow-xl shadow-red-500/40 active:scale-95 transition-transform"
        >
          <PhoneOff className="w-7 h-7" />
        </button>

        <button
          onClick={toggleVideo}
          className="w-14 h-14 rounded-full bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white active:scale-95 transition-transform"
        >
          {isVideoOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
        </button>
      </div>

      {/* Sign-up nudge during call */}
      {status === "connected" && secondsLeft <= 15 && (
        <div className="absolute bottom-28 left-4 right-4">
          <div
            className="rounded-2xl p-4 border border-white/10"
            style={{ background: "linear-gradient(135deg,rgba(255,61,109,0.25),rgba(209,0,255,0.15))" }}
          >
            <p className="text-white font-semibold text-sm text-center">
              {secondsLeft}s left — sign up for unlimited calls!
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
