import { useEffect, useState, useRef } from "react";
import { useParams, useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { useEndCall } from "@workspace/api-client-react";
import AgoraRTC, { IAgoraRTCClient, ICameraVideoTrack, IMicrophoneAudioTrack } from "agora-rtc-sdk-ng";
import { Button } from "@/components/ui/button";
import { PhoneOff, Video, VideoOff, Mic, MicOff, Loader2 } from "lucide-react";
import { ENV } from "@/lib/env";

export default function Call() {
  const { channelName } = useParams<{ channelName: string }>();
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  
  // URL params for token and callId
  const [token, setToken] = useState<string>("");
  const [callId, setCallId] = useState<string>("");

  const [client, setClient] = useState<IAgoraRTCClient | null>(null);
  const [localAudioTrack, setLocalAudioTrack] = useState<IMicrophoneAudioTrack | null>(null);
  const [localVideoTrack, setLocalVideoTrack] = useState<ICameraVideoTrack | null>(null);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [duration, setDuration] = useState(0);
  const [hasJoined, setHasJoined] = useState(false);

  const localVideoRef = useRef<HTMLDivElement>(null);
  const remoteVideoRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout>();

  const endCallMutation = useEndCall();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get("token") || "");
    setCallId(params.get("callId") || "");
  }, []);

  useEffect(() => {
    if (!channelName || !token || !user) return;

    const initAgora = async () => {
      const agoraClient = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
      setClient(agoraClient);

      agoraClient.on("user-published", async (remoteUser, mediaType) => {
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
        if (mediaType === "video") setHasRemoteVideo(false);
      });

      try {
        await agoraClient.join(ENV.AGORA_APP_ID || "", channelName, token, user.uid);
        setHasJoined(true);
        
        const audioTrack = await AgoraRTC.createMicrophoneAudioTrack();
        const videoTrack = await AgoraRTC.createCameraVideoTrack();
        
        setLocalAudioTrack(audioTrack);
        setLocalVideoTrack(videoTrack);

        await agoraClient.publish([audioTrack, videoTrack]);

        if (localVideoRef.current) {
          videoTrack.play(localVideoRef.current);
        }

        // Start timer
        timerRef.current = setInterval(() => {
          setDuration(prev => prev + 1);
        }, 1000);

      } catch (error) {
        console.error("Agora init error", error);
        setLocation("/discover");
      }
    };

    initAgora();

    return () => {
      cleanup();
    };
  }, [channelName, token, user]);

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

  const handleEndCall = async () => {
    await cleanup();
    if (callId) {
      try {
        await endCallMutation.mutateAsync({
          data: { callId, durationSeconds: duration }
        });
      } catch (e) {}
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
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col">
      {/* Remote Video (Full Screen) */}
      <div className="flex-1 relative">
        <div 
          ref={remoteVideoRef} 
          className="absolute inset-0 bg-zinc-900 flex items-center justify-center"
        >
          {!hasRemoteVideo && (
            <div className="text-white/50 flex flex-col items-center">
              <Loader2 className="w-8 h-8 animate-spin mb-2" />
              <p>Waiting for user to join...</p>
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
        </div>
      </div>

      {/* Controls Bar */}
      <div className="h-24 bg-gradient-to-t from-black to-transparent flex items-center justify-center gap-6 pb-6 px-6">
        <Button 
          variant="outline" 
          size="icon" 
          className={`w-14 h-14 rounded-full border-white/20 bg-white/10 hover:bg-white/20 text-white ${isMuted ? 'bg-red-500/20 text-red-500 border-red-500/50' : ''}`}
          onClick={toggleMic}
        >
          {isMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
        </Button>
        
        <Button 
          variant="destructive" 
          size="icon" 
          className="w-16 h-16 rounded-full shadow-[0_0_20px_rgba(239,68,68,0.5)] hover:bg-red-600 transition-transform hover:scale-105"
          onClick={handleEndCall}
        >
          <PhoneOff className="w-7 h-7" />
        </Button>

        <Button 
          variant="outline" 
          size="icon" 
          className={`w-14 h-14 rounded-full border-white/20 bg-white/10 hover:bg-white/20 text-white ${isVideoOff ? 'bg-red-500/20 text-red-500 border-red-500/50' : ''}`}
          onClick={toggleVideo}
        >
          {isVideoOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
        </Button>
      </div>
    </div>
  );
}
