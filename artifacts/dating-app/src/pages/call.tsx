import { useEffect, useState, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { useEndCall } from "@workspace/api-client-react";
import AgoraRTC, { IAgoraRTCClient, ICameraVideoTrack, IMicrophoneAudioTrack } from "agora-rtc-sdk-ng";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PhoneOff, Video, VideoOff, Mic, MicOff, Loader2 } from "lucide-react";
import { ENV } from "@/lib/env";
import { useToast } from "@/hooks/use-toast";
import { useCallSignaling } from "@/lib/incoming-call";
import { resolvePhotoUrl } from "@/lib/photo-url";

export default function Call() {
  const { channelName } = useParams<{ channelName: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const { onCallDeclined } = useCallSignaling();

  // URL params (parsed once on mount, stable for effect deps)
  const params = useRef<URLSearchParams>(new URLSearchParams(window.location.search));
  const token = params.current.get("token") || "";
  const callId = params.current.get("callId") || "";
  const agoraUid = parseInt(params.current.get("agoraUid") || "0", 10);
  const peerName = params.current.get("peerName") || "";
  const peerPhoto = params.current.get("peerPhoto") || "";
  const isRandom = params.current.get("random") === "1";
  const maxSeconds = parseInt(params.current.get("maxSeconds") || "0", 10);

  const [client, setClient] = useState<IAgoraRTCClient | null>(null);
  const [localAudioTrack, setLocalAudioTrack] = useState<IMicrophoneAudioTrack | null>(null);
  const [localVideoTrack, setLocalVideoTrack] = useState<ICameraVideoTrack | null>(null);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [hasRemoteJoined, setHasRemoteJoined] = useState(false);

  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [duration, setDuration] = useState(0);
  const [hasJoined, setHasJoined] = useState(false);

  const localVideoRef = useRef<HTMLDivElement>(null);
  const remoteVideoRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const endingRef = useRef(false);

  const endCallMutation = useEndCall();

  // Listen for "call_declined" from the receiver
  useEffect(() => {
    const off = onCallDeclined((p) => {
      if (p.callId !== callId) return;
      console.log("[Call] Peer declined", p);
      toast({
        title: "Call declined",
        description: `${peerName || "User"} declined the call.`,
        variant: "destructive",
      });
      handleEndCall(true);
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId, peerName]);

  // Auto-end after max duration (random calls)
  useEffect(() => {
    if (!maxSeconds || !hasJoined) return;
    if (duration >= maxSeconds) {
      console.log("[Call] Max duration reached, ending");
      handleEndCall();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration, maxSeconds, hasJoined]);

  useEffect(() => {
    if (!channelName || !token || !user || !agoraUid) {
      console.warn("[Call] Missing required params", {
        hasChannel: !!channelName,
        hasToken: !!token,
        hasUser: !!user,
        agoraUid,
      });
      return;
    }

    const initAgora = async () => {
      console.log("[Call] Initializing Agora", { channelName, agoraUid, callId });
      const agoraClient = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
      setClient(agoraClient);

      agoraClient.on("user-joined", (remoteUser) => {
        console.log("[Call] user-joined", remoteUser.uid);
        setHasRemoteJoined(true);
      });

      agoraClient.on("user-published", async (remoteUser, mediaType) => {
        console.log("[Call] user-published", remoteUser.uid, mediaType);
        await agoraClient.subscribe(remoteUser, mediaType);
        if (mediaType === "video") {
          setHasRemoteVideo(true);
          const remoteVideoTrack = remoteUser.videoTrack;
          if (remoteVideoRef.current && remoteVideoTrack) {
            remoteVideoTrack.play(remoteVideoRef.current);
          }
        }
        if (mediaType === "audio") {
          const remoteAudioTrack = remoteUser.audioTrack;
          remoteAudioTrack?.play();
        }
      });

      agoraClient.on("user-unpublished", (remoteUser, mediaType) => {
        console.log("[Call] user-unpublished", remoteUser.uid, mediaType);
        if (mediaType === "video") setHasRemoteVideo(false);
      });

      agoraClient.on("user-left", (remoteUser) => {
        console.log("[Call] user-left", remoteUser.uid);
        setHasRemoteJoined(false);
        setHasRemoteVideo(false);
        if (hasJoined && !endingRef.current) {
          handleEndCall();
        }
      });

      try {
        // CRITICAL: must join with the SAME numeric uid the token was built for.
        await agoraClient.join(ENV.AGORA_APP_ID || "", channelName, token, agoraUid);
        console.log("[Call] Joined channel as uid", agoraUid);
        setHasJoined(true);

        const audioTrack = await AgoraRTC.createMicrophoneAudioTrack();
        const videoTrack = await AgoraRTC.createCameraVideoTrack();

        setLocalAudioTrack(audioTrack);
        setLocalVideoTrack(videoTrack);

        await agoraClient.publish([audioTrack, videoTrack]);
        console.log("[Call] Published local tracks");

        if (localVideoRef.current) {
          videoTrack.play(localVideoRef.current);
        }

        timerRef.current = setInterval(() => {
          setDuration((prev) => prev + 1);
        }, 1000);
      } catch (error) {
        console.error("[Call] Agora init error", error);
        toast({
          title: "Could not connect call",
          description: String((error as Error)?.message || error),
          variant: "destructive",
        });
        setLocation("/discover");
      }
    };

    initAgora();

    return () => {
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, token, user, agoraUid]);

  const cleanup = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    localAudioTrack?.close();
    localVideoTrack?.close();
    if (client && hasJoined) {
      try {
        await client.unpublish();
        await client.leave();
      } catch (e) {
        // ignore cleanup errors
      }
    }
  };

  const handleEndCall = async (skipReport = false) => {
    if (endingRef.current) return;
    endingRef.current = true;
    await cleanup();
    if (callId && !skipReport) {
      try {
        await endCallMutation.mutateAsync({
          data: { callId, durationSeconds: duration },
        });
      } catch (e) {
        // ignore
      }
    }
    setLocation("/discover");
  };

  const toggleMic = () => {
    if (localAudioTrack) {
      localAudioTrack.setMuted(!isMuted);
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = () => {
    if (localVideoTrack) {
      localVideoTrack.setMuted(!isVideoOff);
      setIsVideoOff(!isVideoOff);
    }
  };

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const remainingSeconds = maxSeconds > 0 ? Math.max(0, maxSeconds - duration) : null;
  const resolvedPeerPhoto = peerPhoto ? resolvePhotoUrl(peerPhoto) : undefined;

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Remote Video (Full Screen) */}
      <div className="flex-1 relative">
        <div
          ref={remoteVideoRef}
          className="absolute inset-0 bg-zinc-900 flex items-center justify-center"
        >
          {!hasRemoteVideo && (
            <div className="text-white/80 flex flex-col items-center gap-4 px-6 text-center">
              <div className="relative">
                {!hasRemoteJoined && (
                  <div className="absolute inset-0 rounded-full bg-primary/40 animate-ping" />
                )}
                <Avatar className="w-28 h-28 border-4 border-white/20 relative">
                  <AvatarImage src={resolvedPeerPhoto} />
                  <AvatarFallback className="bg-primary/20 text-3xl text-white">
                    {peerName?.[0]?.toUpperCase() ?? "?"}
                  </AvatarFallback>
                </Avatar>
              </div>
              <div>
                <p className="text-2xl font-serif font-bold" data-testid="text-peer-name">
                  {peerName || "Connecting…"}
                </p>
                <p className="text-sm text-white/60 flex items-center gap-2 justify-center mt-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {hasRemoteJoined ? "Connecting video…" : isRandom ? "Ringing…" : "Calling…"}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Local Video (Floating) */}
        <div
          ref={localVideoRef}
          className="absolute top-6 right-6 w-24 h-36 md:w-32 md:h-48 bg-zinc-800 rounded-xl overflow-hidden border-2 border-white/20 shadow-2xl z-10"
        />

        {/* Top Bar Info */}
        <div className="absolute top-6 left-6 z-10 bg-black/40 backdrop-blur-md rounded-full px-4 py-2 border border-white/10 flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          <span className="text-white font-mono">{formatDuration(duration)}</span>
          {remainingSeconds !== null && (
            <span className="text-white/70 text-xs">· {remainingSeconds}s left</span>
          )}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="h-24 bg-gradient-to-t from-black to-transparent flex items-center justify-center gap-6 pb-6 px-6">
        <Button
          variant="outline"
          size="icon"
          className={`w-14 h-14 rounded-full border-white/20 bg-white/10 hover:bg-white/20 text-white ${isMuted ? "bg-red-500/20 text-red-500 border-red-500/50" : ""}`}
          onClick={toggleMic}
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </Button>

        <Button
          variant="destructive"
          size="icon"
          className="w-16 h-16 rounded-full shadow-[0_0_20px_rgba(239,68,68,0.5)] hover:bg-red-600 transition-transform hover:scale-105"
          onClick={() => handleEndCall()}
          data-testid="button-end-call"
        >
          <PhoneOff className="w-7 h-7" />
        </Button>

        <Button
          variant="outline"
          size="icon"
          className={`w-14 h-14 rounded-full border-white/20 bg-white/10 hover:bg-white/20 text-white ${isVideoOff ? "bg-red-500/20 text-red-500 border-red-500/50" : ""}`}
          onClick={toggleVideo}
        >
          {isVideoOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
        </Button>
      </div>
    </div>
  );
}
