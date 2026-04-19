import { useAuth } from "@/lib/auth-context";
import { useGetCallHistory } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Phone, PhoneMissed, Video, Calendar, Clock } from "lucide-react";
import { format } from "date-fns";

export default function History() {
  const { user } = useAuth();
  
  const { data: history, isLoading } = useGetCallHistory(
    { firebaseUid: user?.uid || "" },
    { query: { enabled: !!user?.uid } }
  );

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        {[1,2,3,4].map(i => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 pb-24">
      <div className="mb-6">
        <h1 className="text-3xl font-serif mb-2">Call History</h1>
        <p className="text-muted-foreground">Your past connections.</p>
      </div>

      {history && history.length > 0 ? (
        <div className="space-y-4">
          {history.map((call) => {
            const isCaller = call.callerUid === user?.uid;
            const otherName = isCaller ? call.calleeName : call.callerName;
            const otherPhoto = isCaller ? call.calleePhoto : call.callerPhoto;
            
            const isMissed = call.status === 'missed';
            const coins = isCaller ? `-${call.coinsSpent}` : `+${call.coinsEarned}`;
            
            return (
              <Card key={call.id} className="border-none shadow-sm bg-card/50 hover:bg-card transition-colors">
                <CardContent className="p-4 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-muted overflow-hidden flex-shrink-0">
                    {otherPhoto ? (
                      <img src={otherPhoto} alt={otherName} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-primary/10 text-primary font-serif text-xl">
                        {otherName.charAt(0)}
                      </div>
                    )}
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-lg truncate">{otherName}</h3>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {format(new Date(call.startedAt), 'MMM d')}
                      </span>
                      {call.durationSeconds > 0 && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {Math.ceil(call.durationSeconds / 60)} min
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex flex-col items-end gap-1">
                    {isMissed ? (
                      <div className="bg-destructive/10 text-destructive p-2 rounded-full">
                        <PhoneMissed className="w-4 h-4" />
                      </div>
                    ) : (
                      <div className="bg-primary/10 text-primary p-2 rounded-full">
                        <Video className="w-4 h-4" />
                      </div>
                    )}
                    {!isMissed && (
                      <span className={`text-xs font-bold ${isCaller ? 'text-foreground' : 'text-green-500'}`}>
                        {coins} coins
                      </span>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-20 h-20 bg-muted rounded-full flex items-center justify-center mb-4">
            <Phone className="w-8 h-8 text-muted-foreground" />
          </div>
          <h2 className="text-xl font-serif mb-2">No calls yet</h2>
          <p className="text-muted-foreground text-sm">When you make or receive calls, they will appear here.</p>
        </div>
      )}
    </div>
  );
}
