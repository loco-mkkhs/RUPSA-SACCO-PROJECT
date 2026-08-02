import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import { Transaction } from "@/types";
import {
  collection,
  query,
  where,
  addDoc,
  updateDoc,
  doc,
  increment,
  orderBy,
  onSnapshot,
} from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  PlusCircle,
  MinusCircle,
  CreditCard,
  Building2,
  Lock,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  Search,
  Filter,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/transactions")({
  head: () => ({
    meta: [
      { title: "Transactions — Rupsa Sacco" },
      {
        name: "description",
        content: "Add & withdraw funds, card payments, and transaction history.",
      },
    ],
  }),
  component: TransactionsPage,
});

function TransactionsPage() {
  const user = auth.currentUser;
  const { profile } = useUserProfile(user?.uid);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [filterType, setFilterType] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Transaction action tab: 'deposit' | 'withdraw'
  const [actionTab, setActionTab] = useState<"deposit" | "withdraw">("deposit");

  // Form states
  const [amount, setAmount] = useState<number>(1000);
  const [paymentMethod, setPaymentMethod] = useState<"bank" | "card">("bank");
  const [bankName, setBankName] = useState("KCB Bank Ltd");
  const [bankAccount, setBankAccount] = useState("1234567890");

  // Card details (masked when filled!)
  const [cardHolder, setCardHolder] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [saveCard, setSaveCard] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) return;
    const q = query(
      collection(db, "transactions"),
      where("user_id", "==", user.uid),
      orderBy("created_at", "desc"),
    );
    const unsub = onSnapshot(q, (snap) => {
      setTransactions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [user]);

  // Mask card number as user types: show last 4 digits
  function formatMaskedCard(val: string) {
    const clean = val.replace(/\D/g, "");
    if (clean.length <= 4) return clean;
    const last4 = clean.slice(-4);
    return `•••• •••• •••• ${last4}`;
  }

  async function handleTransaction(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !profile) return;
    if (amount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (actionTab === "withdraw" && (profile.savings_balance || 0) < amount) {
      toast.error("Insufficient savings balance to complete withdrawal!");
      return;
    }

    let maskedCardRep = "";
    if (paymentMethod === "card") {
      if (!cardNumber || cardNumber.length < 12) {
        toast.error("Please enter a valid 16-digit card number");
        return;
      }
      const cleanDigits = cardNumber.replace(/\D/g, "");
      const last4 = cleanDigits.slice(-4);
      maskedCardRep = `•••• •••• •••• ${last4}`;
    }

    setSubmitting(true);
    try {
      // 1. Update savings balance in user document
      const change = actionTab === "deposit" ? amount : -amount;
      await updateDoc(doc(db, "users", user.uid), {
        savings_balance: increment(change),
      });

      // 2. Save payment method if card is selected & user opted to save
      if (paymentMethod === "card" && saveCard && maskedCardRep) {
        const savedCards = profile.saved_cards || [];
        if (!savedCards.includes(maskedCardRep)) {
          await updateDoc(doc(db, "users", user.uid), {
            saved_cards: [...savedCards, maskedCardRep],
          });
        }
      }

      // 3. Log transaction
      await addDoc(collection(db, "transactions"), {
        user_id: user.uid,
        member_name: profile.full_name || user.email,
        type: actionTab,
        amount,
        payment_method: paymentMethod === "card" ? "card" : "bank_transfer",
        bank_details: paymentMethod === "bank" ? `${bankName} (${bankAccount})` : null,
        masked_card: maskedCardRep || null,
        status: "completed",
        description:
          actionTab === "deposit"
            ? `Savings Deposit via ${paymentMethod === "card" ? "Masked Card " + maskedCardRep : bankName}`
            : `Savings Withdrawal via ${paymentMethod === "card" ? "Card " + maskedCardRep : bankName}`,
        created_at: new Date().toISOString(),
      });

      toast.success(
        actionTab === "deposit"
          ? `Successfully deposited KES ${amount.toLocaleString()} into your Savings Account!`
          : `Successfully withdrew KES ${amount.toLocaleString()} from your Savings Account!`,
      );

      // Reset card field
      setCardNumber("");
      setCvc("");
    } catch (err) {
      toast.error((err as Error).message || "Transaction failed");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredTransactions = transactions.filter((t) => {
    if (filterType !== "all" && t.type !== filterType) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const desc = (t.description || "").toLowerCase();
      const method = (t.payment_method || "").toLowerCase();
      return desc.includes(q) || method.includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Sacco Savings & Funds Transfer</h1>
        <p className="text-muted-foreground text-sm">
          Deposit savings via Bank Transfer or Masked Card, withdraw funds, and review history.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {/* Transaction Action Form */}
        <Card className="md:col-span-1 border shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Add or Withdraw Funds</CardTitle>
            <CardDescription>
              Current Savings Balance:{" "}
              <strong className="text-primary font-bold">
                KES {(profile?.savings_balance || 0).toLocaleString()}
              </strong>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs
              value={actionTab}
              onValueChange={(v) => setActionTab(v as "deposit" | "withdraw")}
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-2 mb-4">
                <TabsTrigger value="deposit" className="flex items-center gap-1">
                  <PlusCircle className="size-4" /> Deposit
                </TabsTrigger>
                <TabsTrigger value="withdraw" className="flex items-center gap-1">
                  <MinusCircle className="size-4" /> Withdraw
                </TabsTrigger>
              </TabsList>

              <form onSubmit={handleTransaction} className="space-y-4">
                <div>
                  <Label htmlFor="tx-amount">Amount (KES)</Label>
                  <Input
                    id="tx-amount"
                    type="number"
                    min={100}
                    required
                    value={amount}
                    onChange={(e) => setAmount(parseFloat(e.target.value) || 0)}
                    className="mt-1 font-semibold text-lg"
                  />
                </div>

                <div>
                  <Label htmlFor="pay-method">Payment Channel</Label>
                  <Select
                    value={paymentMethod}
                    onValueChange={(v) => setPaymentMethod(v as "bank" | "card")}
                  >
                    <SelectTrigger id="pay-method" className="mt-1">
                      <SelectValue placeholder="Select Payment Channel" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bank">
                        <div className="flex items-center gap-2">
                          <Building2 className="size-4 text-primary" /> Direct Bank Transfer
                        </div>
                      </SelectItem>
                      <SelectItem value="card">
                        <div className="flex items-center gap-2">
                          <CreditCard className="size-4 text-indigo-600" /> Credit / Debit Card
                          (Masked)
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {paymentMethod === "bank" ? (
                  <div className="space-y-3 rounded-lg bg-muted p-3 text-xs">
                    <div>
                      <Label htmlFor="bank-name" className="text-xs">
                        Bank Name
                      </Label>
                      <Input
                        id="bank-name"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        className="mt-1 bg-background text-xs h-8"
                      />
                    </div>
                    <div>
                      <Label htmlFor="bank-acc" className="text-xs">
                        Bank Account Number / IBAN
                      </Label>
                      <Input
                        id="bank-acc"
                        value={bankAccount}
                        onChange={(e) => setBankAccount(e.target.value)}
                        className="mt-1 bg-background text-xs h-8 font-mono"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-lg bg-slate-900 text-white p-4 border shadow-sm">
                    <div className="flex justify-between items-center text-xs text-slate-300">
                      <span className="flex items-center gap-1">
                        <Lock className="size-3 text-emerald-400" /> Masked Card Storage
                      </span>
                      <ShieldCheck className="size-4 text-emerald-400" />
                    </div>

                    <div>
                      <Label className="text-xs text-slate-300">Cardholder Name</Label>
                      <Input
                        placeholder="John Doe"
                        required
                        value={cardHolder}
                        onChange={(e) => setCardHolder(e.target.value)}
                        className="mt-1 bg-slate-800 border-slate-700 text-white text-xs h-9"
                      />
                    </div>

                    <div>
                      <Label className="text-xs text-slate-300">
                        Card Number (Masked on Entry)
                      </Label>
                      <Input
                        type="password"
                        placeholder="•••• •••• •••• ••••"
                        maxLength={19}
                        required
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        className="mt-1 bg-slate-800 border-slate-700 text-white text-xs h-9 font-mono tracking-widest"
                      />
                      {cardNumber && (
                        <div className="mt-1 text-[11px] font-mono text-emerald-400">
                          Masked View: {formatMaskedCard(cardNumber)}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-xs text-slate-300">Expiry</Label>
                        <Input
                          placeholder="MM/YY"
                          maxLength={5}
                          required
                          value={expiry}
                          onChange={(e) => setExpiry(e.target.value)}
                          className="mt-1 bg-slate-800 border-slate-700 text-white text-xs h-9"
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-slate-300">CVC</Label>
                        <Input
                          type="password"
                          maxLength={4}
                          placeholder="•••"
                          required
                          value={cvc}
                          onChange={(e) => setCvc(e.target.value)}
                          className="mt-1 bg-slate-800 border-slate-700 text-white text-xs h-9 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <Button
                  type="submit"
                  className={`w-full font-medium ${
                    actionTab === "deposit"
                      ? "bg-primary"
                      : "bg-destructive text-destructive-foreground"
                  }`}
                  disabled={submitting}
                >
                  {submitting
                    ? "Processing..."
                    : `${actionTab === "deposit" ? "Deposit" : "Withdraw"} KES ${amount.toLocaleString()}`}
                </Button>
              </form>
            </Tabs>
          </CardContent>
        </Card>

        {/* Transactions Table */}
        <Card className="md:col-span-2 border shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg">Transaction History</CardTitle>
                <CardDescription>
                  All records of deposits, withdrawals, shares, and dividends
                </CardDescription>
              </div>

              {/* Filters */}
              <div className="flex items-center gap-2">
                <Select value={filterType} onValueChange={setFilterType}>
                  <SelectTrigger className="w-32 h-8 text-xs">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="deposit">Deposits</SelectItem>
                    <SelectItem value="withdraw">Withdrawals</SelectItem>
                    <SelectItem value="share_transfer">Share Transfers</SelectItem>
                    <SelectItem value="dividend">Dividends</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {filteredTransactions.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground text-sm">
                No transactions found matching criteria.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Channel / Masked Card</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTransactions.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {t.created_at ? new Date(t.created_at).toLocaleString() : "-"}
                      </TableCell>
                      <TableCell className="font-medium capitalize text-xs">
                        {t.type?.replace("_", " ")}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-muted-foreground">
                        {t.masked_card || t.payment_method || "System"}
                      </TableCell>
                      <TableCell className="text-right font-bold text-xs">
                        <span
                          className={
                            t.type === "deposit" || t.type === "dividend"
                              ? "text-emerald-600"
                              : "text-foreground"
                          }
                        >
                          {t.type === "deposit" || t.type === "dividend" ? "+" : "-"} KSh{" "}
                          {t.amount?.toLocaleString()}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={t.status === "completed" ? "default" : "secondary"}
                          className="text-[10px] capitalize"
                        >
                          {t.status || "completed"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
