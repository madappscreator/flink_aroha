import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { useGetConversations, useGetMessages, useSendMessage } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { MessageSquare, Send, ChevronLeft } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function Messages() {
  const { user } = useAuth();
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeReceiverUid, setActiveReceiverUid] = useState<string | null>(null);
  const [activeReceiverName, setActiveReceiverName] = useState<string>("");
  const [newMessage, setNewMessage] = useState("");

  const { data: conversations, isLoading: convsLoading, refetch: refetchConvs } = useGetConversations(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  const { data: messages, isLoading: msgsLoading, refetch: refetchMsgs } = useGetMessages(
    activeConversationId || "",
    { limit: 50 },
    { query: { enabled: !!activeConversationId, refetchInterval: 5000 } } // Polling fallback
  );

  const sendMessage = useSendMessage();

  useEffect(() => {
    if (!activeConversationId) return;

    // Supabase realtime subscription
    const channel = supabase
      .channel(`messages:${activeConversationId}`)
      .on('postgres_changes', { 
        event: 'INSERT', 
        schema: 'public', 
        table: 'messages',
        filter: `conversation_id=eq.${activeConversationId}`
      }, payload => {
        refetchMsgs();
        refetchConvs();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeConversationId, refetchMsgs, refetchConvs]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user || !activeReceiverUid) return;

    try {
      const content = newMessage;
      setNewMessage("");
      await sendMessage.mutateAsync({
        data: {
          senderUid: user.uid,
          receiverUid: activeReceiverUid,
          content
        }
      });
      refetchMsgs();
      refetchConvs();
    } catch (e) {
      console.error(e);
    }
  };

  const selectConversation = (conv: any) => {
    setActiveConversationId(conv.id);
    setActiveReceiverUid(conv.otherUserId);
    setActiveReceiverName(conv.otherUserName);
  };

  if (convsLoading) {
    return (
      <div className="p-6 space-y-4">
        {[1,2,3].map(i => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}
      </div>
    );
  }

  // Chat Thread View
  if (activeConversationId) {
    return (
      <div className="flex flex-col h-[100dvh] md:h-[calc(100vh-2rem)] bg-background -mx-4 sm:-mx-6 -mt-4 sm:-mt-6">
        {/* Chat Header */}
        <div className="h-16 border-b border-border flex items-center px-4 bg-card/80 backdrop-blur-sm sticky top-0 z-10 shrink-0">
          <Button variant="ghost" size="icon" className="mr-2" onClick={() => setActiveConversationId(null)}>
            <ChevronLeft className="w-5 h-5" />
          </Button>
          <div className="font-serif font-semibold text-lg">{activeReceiverName}</div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 flex flex-col-reverse">
          {msgsLoading ? (
            <div className="flex justify-center"><Skeleton className="h-8 w-8 rounded-full animate-pulse" /></div>
          ) : (
            <div className="flex flex-col gap-4 justify-end min-h-full">
              {messages && [...messages].reverse().map((msg) => {
                const isMe = msg.senderUid === user?.uid;
                return (
                  <div key={msg.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] px-4 py-2.5 rounded-2xl ${
                      isMe 
                        ? 'bg-primary text-primary-foreground rounded-br-sm' 
                        : 'bg-muted text-foreground rounded-bl-sm'
                    }`}>
                      <p className="text-sm md:text-base leading-relaxed">{msg.content}</p>
                      <p className={`text-[10px] mt-1 text-right opacity-70`}>
                        {format(new Date(msg.createdAt), 'h:mm a')}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="p-4 bg-card border-t border-border shrink-0 pb-safe">
          <form onSubmit={handleSend} className="flex gap-2">
            <Input 
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Type a message..."
              className="flex-1 rounded-full bg-muted border-none h-12 px-6"
            />
            <Button type="submit" size="icon" className="w-12 h-12 rounded-full shrink-0 shadow-md">
              <Send className="w-5 h-5 ml-1" />
            </Button>
          </form>
        </div>
      </div>
    );
  }

  // Conversations List View
  return (
    <div className="p-4 sm:p-6 pb-24 h-full">
      <div className="mb-6">
        <h1 className="text-3xl font-serif mb-2">Messages</h1>
      </div>

      {conversations && conversations.length > 0 ? (
        <div className="space-y-2">
          {conversations.map((conv) => (
            <Card 
              key={conv.id} 
              className="border-none shadow-none bg-transparent hover:bg-muted/50 transition-colors cursor-pointer rounded-2xl"
              onClick={() => selectConversation(conv)}
            >
              <CardContent className="p-3 flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-muted overflow-hidden flex-shrink-0 relative">
                  {conv.otherUserPhoto ? (
                    <img src={conv.otherUserPhoto} alt={conv.otherUserName} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-serif text-xl">
                      {conv.otherUserName.charAt(0)}
                    </div>
                  )}
                  {conv.unreadCount > 0 && (
                    <div className="absolute top-0 right-0 w-4 h-4 bg-primary rounded-full border-2 border-background" />
                  )}
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-baseline mb-1">
                    <h3 className="font-semibold text-lg truncate pr-2">{conv.otherUserName}</h3>
                    {conv.lastMessageAt && (
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {format(new Date(conv.lastMessageAt), 'MMM d')}
                      </span>
                    )}
                  </div>
                  <p className={`text-sm truncate ${conv.unreadCount > 0 ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                    {conv.lastMessage || "Start a conversation"}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-20 h-20 bg-muted rounded-full flex items-center justify-center mb-4">
            <MessageSquare className="w-8 h-8 text-muted-foreground" />
          </div>
          <h2 className="text-xl font-serif mb-2">No messages yet</h2>
          <p className="text-muted-foreground text-sm">Connections will appear here.</p>
        </div>
      )}
    </div>
  );
}
