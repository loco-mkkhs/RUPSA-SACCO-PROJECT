import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — Rupsa Sacco" },
      { name: "description", content: "Approval decisions, loan updates and Sacco alerts." },
    ],
  }),
  component: Notifications,
});

type Note = { id: string; title: string; body: string | null; read: boolean; created_at: string };

function Notifications() {
  const [rows, setRows] = useState<Note[]>([]);

  async function load() {
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    setRows((data as Note[]) ?? []);
  }
  useEffect(() => {
    load();
  }, []);

  async function markAll() {
    await supabase.from("notifications").update({ read: true }).eq("read", false);
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Notifications</h1>
        <Button size="sm" variant="outline" onClick={markAll}>
          Mark all read
        </Button>
      </div>
      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No notifications yet.
          </CardContent>
        </Card>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {rows.map((n) => (
            <li key={n.id} className={`p-4 ${n.read ? "" : "bg-accent/5"}`}>
              <div className="flex items-center justify-between">
                <div className="font-medium capitalize">{n.title}</div>
                <div className="text-xs text-muted-foreground">
                  {new Date(n.created_at).toLocaleString()}
                </div>
              </div>
              {n.body && <div className="mt-1 text-sm text-muted-foreground">{n.body}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
