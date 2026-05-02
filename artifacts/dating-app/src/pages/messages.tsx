import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import { useGetConversations, useGetMessages, useSendMessage } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/components/ui/avatar";
import { format } from "date-fns";
import { MessageSquare, Send, ChevronLeft, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import BlockReportMenu from "@/components/block-report-menu";

export default function Messages() {
  const { user } = useAuth();
  const [activeReceiverUid, setActiveReceiverUid] = useState<string | null>(null);
  const [activeReceiverName, setActiveReceiverName] = useState<string>("");
  const [activeReceiverPhoto, setActiveReceiverPhoto] = useState<string>("");
  const [newMessage, setNewMessage] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Read ?to=, ?name=, ?photo= from URL to pre-open a conversation
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const to = params.get("to");
    const name = params.get("name");
    const photo = params.get("photo");
    if (to) {
      setActiveReceiverUid(to);
      setActiveReceiverName(name ? decodeURIComponent(name) : "User");
      setActiveReceiverPhoto(photo ? decodeURIComponent(photo) : "");
    }
  }, []);

  // Conversation ID is a deterministic string from both UIDs sorted
  const activeConversationId = activeReceiverUid && user?.uid
    ? [user.uid, activeReceiverUid].sort().join("_")
    : null;

  const { data: conversations, isLoading: convsLoading, refetch: refetchConvs } = useGetConversations(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const { data: messages, isLoading: msgsLoading, refetch: refetchMsgs } = useGetMessages(
    activeConversationId || "",
    { limit: 100 },
    { query: { enabled: !!activeConversationId, refetchInterval: 5000 } }
  );

  const sendMessage = useSendMessage();

  // Scroll to bottom when messages change
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  // Supabase real-time subscription
  useEffect(() => {
    if (!activeConversationId) return;
    const channel = supabase
      .channel(`conv:${activeConversationId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "messages",
      }, () => {
        refetchMsgs();
        refetchConvs();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [activeConversationId, refetchMsgs, refetchConvs]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user || !activeReceiverUid) return;
    const content = newMessage.trim();
    setNewMessage("");
    try {
      await sendMessage.mutateAsync({
        data: {
          senderUid: user.uid,
          receiverUid: activeReceiverUid,
          content,
        },
      });
      refetchMsgs();
      refetchConvs();
    } catch (e) {
      console.error("Failed to send message", e);
    }
  };

  const selectConversation = (conv: any) => {
    setActiveReceiverUid(conv.otherUserId);
    setActiveReceiverName(conv.otherUserName);
    setActiveReceiverPhoto(conv.otherUserPhoto || "");
  };

  const closeConversation = () => {
    setActiveReceiverUid(null);
    setActiveReceiverName("");
    setActiveReceiverPhoto("");
    // Clear URL params
    window.history.replaceState({}, "", window.location.pathname);
  };

  // ─── Chat Thread View ────────────────────────────────────────────────
  if (activeReceiverUid) {
    return (
      <div className="flex flex-col" style={{ height: "calc(100dvh - 64px)" }}>
        {/* Chat Header */}
        <div className="h-16 border-b border-border flex items-center px-4 bg-card/90 backdrop-blur-sm shrink-0 gap-3">
          <Button variant="ghost" size="icon" className="rounded-full shrink-0" onClick={closeConversation}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          {activeReceiverPhoto ? (
            <img
              src={activeReceiverPhoto}
              alt={activeReceiverName}
              className="w-9 h-9 rounded-full object-cover"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-sm">
              {activeReceiverName.charAt(0)}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-base leading-tight">{activeReceiverName}</p>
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
          ) : messages && messages.length > 0 ? (
            <>
              {[...messages].reverse().map((msg) => {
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
                        {format(new Date(msg.createdAt), "h:mm a")}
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
              disabled={!newMessage.trim()}
            >
              <Send className="w-4 h-4 ml-0.5" />
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // ─── Conversations List ──────────────────────────────────────────────
  return (
    <div className="p-4 sm:p-6 pb-24">
      <div className="mb-6">
        <h1 className="text-3xl font-bold mb-1" style={{ fontFamily: "'Playfair Display', serif" }}>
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
      ) : conversations && conversations.length > 0 ? (
        <div className="space-y-1">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              className="w-full flex items-center gap-4 p-3 rounded-2xl hover:bg-muted/50 transition-colors text-left"
              onClick={() => selectConversation(conv)}
            >
              <div className="relative flex-shrink-0">
                {conv.otherUserPhoto ? (
                  <img
                    src={conv.otherUserPhoto}
                    alt={conv.otherUserName}
                    className="w-14 h-14 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-primary/10 text-primary font-bold text-xl flex items-center justify-center">
                    {conv.otherUserName.charAt(0)}
                  </div>
                )}
                {conv.unreadCount > 0 && (
                  <span className="absolute top-0 right-0 w-4 h-4 bg-primary rounded-full border-2 border-background text-[9px] text-white flex items-center justify-center font-bold">
                    {conv.unreadCount}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-baseline mb-0.5">
                  <span className="font-semibold truncate pr-2">{conv.otherUserName}</span>
                  {conv.lastMessageAt && (
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {format(new Date(conv.lastMessageAt), "MMM d")}
                    </span>
                  )}
                </div>
                <p className={`text-sm truncate ${conv.unreadCount > 0 ? "text-foreground font-medium" : "text-muted-foreground"}`}>
                  {conv.lastMessage || "Say hello!"}
                </p>
              </div>
            </button>
          ))}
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
