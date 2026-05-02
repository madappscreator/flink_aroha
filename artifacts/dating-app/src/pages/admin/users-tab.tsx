import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Search, UserX, UserCheck, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface AdminUser {
  id:              string;
  firebaseUid:     string;
  displayName:     string;
  email:           string;
  gender:          string;
  coinBalance:     number;
  suspended:       boolean;
  emailVerified:   boolean;
  createdAt:       string;
  totalCoinsSpent: number;
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

async function fetchAdminUsers(adminUid: string, search: string, page: number): Promise<AdminUser[]> {
  const params = new URLSearchParams({ adminUid, page: String(page) });
  if (search) params.set("search", search);
  const res = await fetch(`${BASE}/api/admin/users?${params}`);
  if (!res.ok) throw new Error("Failed to fetch users");
  return res.json();
}

async function suspendUser(adminUid: string, uid: string, suspend: boolean): Promise<void> {
  const action = suspend ? "suspend" : "unsuspend";
  const res = await fetch(`${BASE}/api/admin/users/${uid}/${action}`, {
    method:  "PUT",
    headers: { "Content-Type": "application/json" },
    body:    JSON.stringify({ adminUid }),
  });
  if (!res.ok) throw new Error("Action failed");
}

export default function UsersTab({ adminUid }: { adminUid: string }) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: users = [], isLoading, refetch } = useQuery({
    queryKey:    ["admin-users", debouncedSearch, page],
    queryFn:     () => fetchAdminUsers(adminUid, debouncedSearch, page),
    staleTime:   30_000,
  });

  const mutation = useMutation({
    mutationFn: ({ uid, suspend }: { uid: string; suspend: boolean }) =>
      suspendUser(adminUid, uid, suspend),
    onSuccess: () => {
      toast({ title: "Done" });
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: () => toast({ title: "Action failed", variant: "destructive" }),
  });

  const handleSearch = (val: string) => {
    setSearch(val);
    clearTimeout((window as unknown as Record<string, ReturnType<typeof setTimeout>>).__adminSearchTimer);
    (window as unknown as Record<string, ReturnType<typeof setTimeout>>).__adminSearchTimer = setTimeout(
      () => { setDebouncedSearch(val); setPage(1); },
      350
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            className="pl-9 h-9"
          />
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
        <span className="text-sm text-muted-foreground ml-auto">{users.length} users shown</span>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Name</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Email</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Gender</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Joined</th>
                  <th className="text-right px-4 py-3 font-medium text-muted-foreground">Coins spent</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
                  <th className="text-right px-4 py-3 font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u, i) => (
                  <tr key={u.firebaseUid} className={`border-b border-border last:border-0 ${i % 2 === 0 ? "" : "bg-muted/20"}`}>
                    <td className="px-4 py-3 font-medium">{u.displayName}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">{u.email}</td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" className="text-xs capitalize">{u.gender}</Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs">{u.totalCoinsSpent.toLocaleString()}</td>
                    <td className="px-4 py-3">
                      {u.suspended ? (
                        <Badge variant="destructive" className="text-xs">Suspended</Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs text-green-600 border-green-600/30">Active</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs gap-1"
                          onClick={() => window.open(`/profile/${u.firebaseUid}`, "_blank")}
                        >
                          <ExternalLink className="w-3 h-3" /> View
                        </Button>
                        {u.suspended ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs gap-1 text-green-600 border-green-600/30 hover:bg-green-600/10"
                            onClick={() => mutation.mutate({ uid: u.firebaseUid, suspend: false })}
                            disabled={mutation.isPending}
                          >
                            <UserCheck className="w-3 h-3" /> Unsuspend
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs gap-1 text-destructive border-destructive/30 hover:bg-destructive/10"
                            onClick={() => mutation.mutate({ uid: u.firebaseUid, suspend: true })}
                            disabled={mutation.isPending}
                          >
                            <UserX className="w-3 h-3" /> Suspend
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-muted-foreground">No users found</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {users.length === 50 && (
        <div className="flex justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>← Prev</Button>
          <span className="text-sm text-muted-foreground self-center">Page {page}</span>
          <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)}>Next →</Button>
        </div>
      )}
    </div>
  );
}
