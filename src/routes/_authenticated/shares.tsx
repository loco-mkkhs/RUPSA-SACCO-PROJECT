import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import { SharesOffering, SharesPurchase, UserProfile } from "@/types";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  addDoc,
  updateDoc,
  increment,
  onSnapshot,
} from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  PieChart,
  TrendingUp,
  ArrowRightLeft,
  ShoppingBag,
  DollarSign,
  CheckCircle2,
  Wallet,
  Sparkles,
  ArrowRight,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/shares")({
  head: () => ({
    meta: [
      { title: "Shares & Dividends — Rupsa Sacco" },
      {
        name: "description",
        content:
          "Buy Sacco shares using cash or dividends, transfer dividends to savings, and track shareholding.",
      },
    ],
  }),
  component: SharesPage,
});

function SharesPage() {
  const user = auth.currentUser;
  const { profile } = useUserProfile(user?.uid);

  const [offerings, setOfferings] = useState<SharesOffering[]>([]);
  const [purchases, setPurchases] = useState<SharesPurchase[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);

  // Buy shares form state
  const [selectedOffering, setSelectedOffering] = useState<SharesOffering | null>(null);
  const [shareCount, setShareCount] = useState<number>(10);
  const [buyPaymentMethod, setBuyPaymentMethod] = useState<"direct" | "dividends">("direct");
  const [buying, setBuying] = useState(false);

  // Transfer dividends to savings form state
  const [dividendToSavingsAmount, setDividendToSavingsAmount] = useState<number>(0);
  const [transferringDivToSavings, setTransferringDivToSavings] = useState(false);

  // Transfer shares form state
  const [recipientNo, setRecipientNo] = useState("");
  const [transferAmount, setTransferAmount] = useState<number>(50);
  const [transferring, setTransferring] = useState(false);

  // Load offerings & user purchases
  useEffect(() => {
    if (!user) return;

    // Load active offerings
    const offRef = collection(db, "shares_offerings");
    const qOff = query(offRef, where("status", "==", "active"));
    const unsubOff = onSnapshot(qOff, (snap) => {
      setOfferings(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    // Load member purchases
    const purRef = collection(db, "shares_purchases");
    const qPur = query(purRef, where("member_id", "==", user.uid));
    const unsubPur = onSnapshot(qPur, (snap) => {
      setPurchases(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    // Load users list for share transfer search
    const uRef = collection(db, "users");
    getDocs(uRef).then((snap) => {
      setAllUsers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubOff();
      unsubPur();
    };
  }, [user]);

  // Handle Buy Shares
  async function handleBuyShares(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOffering || !user || !profile) return;

    if (shareCount <= 0) {
      toast.error("Please enter a valid share amount");
      return;
    }
    if (shareCount > selectedOffering.available_shares) {
      toast.error(`Only ${selectedOffering.available_shares} shares available in this offering`);
      return;
    }

    const totalCost = shareCount * selectedOffering.price_per_share;

    if (buyPaymentMethod === "dividends") {
      const currentDivs = profile.dividends_balance || 0;
      if (currentDivs < totalCost) {
        toast.error(
          `Insufficient dividends balance (KES ${currentDivs.toLocaleString()}) to cover share cost of KES ${totalCost.toLocaleString()}`,
        );
        return;
      }
    }

    setBuying(true);
    try {
      if (buyPaymentMethod === "dividends") {
        // Deduct dividends balance immediately from user profile
        await updateDoc(doc(db, "users", user.uid), {
          dividends_balance: increment(-totalCost),
        });

        // Add share purchase request
        await addDoc(collection(db, "shares_purchases"), {
          offering_id: selectedOffering.id,
          offering_title: selectedOffering.title,
          member_id: user.uid,
          member_name: profile.full_name || user.email,
          shares_count: shareCount,
          price_per_share: selectedOffering.price_per_share,
          total_cost: totalCost,
          payment_method: "dividends",
          status: "pending",
          created_at: new Date().toISOString(),
        });

        // Log transaction
        await addDoc(collection(db, "transactions"), {
          user_id: user.uid,
          member_name: profile.full_name || user.email,
          type: "share_purchase",
          amount: totalCost,
          payment_method: "dividends_balance",
          status: "completed",
          description: `Purchased ${shareCount} shares from "${selectedOffering.title}" using Dividends Account`,
          created_at: new Date().toISOString(),
        });

        toast.success(
          `Share purchase request submitted using KES ${totalCost.toLocaleString()} from your Dividends Account! Awaiting Sacco Staff approval.`,
        );
      } else {
        // Direct cash payment
        await addDoc(collection(db, "shares_purchases"), {
          offering_id: selectedOffering.id,
          offering_title: selectedOffering.title,
          member_id: user.uid,
          member_name: profile.full_name || user.email,
          shares_count: shareCount,
          price_per_share: selectedOffering.price_per_share,
          total_cost: totalCost,
          payment_method: "direct",
          status: "pending",
          created_at: new Date().toISOString(),
        });

        toast.success(
          `Share purchase request for ${shareCount} shares (KES ${totalCost.toLocaleString()}) submitted to Sacco Staff for approval!`,
        );
      }

      setSelectedOffering(null);
    } catch (err) {
      toast.error((err as Error).message || "Failed to submit share purchase");
    } finally {
      setBuying(false);
    }
  }

  // Handle Transfer Dividends directly to Savings Account
  async function handleTransferDividendsToSavings(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !profile) return;

    const currentDivs = profile.dividends_balance || 0;
    if (dividendToSavingsAmount <= 0) {
      toast.error("Please enter a valid dividend transfer amount.");
      return;
    }
    if (dividendToSavingsAmount > currentDivs) {
      toast.error(
        `Transfer amount exceeds your available dividends balance (KES ${currentDivs.toLocaleString()}).`,
      );
      return;
    }

    setTransferringDivToSavings(true);
    try {
      // Deduct from dividends balance, add to savings_balance
      await updateDoc(doc(db, "users", user.uid), {
        dividends_balance: increment(-dividendToSavingsAmount),
        savings_balance: increment(dividendToSavingsAmount),
      });

      // Log transaction
      await addDoc(collection(db, "transactions"), {
        user_id: user.uid,
        member_name: profile.full_name || user.email,
        type: "deposit",
        amount: dividendToSavingsAmount,
        payment_method: "dividend_to_savings",
        status: "completed",
        description: `Transferred KES ${dividendToSavingsAmount.toLocaleString()} from Accumulated Dividends directly into Sacco Savings Account`,
        created_at: new Date().toISOString(),
      });

      toast.success(
        `Successfully transferred KES ${dividendToSavingsAmount.toLocaleString()} from Dividends directly into your Savings Account!`,
      );
      setDividendToSavingsAmount(0);
    } catch (err) {
      toast.error((err as Error).message || "Failed to transfer dividends to savings");
    } finally {
      setTransferringDivToSavings(false);
    }
  }

  // Handle Transfer Shares to another member
  async function handleTransferShares(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !profile) return;

    if (transferAmount <= 0) {
      toast.error("Enter a valid share transfer amount");
      return;
    }
    if ((profile.share_capital || 0) < transferAmount) {
      toast.error("Insufficient Share Capital balance to complete transfer");
      return;
    }

    // Find recipient
    const recipient = allUsers.find(
      (u) =>
        u.membership_number?.toLowerCase() === recipientNo.trim().toLowerCase() ||
        u.email?.toLowerCase() === recipientNo.trim().toLowerCase(),
    );

    if (!recipient) {
      toast.error("Recipient not found. Check membership number or email.");
      return;
    }

    if (recipient.id === user.uid) {
      toast.error("You cannot transfer shares to yourself");
      return;
    }

    setTransferring(true);
    try {
      // Deduct shares from sender
      await updateDoc(doc(db, "users", user.uid), {
        share_capital: increment(-transferAmount),
      });

      // Add shares to recipient
      await updateDoc(doc(db, "users", recipient.id), {
        share_capital: increment(transferAmount),
      });

      // Log transaction
      await addDoc(collection(db, "transactions"), {
        user_id: user.uid,
        member_name: profile.full_name,
        type: "share_transfer",
        amount: transferAmount,
        payment_method: "shares_transfer",
        status: "completed",
        description: `Transferred ${transferAmount} shares to ${recipient.full_name} (${recipient.membership_number})`,
        transfer_to_user_id: recipient.id,
        transfer_to_member_name: recipient.full_name,
        created_at: new Date().toISOString(),
      });

      toast.success(
        `Transferred KES ${transferAmount.toLocaleString()} shares to ${recipient.full_name}!`,
      );
      setRecipientNo("");
      setTransferAmount(50);
    } catch (err) {
      toast.error((err as Error).message || "Share transfer failed");
    } finally {
      setTransferring(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sacco Shares & Dividends</h1>
          <p className="text-muted-foreground text-sm">
            Manage your Sacco Share Capital, purchase shares with cash or dividends, convert
            dividends to savings, and transfer shares.
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card className="bg-card border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Share Capital Balance</CardTitle>
            <PieChart className="size-5 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              KES {(profile?.share_capital || 0).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Provides voting rights and earns annual AGM dividends
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card border shadow-xs relative">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Accumulated Dividends</CardTitle>
            <TrendingUp className="size-5 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              KES {(profile?.dividends_balance || 0).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Earned from Share Capital • Reinvest in shares or send to savings
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card border shadow-xs md:col-span-2 lg:col-span-1">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Equity</CardTitle>
            <DollarSign className="size-5 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              KES{" "}
              {((profile?.share_capital || 0) + (profile?.dividends_balance || 0)).toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Shares + Dividends</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="buy" className="w-full">
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 mb-6">
          <TabsTrigger value="buy" className="flex items-center gap-2">
            <ShoppingBag className="size-4" /> Buy Shares
          </TabsTrigger>
          <TabsTrigger value="dividends" className="flex items-center gap-2">
            <Wallet className="size-4" /> Dividends & Savings
          </TabsTrigger>
          <TabsTrigger value="transfer" className="flex items-center gap-2">
            <ArrowRightLeft className="size-4" /> Transfer Shares
          </TabsTrigger>
          <TabsTrigger value="history" className="flex items-center gap-2">
            <CheckCircle2 className="size-4" /> Purchase History
          </TabsTrigger>
        </TabsList>

        {/* Buy Shares Tab */}
        <TabsContent value="buy">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <h2 className="text-lg font-semibold mb-3">Active Sacco Share Offerings</h2>
              {offerings.length === 0 ? (
                <Card className="p-6 text-center text-muted-foreground text-sm">
                  No active share tranches posted by Sacco Staff at the moment. Check back soon.
                </Card>
              ) : (
                <div className="space-y-3">
                  {offerings.map((off) => (
                    <Card
                      key={off.id}
                      className={`cursor-pointer transition-all border ${
                        selectedOffering?.id === off.id
                          ? "border-primary ring-2 ring-primary/20 bg-primary/5"
                          : "hover:border-primary/50"
                      }`}
                      onClick={() => setSelectedOffering(off)}
                    >
                      <CardContent className="p-4 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-base">{off.title}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            Price:{" "}
                            <strong className="text-foreground">KES {off.price_per_share}</strong> /
                            share
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Available: {off.available_shares} of {off.total_shares} shares
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant={selectedOffering?.id === off.id ? "default" : "outline"}
                        >
                          {selectedOffering?.id === off.id ? "Selected" : "Select"}
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            {/* Buy Form */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Buy Sacco Shares</CardTitle>
                <CardDescription>
                  Purchase approved shares to grow your shareholding in Rupsa Sacco. Pay via cash or
                  your dividend account.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {selectedOffering ? (
                  <form onSubmit={handleBuyShares} className="space-y-4">
                    <div className="rounded-lg bg-muted p-3 text-sm space-y-1">
                      <div>
                        <strong>Offering:</strong> {selectedOffering.title}
                      </div>
                      <div>
                        <strong>Price per Share:</strong> KES {selectedOffering.price_per_share}
                      </div>
                      <div>
                        <strong>Shares Available:</strong> {selectedOffering.available_shares}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="share-count">Number of Shares to Buy</Label>
                      <Input
                        id="share-count"
                        type="number"
                        min={1}
                        max={selectedOffering.available_shares}
                        value={shareCount}
                        onChange={(e) => setShareCount(parseInt(e.target.value) || 0)}
                        className="mt-1"
                      />
                    </div>

                    {/* Payment Method Selector (Including Dividends) */}
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">Payment Source / Method</Label>
                      <Select
                        value={buyPaymentMethod}
                        onValueChange={(val: "direct" | "dividends") => setBuyPaymentMethod(val)}
                      >
                        <SelectTrigger className="h-10">
                          <SelectValue placeholder="Select Payment Source" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="direct">
                            Direct Cash / M-Pesa (Staff Verification)
                          </SelectItem>
                          <SelectItem value="dividends">
                            Pay with Dividends Account (Available: KES{" "}
                            {(profile?.dividends_balance || 0).toLocaleString()})
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {buyPaymentMethod === "dividends" && (
                      <div
                        className={`p-3 rounded-xl border text-xs space-y-1 ${
                          (profile?.dividends_balance || 0) >=
                          shareCount * selectedOffering.price_per_share
                            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-200"
                            : "bg-destructive/10 border-destructive/30 text-destructive"
                        }`}
                      >
                        <div className="font-semibold flex items-center justify-between">
                          <span>Dividends Account Balance:</span>
                          <span>KES {(profile?.dividends_balance || 0).toLocaleString()}</span>
                        </div>
                        {(profile?.dividends_balance || 0) <
                        shareCount * selectedOffering.price_per_share ? (
                          <p className="text-[11px] text-destructive">
                            Insufficient dividend balance for this purchase (Short by KES{" "}
                            {(
                              shareCount * selectedOffering.price_per_share -
                              (profile?.dividends_balance || 0)
                            ).toLocaleString()}
                            ).
                          </p>
                        ) : (
                          <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                            Payment of KES{" "}
                            {(shareCount * selectedOffering.price_per_share).toLocaleString()} will
                            be deducted directly from your Dividends Account upon submission.
                          </p>
                        )}
                      </div>
                    )}

                    <div className="rounded-lg border p-3 flex justify-between items-center text-sm">
                      <span className="text-muted-foreground">Total Cost:</span>
                      <strong className="text-base text-primary">
                        KES {(shareCount * selectedOffering.price_per_share).toLocaleString()}
                      </strong>
                    </div>

                    <Button
                      type="submit"
                      className="w-full bg-primary font-semibold h-11"
                      disabled={
                        buying ||
                        (buyPaymentMethod === "dividends" &&
                          (profile?.dividends_balance || 0) <
                            shareCount * selectedOffering.price_per_share)
                      }
                    >
                      {buying
                        ? "Submitting Application..."
                        : buyPaymentMethod === "dividends"
                          ? `Pay KES ${(shareCount * selectedOffering.price_per_share).toLocaleString()} via Dividends`
                          : "Submit Purchase Application"}
                    </Button>
                  </form>
                ) : (
                  <div className="py-8 text-center text-muted-foreground text-sm">
                    Select a share tranche on the left to proceed with buying shares.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Dividends & Savings Tab */}
        <TabsContent value="dividends">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Dividend Summary Card */}
            <Card className="border shadow-xs">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <TrendingUp className="size-5 text-emerald-600" /> Dividends Account Overview
                </CardTitle>
                <CardDescription>
                  Your accumulated dividend earnings from Sacco AGM distributions.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 text-emerald-950 dark:text-emerald-100">
                  <div className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                    Available Dividends Balance
                  </div>
                  <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                    KES {(profile?.dividends_balance || 0).toLocaleString()}
                  </div>
                  <div className="text-xs text-emerald-800 dark:text-emerald-300 mt-2">
                    Dividends can be used to buy new Sacco shares or transferred directly into your
                    Savings Account to boost borrowing limits.
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-2 border-b">
                    <span className="text-muted-foreground">Current Share Capital:</span>
                    <strong className="font-semibold">
                      KES {(profile?.share_capital || 0).toLocaleString()}
                    </strong>
                  </div>
                  <div className="flex justify-between py-2 border-b">
                    <span className="text-muted-foreground">Current Savings Balance:</span>
                    <strong className="font-semibold">
                      KES {(profile?.savings_balance || 0).toLocaleString()}
                    </strong>
                  </div>
                  <div className="flex justify-between py-2">
                    <span className="text-muted-foreground">
                      Loan Borrowing Limit (3x Savings):
                    </span>
                    <strong className="text-primary font-semibold">
                      KES {((profile?.savings_balance || 0) * 3).toLocaleString()}
                    </strong>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Transfer Dividends to Savings Form */}
            <Card className="border shadow-xs">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Wallet className="size-5 text-primary" /> Transfer Dividends to Savings
                </CardTitle>
                <CardDescription>
                  Instantly move dividend funds into your Sacco Savings Account to increase your
                  savings balance and 3x borrowing power.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleTransferDividendsToSavings} className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label className="text-xs font-semibold">Transfer Amount (KES)</Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDividendToSavingsAmount(profile?.dividends_balance || 0)}
                        className="text-[11px] h-6 px-2 text-emerald-600 font-bold"
                      >
                        Transfer All (KES {(profile?.dividends_balance || 0).toLocaleString()})
                      </Button>
                    </div>
                    <Input
                      type="number"
                      min="1"
                      max={profile?.dividends_balance || 0}
                      value={dividendToSavingsAmount}
                      onChange={(e) => setDividendToSavingsAmount(Number(e.target.value))}
                      className="h-10 font-bold text-base"
                      placeholder="e.g. 5000"
                      required
                    />
                  </div>

                  <div className="bg-muted/40 border rounded-xl p-3 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Remaining Dividends:</span>
                      <span className="font-semibold text-destructive">
                        KES{" "}
                        {Math.max(
                          0,
                          (profile?.dividends_balance || 0) - dividendToSavingsAmount,
                        ).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">New Savings Balance:</span>
                      <span className="font-semibold text-emerald-600">
                        KES{" "}
                        {(
                          (profile?.savings_balance || 0) + dividendToSavingsAmount
                        ).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t">
                      <span className="text-muted-foreground">
                        New Borrowing Power (3x Savings):
                      </span>
                      <span className="font-bold text-primary">
                        KES{" "}
                        {(
                          ((profile?.savings_balance || 0) + dividendToSavingsAmount) *
                          3
                        ).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-11 shadow-xs"
                    disabled={
                      transferringDivToSavings ||
                      dividendToSavingsAmount <= 0 ||
                      (profile?.dividends_balance || 0) <= 0
                    }
                  >
                    {transferringDivToSavings
                      ? "Processing Transfer..."
                      : (profile?.dividends_balance || 0) <= 0
                        ? "No Dividend Balance Available"
                        : `Transfer KES ${dividendToSavingsAmount.toLocaleString()} to Savings`}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Transfer Shares Tab */}
        <TabsContent value="transfer">
          <Card className="max-w-xl mx-auto">
            <CardHeader>
              <CardTitle className="text-lg">Transfer Shares to Another Member</CardTitle>
              <CardDescription>
                Transfer your Sacco Share Capital to another verified member when agreed or paid
                for.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleTransferShares} className="space-y-4">
                <div className="rounded-lg bg-accent/10 border border-accent/20 p-3 text-sm flex justify-between">
                  <span className="text-muted-foreground">Your Available Share Capital:</span>
                  <strong className="text-primary font-bold">
                    KES {(profile?.share_capital || 0).toLocaleString()}
                  </strong>
                </div>

                <div>
                  <Label htmlFor="recipient">Recipient Membership Number or Email</Label>
                  <Input
                    id="recipient"
                    required
                    placeholder="e.g. RS-10023 or member@rupsasacco.co.ke"
                    value={recipientNo}
                    onChange={(e) => setRecipientNo(e.target.value)}
                    className="mt-1"
                  />
                </div>

                <div>
                  <Label htmlFor="amount">Shares Amount (KES)</Label>
                  <Input
                    id="amount"
                    type="number"
                    min={1}
                    max={profile?.share_capital || 0}
                    required
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(parseFloat(e.target.value) || 0)}
                    className="mt-1"
                  />
                </div>

                <Button
                  type="submit"
                  className="w-full bg-accent text-accent-foreground font-medium hover:bg-accent/90"
                  disabled={transferring}
                >
                  {transferring ? "Transferring Shares..." : "Transfer Shares"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Purchases History Tab */}
        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Your Share Purchase Applications</CardTitle>
            </CardHeader>
            <CardContent>
              {purchases.length === 0 ? (
                <div className="py-6 text-center text-muted-foreground text-sm">
                  You haven't submitted any share purchase applications yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {purchases.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between border rounded-lg p-3 text-sm"
                    >
                      <div>
                        <div className="font-semibold flex items-center gap-2">
                          <span>{p.offering_title || "Sacco Shares"}</span>
                          {p.payment_method === "dividends" && (
                            <Badge className="bg-emerald-600 text-white text-[10px]">
                              Paid with Dividends
                            </Badge>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {p.shares_count} shares @ KES {p.price_per_share} = KES{" "}
                          {p.total_cost.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {new Date(p.created_at).toLocaleString()}
                        </div>
                      </div>
                      <Badge
                        variant={
                          p.status === "approved"
                            ? "default"
                            : p.status === "rejected"
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {p.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
