import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { collection, query, orderBy, limit, onSnapshot } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AuditLog } from "@/types";
import { ShieldAlert, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  head: () => ({
    meta: [
      { title: "Audit & Intrusion Logs — Rupsa Sacco" },
      {
        name: "description",
        content: "Every sensitive action and intrusion alert, timestamped and attributable.",
      },
    ],
  }),
  component: AuditPage,
});

function AuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, "audit_logs"), orderBy("created_at", "desc"), limit(200));
    const unsub = onSnapshot(q, (snap) => {
      setLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Security & Audit Log Monitoring</h1>
        <p className="text-muted-foreground text-sm">
          Real-time tracking of security events, login attempts, role modifications, and system
          queries.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <ShieldCheck className="size-5 text-emerald-600" /> Sacco Security & System Audit Trail
          </CardTitle>
          <CardDescription>Live log feed from Firestore audit trail</CardDescription>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground text-sm">
              No audit log entries recorded yet.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Actor / User ID</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Details / Guardrail Flags</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {r.created_at ? new Date(r.created_at).toLocaleString() : "-"}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{r.actor_id || "System"}</TableCell>
                    <TableCell className="font-medium text-xs capitalize">{r.action}</TableCell>
                    <TableCell className="text-xs">{r.entity || "—"}</TableCell>
                    <TableCell className="max-w-md truncate text-xs text-muted-foreground font-mono">
                      {r.meta ? JSON.stringify(r.meta) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
