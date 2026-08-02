import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { recordTransaction, decideLoan } from "@/lib/rupsa.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/staff/members/$id")({
  head: () => ({
    meta: [
      { title: "Member — Rupsa Sacco" },
      { name: "description", content: "Member detail with transaction and loan actions." },
    ],
  }),
  component: MemberDetail,
});

type Profile = {
  id: string;
  full_name: string;
  member_no: string | null;
  phone: string | null;
  national_id: string | null;
};
type Acct = { id: string; type: string; balance: number };
type Loan = {
  id: string;
  principal: number;
  status: string;
  term_months: number;
  purpose: string | null;
  applied_at: string;
};
type Asset = { id: string; description: string; value: number; verified: boolean };

function MemberDetail() {
  const { id } = Route.useParams();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [accounts, setAccounts] = useState<Acct[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [kind, setKind] = useState<"deposit" | "withdrawal" | "fee">("deposit");
  const [amount, setAmount] = useState("");
  const rec = useServerFn(recordTransaction);
  const dec = useServerFn(decideLoan);

  const load = useCallback(async () => {
    const [{ data: p }, { data: a }, { data: l }, { data: as }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
      supabase.from("accounts").select("id, type, balance").eq("member_id", id),
      supabase
        .from("loans")
        .select("id, principal, status, term_months, purpose, applied_at")
        .eq("member_id", id)
        .order("applied_at", { ascending: false }),
      supabase
        .from("assets")
        .select("id, description, value, verified")
        .eq("member_id", id)
        .order("created_at", { ascending: false }),
    ]);
    setProfile(p as Profile);
    setAccounts((a as Acct[]) ?? []);
    setLoans((l as Loan[]) ?? []);
    setAssets((as as Asset[]) ?? []);
  }, [id]);

  async function toggleVerify(assetId: string, verified: boolean) {
    const { error } = await supabase.from("assets").update({ verified }).eq("id", assetId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(verified ? "Asset verified" : "Verification removed");
    load();
  }
  useEffect(() => {
    load();
  }, [load]);

  async function doTxn(e: React.FormEvent) {
    e.preventDefault();
    const acct = accounts.find((x) => x.type === "savings");
    if (!acct) {
      toast.error("No savings account");
      return;
    }
    try {
      await rec({ data: { account_id: acct.id, kind, amount: Number(amount) } });
      toast.success("Transaction recorded");
      setAmount("");
      load();
    } catch (err) {
      toast.error(String((err as Error).message));
    }
  }

  async function decide(loan_id: string, decision: "approve" | "reject" | "disburse") {
    try {
      await dec({ data: { loan_id, decision } });
      toast.success(`Loan ${decision}d`);
      load();
    } catch (err) {
      toast.error(String((err as Error).message));
    }
  }

  if (!profile) return <div className="text-muted-foreground">Loading…</div>;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{profile.full_name}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3 text-sm">
          <div>
            <div className="text-muted-foreground">Member #</div>
            <div>{profile.member_no ?? "—"}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Phone</div>
            <div>{profile.phone ?? "—"}</div>
          </div>
          <div>
            <div className="text-muted-foreground">National ID</div>
            <div>{profile.national_id ?? "—"}</div>
          </div>
          {accounts.map((a) => (
            <div key={a.id}>
              <div className="text-muted-foreground capitalize">{a.type} balance</div>
              <div className="font-semibold">KSh {Number(a.balance).toLocaleString()}</div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Record transaction</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={doTxn} className="space-y-4">
              <div>
                <Label>Kind</Label>
                <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="deposit">Deposit</SelectItem>
                    <SelectItem value="withdrawal">Withdrawal</SelectItem>
                    <SelectItem value="fee">Fee</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Amount (KSh)</Label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full">
                Record
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Loans</CardTitle>
          </CardHeader>
          <CardContent>
            {loans.length === 0 ? (
              <div className="text-sm text-muted-foreground">No loans.</div>
            ) : (
              <ul className="divide-y">
                {loans.map((l) => (
                  <li key={l.id} className="py-3">
                    <div className="flex items-center justify-between">
                      <div className="font-medium">KSh {Number(l.principal).toLocaleString()}</div>
                      <Badge variant="secondary" className="capitalize">
                        {l.status}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {l.term_months}m · {new Date(l.applied_at).toLocaleDateString()}
                    </div>
                    {l.purpose && <div className="text-sm">{l.purpose}</div>}
                    <div className="mt-2 flex gap-2">
                      {l.status === "pending" && (
                        <>
                          <Button size="sm" onClick={() => decide(l.id, "approve")}>
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => decide(l.id, "reject")}
                          >
                            Reject
                          </Button>
                        </>
                      )}
                      {l.status === "approved" && (
                        <Button size="sm" onClick={() => decide(l.id, "disburse")}>
                          Disburse
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Declared assets</CardTitle>
        </CardHeader>
        <CardContent>
          {assets.length === 0 ? (
            <div className="text-sm text-muted-foreground">No assets declared.</div>
          ) : (
            <ul className="divide-y">
              {assets.map((a) => (
                <li key={a.id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="font-medium">{a.description}</div>
                    <div className="text-xs text-muted-foreground">
                      KSh {Number(a.value).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={a.verified ? "default" : "secondary"}>
                      {a.verified ? "Verified" : "Unverified"}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleVerify(a.id, !a.verified)}
                    >
                      {a.verified ? "Unverify" : "Verify"}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
