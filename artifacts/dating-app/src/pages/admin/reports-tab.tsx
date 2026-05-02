import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, RefreshCw, CheckCircle, XCircle, UserX } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface AdminReport {
  id:           string;
  reporterUid:  string;
  reporterName: string;
  reportedUid:  string;
  reportedName: string;
  reason:       string;
  status:       string;
  createdAt:    string;
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

async function fetchReports(adminUid: string): Promise<AdminReport[]> {
  const res = await fetch(`${BASE}/api/admin/reports?adminUid=${encodeURIComponent(adminUid)}`);
  if (!res.ok) throw new Error("Failed to fetch reports");
  return res.json();
}

const STATUS_COLORS: Record<string, string> = {
  pending:   "text-yellow-600 border-yellow-600/30",
  reviewed:  "text-blue-500 border-blue-500/30",
  dismissed: "text-muted-foreground border-border",
  actioned:  "text-red-500 border-red-500/30",
};

export default function ReportsTab({ adminUid }: { adminUid: string }) {
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: reports = [], isLoading, refetch } = useQuery({
    queryKey:  ["admin-reports"],
    queryFn:   () => fetchReports(adminUid),
    staleTime: 60_000,
  });

  const action = useMutation({
    mutationFn: async ({ id, endpoint, body }: { id: string; endpoint: string; body?: object }) => {
      const res = await fetch(`${BASE}/api/admin/reports/${id}/${endpoint}`, {
        method:  "PUT",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ adminUid, ...body }),
      });
      if (!res.ok) throw new Error("Action failed");
    },
    onSuccess: () => {
      toast({ title: "Done" });
      qc.invalidateQueries({ queryKey: ["admin-reports"] });
    },
    onError: () => toast({ title: "Action failed", variant: "destructive" }),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h2 className="font-semibold">User Reports</h2>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="ml-auto gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
        <span className="text-sm text-muted-foreground">{reports.length} reports</span>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 border-b border-border">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Reporter</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Reported User</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Reason</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Date</th>
                <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                <th className="text-right px-4 py-3 font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r, i) => (
                <tr key={r.id} className={`border-b border-border last:border-0 ${i % 2 === 0 ? "" : "bg-muted/20"}`}>
                  <td className="px-4 py-3 text-xs">{r.reporterName}</td>
                  <td className="px-4 py-3 font-medium text-xs">{r.reportedName}</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs max-w-[200px] truncate">{r.reason || "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">
                    {r.createdAt ? new Date(r.createdAt).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant="outline" className={`text-xs capitalize ${STATUS_COLORS[r.status] || ""}`}>
                      {r.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        variant="ghost" size="sm"
                        className="h-7 px-2 text-xs gap-1 text-blue-500 hover:bg-blue-500/10"
                        disabled={r.status !== "pending" || action.isPending}
                        onClick={() => action.mutate({ id: r.id, endpoint: "review" })}
                      >
                        <CheckCircle className="w-3 h-3" /> Review
                      </Button>
                      <Button
                        variant="ghost" size="sm"
                        className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:bg-muted/60"
                        disabled={r.status === "dismissed" || action.isPending}
                        onClick={() => action.mutate({ id: r.id, endpoint: "dismiss" })}
                      >
                        <XCircle className="w-3 h-3" /> Dismiss
                      </Button>
                      <Button
                        variant="ghost" size="sm"
                        className="h-7 px-2 text-xs gap-1 text-destructive hover:bg-destructive/10"
                        disabled={r.status === "actioned" || !r.reportedUid || action.isPending}
                        onClick={() =>
                          action.mutate({
                            id:       r.id,
                            endpoint: "suspend-user",
                            body:     { reportedUid: r.reportedUid },
                          })
                        }
                      >
                        <UserX className="w-3 h-3" /> Suspend user
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {reports.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-muted-foreground">No reports found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
