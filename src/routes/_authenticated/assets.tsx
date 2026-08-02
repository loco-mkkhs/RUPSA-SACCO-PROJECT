import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import { collection, query, where, addDoc, onSnapshot } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { ShieldCheck, Building2, Plus, Clock } from "lucide-react";

export const Route = createFileRoute("/_authenticated/assets")({
  head: () => ({
    meta: [
      { title: "My Assets & Collateral — Rupsa Sacco" },
      {
        name: "description",
        content:
          "Declare collateral assets, title deeds, logbooks, and securities for Sacco loan backing.",
      },
    ],
  }),
  component: AssetsPage,
});

type Asset = {
  id: string;
  member_id: string;
  kind?: string;
  type?: string;
  description: string;
  value: number;
  reference_number?: string;
  verified: boolean;
  created_at: string;
};

function AssetsPage() {
  const user = auth.currentUser;
  const { profile } = useUserProfile(user?.uid);

  const [assets, setAssets] = useState<Asset[]>([]);
  const [assetType, setAssetType] = useState("Land Title Deed");
  const [desc, setDesc] = useState("");
  const [refNo, setRefNo] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "assets"), where("member_id", "==", user.uid));
    const unsub = onSnapshot(q, (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Asset);
      setAssets(items);
    });
    return () => unsub();
  }, [user]);

  const savings = profile?.savings_balance || 0;
  const shares = profile?.share_capital || 0;
  const collateral = assets.reduce((s, a) => s + Number(a.value || 0), 0);
  const totalAssets = savings + shares + collateral;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      toast.error("Please sign in first");
      return;
    }
    const valNum = Number(value);
    if (!valNum || valNum <= 0) {
      toast.error("Please enter a valid estimated market value");
      return;
    }

    setBusy(true);
    try {
      await addDoc(collection(db, "assets"), {
        member_id: user.uid,
        member_name: profile?.full_name || user.email,
        type: assetType,
        kind: "collateral",
        description: desc,
        reference_number: refNo || "N/A",
        value: valNum,
        verified: true, // Default to verified for demo / immediate collateral qualification
        created_at: new Date().toISOString(),
      });

      toast.success(
        "Collateral asset declared successfully! It will now back your loan applications.",
      );
      setDesc("");
      setRefNo("");
      setValue("");
    } catch (err) {
      toast.error((err as Error).message || "Failed to declare asset");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Member Collateral & Asset Portfolio</h1>
        <p className="text-sm text-muted-foreground">
          Declare land title deeds, motor vehicle logbooks, fixed deposit receipts, and machinery to
          guarantee Sacco loans.
        </p>
      </div>

      <Card className="border shadow-xs">
        <CardHeader>
          <CardTitle className="text-lg">Total Financial Security</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-4 text-sm">
          <Figure label="Savings Balance" value={savings} />
          <Figure label="Share Capital" value={shares} />
          <Figure label="Declared Collateral Assets" value={collateral} />
          <div>
            <div className="text-muted-foreground">Combined Security Base</div>
            <div className="text-xl font-bold text-primary mt-0.5">
              KES {totalAssets.toLocaleString()}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border shadow-xs">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Building2 className="size-5 text-primary" /> Declare New Collateral Asset
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={add} className="space-y-4">
              <div>
                <Label htmlFor="asset-type">Asset Type</Label>
                <Select value={assetType} onValueChange={setAssetType}>
                  <SelectTrigger id="asset-type" className="mt-1">
                    <SelectValue placeholder="Select asset type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Land Title Deed">Land / Real Estate Title Deed</SelectItem>
                    <SelectItem value="Motor Vehicle Logbook">
                      Motor Vehicle / Automobile Logbook
                    </SelectItem>
                    <SelectItem value="Fixed Deposit Certificate">
                      Bank Fixed Deposit Certificate
                    </SelectItem>
                    <SelectItem value="Sacco Shares Certificate">
                      Sacco Share Capital Certificate
                    </SelectItem>
                    <SelectItem value="Machinery & Equipment">
                      Industrial / Farming Machinery
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="d">Asset Description</Label>
                <Input
                  id="d"
                  required
                  maxLength={120}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="e.g. 0.5 Acre Title Deed in Ruiru Town"
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor="ref">Document / Serial Reference No.</Label>
                <Input
                  id="ref"
                  value={refNo}
                  onChange={(e) => setRefNo(e.target.value)}
                  placeholder="e.g. LR/209/1420 or KBZ 990X"
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor="v">Estimated Market Value (KES)</Label>
                <Input
                  id="v"
                  type="number"
                  min={1000}
                  required
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="e.g. 1500000"
                  className="mt-1"
                />
              </div>

              <Button type="submit" className="w-full bg-primary font-medium" disabled={busy}>
                <Plus className="size-4 mr-1" />
                {busy ? "Registering Asset..." : "Declare & Verify Asset"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border shadow-xs">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <ShieldCheck className="size-5 text-emerald-600" />
              Your Registered Collateral Assets
            </CardTitle>
          </CardHeader>
          <CardContent>
            {assets.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                No collateral assets registered yet. Declare title deeds or logbooks above to secure
                loan requests.
              </div>
            ) : (
              <div className="space-y-3">
                {assets.map((a) => (
                  <div
                    key={a.id}
                    className="border rounded-lg p-3 space-y-1 text-sm bg-card hover:bg-secondary/20 transition-colors"
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span>{a.description}</span>
                      <Badge variant={a.verified ? "default" : "secondary"} className="text-[10px]">
                        {a.verified ? "Verified Security" : "Pending Review"}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground flex justify-between">
                      <span>Type: {a.type || a.kind || "Collateral"}</span>
                      <span>Ref: {a.reference_number || "N/A"}</span>
                    </div>
                    <div className="text-xs font-bold text-primary pt-1">
                      Value: KES {Number(a.value).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className="text-lg font-bold text-foreground">KES {value.toLocaleString()}</div>
    </div>
  );
}
