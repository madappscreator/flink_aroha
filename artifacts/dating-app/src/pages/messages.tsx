import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "@/lib/auth-context";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { MessageSquare, Send, ChevronLeft, Loader2, ShieldAlert } from "lucide-react";
import BlockReportMenu from "@/components/block-report-menu";
import {
  subscribeToConversations,
  subscribeToMessages,
  type FirestoreConversation,
  type FirestoreMessage,
} from "@/lib/firestore";
import { resolvePhotoUrl } from "@/lib/photo-url";

export default function Messages() {
  const { user } = useAuth();

  // ── Active conversation state ─────────────────────────────────────────────
  const [activeReceiverUid, setActiveReceiverUid] = useState<string | null>(null);
  const [activeReceiverName, setActiveReceiverName] = useState("");
  const [activeReceiverPhoto, setActiveReceiverPhoto] = useState("");

  // ── Firestore subscriptions ───────────────────────────────────────────────
  const [conversations, setConversations] = useState<FirestoreConversation[]>([]);
  const [messages, setMessages] = useState<FirestoreMessage[]>([]);
  const [convsLoading, setConvsLoading] = useState(true);
  const [msgsLoading, setMsgsLoading] = useState(false);

  // Subscribe to conversations list
  useEffect(() => {
    if (!user) return;
    setConvsLoading(true);
    const unsub = subscribeToConversations(user.uid, (convs) => {
      setConversations(convs);
      setConvsLoading(false);
    });
    return unsub;
  }, [user?.uid]);

  // Subscribe to active conversation messages
  useEffect(() => {
    if (!activeReceiverUid || !user) {
      setMessages([]);
      return;
    }
    const convId = [user.uid, activeReceiverUid].sort().join("_");
    setMsgsLoading(true);
    const unsub = subscribeToMessages(convId, (msgs) => {
      setMessages(msgs);
      setMsgsLoading(false);
    });
    return unsub;
  }, [activeReceiverUid, user?.uid]);

  // Pre-open conversation from URL params (?to=&name=&photo=)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const to = params.get("to");
    if (to) {
      setActiveReceiverUid(to);
      setActiveReceiverName(params.get("name") ? decodeURIComponent(params.get("name")!) : "User");
      setActiveReceiverPhoto(params.get("photo") ? decodeURIComponent(params.get("photo")!) : "");
    }
  }, []);

  // Scroll to bottom on new messages
  const messagesEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ── Send message ──────────────────────────────────────────────────────────
  const [newMessage, setNewMessage] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const handleSend = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user || !activeReceiverUid || isSending) return;
    const content = newMessage.trim();
    setNewMessage("");
    setSendError(null);
    setIsSending(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ senderUid: user.uid, receiverUid: activeReceiverUid, content }),
      });
      if (res.status === 400) {
        const body = await res.json().catch(() => ({}));
        setSendError(body?.error ?? "Message blocked: contact sharing not allowed.");
        setNewMessage(content); // restore message so user can edit it
      }
      // No refetch needed — Firestore onSnapshot updates in real-time.
    } catch {
      // Network errors silently ignored; Firestore subscription keeps UI consistent.
    } finally {
      setIsSending(false);
    }
  }, [newMessage, user, activeReceiverUid, isSending]);

  const openConversation = (conv: FirestoreConversation) => {
    const otherUid = conv.participants.find((p) => p !== user?.uid) ?? "";
    setActiveReceiverUid(otherUid);
    setActiveReceiverName(conv.participantNames[otherUid] ?? "User");
    setActiveReceiverPhoto(conv.participantPhotos[otherUid] ?? "");
    setSendError(null);
  };

  const closeConversation = () => {
    setActiveReceiverUid(null);
    setActiveReceiverName("");
    setActiveReceiverPhoto("");
    setMessages([]);
    setSendError(null);
    window.history.replaceState({}, "", window.location.pathname);
  };

  // ── Chat thread view ──────────────────────────────────────────────────────
  if (activeReceiverUid) {
    return (
      <div className="flex flex-col" style={{ height: "calc(100dvh - 64px)" }}>
        {/* Header */}
        <div className="h-16 border-b border-border flex items-center px-4 bg-card/90 backdrop-blur-sm shrink-0 gap-3">
          <Button variant="ghost" size="icon" className="rounded-full shrink-0" onClick={closeConversation}>
            <ChevronLeft className="w-5 h-5" />
          </Button>

          {activeReceiverPhoto ? (
            <img
              src={resolvePhotoUrl(activeReceiverPhoto)}
              alt={activeReceiverName}
              className="w-9 h-9 rounded-full object-cover shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-sm shrink-0">
              {activeReceiverName.charAt(0)}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <p className="font-semibold text-base leading-tight truncate">{activeReceiverName}</p>
            <p className="text-xs text-green-500">Active now</p>
          </div>

          <BlockReportMenu
            targetUid={activeReceiverUid}
            targetName={activeReceiverName}
            targetPhoto={activeReceiverPhoto}
            variant="chat"
            onBlock={closeConversation}
          />
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {msgsLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : messages.length > 0 ? (
            <>
              {messages.map((msg) => {
                const isMe = msg.senderUid === user?.uid;
                return (
                  <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                    {!isMe && (
                      <div className="w-7 h-7 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center mr-2 mt-auto mb-0.5 flex-shrink-0">
                        {activeReceiverName.charAt(0)}
                      </div>
                    )}
                    <div
                      className={`max-w-[72%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        isMe
                          ? "bg-gradient-to-br from-orange-400 to-violet-600 text-white rounded-br-sm"
                          : "bg-muted text-foreground rounded-bl-sm"
                      }`}
                    >
                      <p>{msg.content}</p>
                      <p className={`text-[10px] mt-1 text-right ${isMe ? "text-white/70" : "text-muted-foreground"}`}>
                        {format(msg.createdAt, "h:mm a")}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-16">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                <MessageSquare className="w-7 h-7 text-primary" />
              </div>
              <p className="font-semibold mb-1">Start a conversation</p>
              <p className="text-sm text-muted-foreground">Say hello to {activeReceiverName}!</p>
            </div>
          )}
        </div>

        {/* Blocked message error banner — visible to sender only */}
        {sendError && (
          <div className="shrink-0 mx-4 mb-1 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-sm text-red-400">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{sendError}</span>
          </div>
        )}

        {/* Input */}
        <div className="shrink-0 px-4 py-3 bg-card border-t border-border pb-safe">
          <form onSubmit={handleSend} className="flex gap-2">
            <Input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={`Message ${activeReceiverName}...`}
              className="flex-1 rounded-full bg-muted border-none h-11 px-5 text-sm"
              autoFocus
            />
            <Button
              type="submit"
              size="icon"
              className="w-11 h-11 rounded-full shrink-0 bg-gradient-to-br from-orange-400 to-violet-600 border-0 shadow-md"
              disabled={!newMessage.trim() || isSending}
            >
              {isSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4 ml-0.5" />
              )}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // ── Conversations list ────────────────────────────────────────────────────
  return (
    <div className="p-4 sm:p-6 pb-24">
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-1">
          Messages
        </h1>
        <p className="text-muted-foreground text-sm">Your conversations</p>
      </div>

      {convsLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-4 p-3">
              <Skeleton className="w-14 h-14 rounded-full flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : conversations.length > 0 ? (
        <div className="space-y-1">
          {conversations.map((conv) => {
            const otherUid = conv.participants.find((p) => p !== user?.uid) ?? "";
            const otherName = conv.participantNames[otherUid] ?? "User";
            const otherPhoto = conv.participantPhotos[otherUid] ?? "";
            return (
              <button
                key={conv.id}
                className="w-full flex items-center gap-4 p-3 rounded-2xl hover:bg-muted/50 transition-colors text-left"
                onClick={() => openConversation(conv)}
              >
                <div className="relative flex-shrink-0">
                  {otherPhoto ? (
                    <img
                      src={resolvePhotoUrl(otherPhoto)}
                      alt={otherName}
                      className="w-14 h-14 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-primary/10 text-primary font-bold text-xl flex items-center justify-center">
                      {otherName.charAt(0)}
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-baseline mb-0.5">
                    <span className="font-semibold truncate pr-2">{otherName}</span>
                    {conv.lastMessageAt && (
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {format(conv.lastMessageAt, "MMM d")}
                      </span>
                    )}
                  </div>
                  <p className="text-sm truncate text-muted-foreground">
                    {conv.lastMessage || "Say hello!"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-24 h-24 rounded-full bg-muted flex items-center justify-center mb-6">
            <MessageSquare className="w-10 h-10 text-muted-foreground" />
          </div>
          <h2 className="text-xl font-bold mb-2">No messages yet</h2>
          <p className="text-muted-foreground text-sm max-w-xs">
            Visit a profile and tap Message to start a conversation.
          </p>
        </div>
      )}
    </div>
  );
}
