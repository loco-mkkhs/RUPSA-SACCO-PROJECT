import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/fraud")({
  head: () => ({
    meta: [
      { title: "Fraud flags — Rupsa Sacco" },
      { name: "description", content: "Automatic and manual fraud flags." },
    ],
  }),
  component: Fraud,
});

type Row = {
  id: string;
  reason: string;
  severity: string;
  resolved: boolean;
  created_at: string;
  subject_id: string | null;
};

function Fraud() {
  const [rows, setRows] = useState<Row[]>([]);
  async function load() {
    const { data } = await supabase
      .from("fraud_flags")
      .select("*")
      .order("created_at", { ascending: false });
    setRows((data as Row[]) ?? []);
  }
  useEffect(() => {
    load();
  }, []);

  async function resolve(id: string) {
    const { error } = await supabase.from("fraud_flags").update({ resolved: true }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Marked resolved");
    load();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Fraud flags</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <div className="text-sm text-muted-foreground">No flags. All clear.</div>
        ) : (
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="font-medium">{r.reason}</div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(r.created_at).toLocaleString()} · subject{" "}
                    {r.subject_id?.slice(0, 8) ?? "—"}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge
                    variant={r.severity === "high" ? "destructive" : "secondary"}
                    className="capitalize"
                  >
                    {r.severity}
                  </Badge>
                  {r.resolved ? (
                    <Badge variant="outline">Resolved</Badge>
                  ) : (
                    <Button size="sm" onClick={() => resolve(r.id)}>
                      Resolve
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
