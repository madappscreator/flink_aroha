import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, RefreshCw, ShieldCheck, UserX } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface FlaggedUser {
  id:             string;
  userId:         string;
  violationCount: number;
  status:         string;
  firstFlaggedAt: string;
  displayName:    string | null;
  email:          string | null;
  gender:         string | null;
  suspended:      boolean | null;
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

async function fetchFlagged(adminUid: string): Promise<FlaggedUser[]> {
  const res = await fetch(`${BASE}/api/admin/flagged?adminUid=${encodeURIComponent(adminUid)}`);
  if (!res.ok) throw new Error("Failed to fetch flagged accounts");
  return res.json();
}

export default function FlaggedTab({ adminUid }: { adminUid: string }) {
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: flagged = [], isLoading, refetch } = useQuery({
    queryKey:  ["admin-flagged"],
    queryFn:   () => fetchFlagged(adminUid),
    staleTime: 30_000,
  });

  const action = useMutation({
    mutationFn: async ({ uid, endpoint }: { uid: string; endpoint: "clear" | "suspend" }) => {
      const res = await fetch(`${BASE}/api/admin/flagged/${uid}/${endpoint}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminUid }),
      });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: (_, { endpoint }) => {
      toast({ title: endpoint === "clear" ? "Flag cleared" : "User suspended" });
      qc.invalidateQueries({ queryKey: ["admin-flagged"] });
    },
    onError: () => toast({ title: "Action failed", variant: "destructive" }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h2 className="font-semibold">Flagged Accounts</h2>
        <Badge className="bg-orange-500/10 text-orange-500 border-orange-500/30 border">
          {flagged.length} pending review
        </Badge>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="ml-auto gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 border-b border-border">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">User</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Gender</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">First flagged</th>
                <th className="text-center px-4 py-3 font-medium text-muted-foreground">Violations</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Account status</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {flagged.map((f, i) => (
                <tr key={f.id} className={`border-b border-border last:border-0 ${i % 2 === 0 ? "" : "bg-muted/20"}`}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{f.displayName || "—"}</div>
                    <div className="text-xs text-muted-foreground">{f.email || f.userId.slice(0, 12)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="outline" className="text-xs capitalize">{f.gender || "—"}</Badge>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">
                    {new Date(f.firstFlaggedAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-sm font-bold ${f.violationCount >= 3 ? "text-destructive" : "text-orange-500"}`}>
                      {f.violationCount}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {f.suspended ? (
                      <Badge variant="destructive" className="text-xs">Suspended</Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs text-green-600 border-green-600/30">Active</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        variant="ghost" size="sm"
                        className="h-7 px-2 text-xs gap-1 text-green-600 hover:bg-green-600/10"
                        disabled={action.isPending}
                        onClick={() => action.mutate({ uid: f.userId, endpoint: "clear" })}
                      >
                        <ShieldCheck className="w-3 h-3" /> Clear flag
                      </Button>
                      {!f.suspended && (
                        <Button
                          variant="ghost" size="sm"
                          className="h-7 px-2 text-xs gap-1 text-destructive hover:bg-destructive/10"
                          disabled={action.isPending}
                          onClick={() => action.mutate({ uid: f.userId, endpoint: "suspend" })}
                        >
                          <UserX className="w-3 h-3" /> Suspend
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {flagged.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-muted-foreground">No flagged accounts</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
