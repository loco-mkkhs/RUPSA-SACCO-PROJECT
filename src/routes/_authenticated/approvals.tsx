import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, doc, updateDoc } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/approvals")({
  head: () => ({
    meta: [
      { title: "Pending Approvals — Rupsa Sacco" },
      {
        name: "description",
        content: "Review and decide on member registrations, loans and profile changes.",
      },
    ],
  }),
  component: Approvals,
});

type Approval = {
  id: string;
  type?: string;
  summary?: string | null;
  status: string;
  created_at: string;
  submitted_by?: string;
  subject_id?: string | null;
  payload?: Record<string, unknown> | null;
  decision_note?: string | null;
};

function Approvals() {
  const [rows, setRows] = useState<Approval[]>([]);
  const [status, setStatus] = useState<"pending" | "approved" | "rejected">("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const q = query(collection(db, "pending_approvals"), where("status", "==", status));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setRows(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Approval));
      },
      () => {
        setRows([]);
      },
    );
    return () => unsub();
  }, [status]);

  async function act(id: string, decision: "approved" | "rejected") {
    setBusy(id);
    try {
      await updateDoc(doc(db, "pending_approvals", id), {
        status: decision,
        decision_note: notes[id] || "",
        decided_at: new Date().toISOString(),
        decided_by: auth.currentUser?.email || "Admin",
      });
      toast.success(`Request marked as ${decision}`);
    } catch (e) {
      toast.error(String((e as Error).message));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">System Approvals & Queue</h1>
        <p className="text-sm text-muted-foreground">
          Review member requests, account changes, and special credit line approvals.
        </p>
      </div>

      <Tabs value={status} onValueChange={(v) => setStatus(v as typeof status)}>
        <TabsList>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="approved">Approved</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger>
        </TabsList>
      </Tabs>

      {rows.length === 0 ? (
        <Card className="border shadow-xs">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No items marked as {status} in the approvals queue.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {rows.map((r) => (
            <Card key={r.id} className="border shadow-xs">
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base capitalize">
                  {(r.type || "Approval Request").replace("_", " ")}
                </CardTitle>
                <Badge variant="secondary" className="capitalize">
                  {r.status}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-sm">{r.summary ?? "—"}</div>
                {r.payload && (
                  <div className="rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
                    {Object.entries(r.payload).map(([k, v]) => (
                      <div key={k}>
                        <span className="capitalize">{k.replace("_", " ")}</span>: {String(v)}
                      </div>
                    ))}
                  </div>
                )}
                <div className="text-xs text-muted-foreground">
                  Submitted {r.created_at ? new Date(r.created_at).toLocaleString() : "recently"}
                </div>
                {r.status === "pending" ? (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      placeholder="Decision note (optional)"
                      value={notes[r.id] ?? ""}
                      onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={busy === r.id}
                        onClick={() => act(r.id, "approved")}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy === r.id}
                        onClick={() => act(r.id, "rejected")}
                        className="text-destructive border-destructive/30 hover:bg-destructive/10"
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ) : (
                  r.decision_note && <div className="text-xs">Note: {r.decision_note}</div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
