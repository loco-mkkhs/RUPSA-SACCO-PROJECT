import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import { Transaction, Loan } from "@/types";
import { collection, query, where, orderBy, limit, onSnapshot } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Wallet,
  PieChart,
  TrendingUp,
  Landmark,
  ArrowUpRight,
  ArrowDownLeft,
  PlusCircle,
  FileText,
  ShoppingBag,
  ArrowRight,
  Building2,
  ShieldCheck,
  Clock,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Rupsa Sacco" },
      { name: "description", content: "Your savings, shares, loans and financial overview." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const user = auth.currentUser;
  const { profile } = useUserProfile(user?.uid);
  const [txns, setTxns] = useState<Transaction[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);

  useEffect(() => {
    if (!user) return;

    // Load recent transactions
    const txQ = query(
      collection(db, "transactions"),
      where("user_id", "==", user.uid),
      orderBy("created_at", "desc"),
      limit(5),
    );
    const unsubTx = onSnapshot(txQ, (snap) => {
      setTxns(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    // Load user loans
    const loanQ = query(collection(db, "loans"), where("member_id", "==", user.uid));
    const unsubLoan = onSnapshot(loanQ, (snap) => {
      setLoans(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubTx();
      unsubLoan();
    };
  }, [user]);

  const savingsBalance = profile?.savings_balance || 0;
  const shareCapital = profile?.share_capital || 0;
  const dividendsBalance = profile?.dividends_balance || 0;

  // Maximum loan entitlement is 3x member's total savings
  const maxBorrowingLimit = savingsBalance * 3;

  const activeLoan = loans.find(
    (l) => l.status === "approved" || l.status === "disbursed" || l.status === "repaying",
  );

  return (
    <div className="space-y-6">
      {/* Pending Membership Banner */}
      {profile?.status === "pending" && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 rounded-xl p-4 flex items-start gap-3 shadow-xs">
          <Clock className="size-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-sm">Membership Application Pending Approval</div>
            <div className="text-xs text-amber-800 dark:text-amber-300">
              {profile.role === "staff"
                ? "Your Sacco Staff application is currently under review by Sacco Admin."
                : "Your Sacco Member application is currently under review by Sacco Staff. Once approved by staff, full transactional privileges (withdrawals, loan applications, share purchases) will be unlocked."}
            </div>
          </div>
        </div>
      )}

      {/* Hero Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border rounded-2xl p-6 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-2xl font-bold tracking-tight">
              Welcome, {profile?.full_name || "Member"}
            </h1>
            <Badge variant="outline" className="font-mono text-xs">
              {profile?.membership_number || "RS-10001"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Account Status:{" "}
            <span
              className={`font-semibold uppercase ${
                profile?.status === "approved"
                  ? "text-emerald-600"
                  : profile?.status === "pending"
                    ? "text-amber-600"
                    : "text-muted-foreground"
              }`}
            >
              {profile?.status || "PENDING"}
            </span>{" "}
            • Sacco Member Portal
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" className="bg-primary hover:bg-primary/90">
            <Link to="/transactions">
              <PlusCircle className="mr-1.5 size-4" /> Deposit / Withdraw
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/shares">
              <ShoppingBag className="mr-1.5 size-4" /> Buy Shares
            </Link>
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link to="/reports">
              <FileText className="mr-1.5 size-4" /> Account Report
            </Link>
          </Button>
        </div>
      </div>

      {/* Main Balances Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Savings Card */}
        <Card className="border shadow-xs relative overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Savings
            </CardTitle>
            <Wallet className="size-5 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              KES {savingsBalance.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Recorded from bank transfers & card deposits
            </p>
          </CardContent>
        </Card>

        {/* Share Capital Card */}
        <Card className="border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Share Capital
            </CardTitle>
            <PieChart className="size-5 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-indigo-600">
              KES {shareCapital.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Transferable to members & earns dividends
            </p>
          </CardContent>
        </Card>

        {/* Dividends Card */}
        <Card className="border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Dividends</CardTitle>
            <TrendingUp className="size-5 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              KES {dividendsBalance.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Dividends distributed by Sacco Staff
            </p>
          </CardContent>
        </Card>

        {/* Borrowing Limit Card */}
        <Card className="border shadow-xs bg-accent/5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Loan Limit (3x Savings)
            </CardTitle>
            <Landmark className="size-5 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">
              KES {maxBorrowingLimit.toLocaleString()}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Max credit limit based on 3x savings
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Active Loan & Quick Actions */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border shadow-xs">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Landmark className="size-5 text-primary" /> Active Loan Portfolio
            </CardTitle>
            <CardDescription>Loan status and repayment eligibility</CardDescription>
          </CardHeader>
          <CardContent>
            {activeLoan ? (
              <div className="space-y-3">
                <div className="flex justify-between items-center p-3 rounded-lg bg-muted">
                  <div>
                    <div className="font-semibold capitalize">
                      {activeLoan.type || "Personal Loan"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Term: {activeLoan.duration_months} Months @ 12% p.a.
                    </div>
                  </div>
                  <Badge variant="default" className="capitalize">
                    {activeLoan.status}
                  </Badge>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Principal Loan Amount:</span>
                  <strong className="font-semibold">
                    KES {activeLoan.principal?.toLocaleString()}
                  </strong>
                </div>
                <Button asChild className="w-full mt-2" variant="outline">
                  <Link to="/loans">Manage Loan & Repayments</Link>
                </Button>
              </div>
            ) : (
              <div className="text-center py-6 space-y-3">
                <div className="text-sm text-muted-foreground">
                  You currently have no active loan. You are eligible to borrow up to{" "}
                  <strong className="text-foreground">
                    KES {maxBorrowingLimit.toLocaleString()}
                  </strong>
                  .
                </div>
                <Button asChild size="sm" className="bg-primary">
                  <Link to="/loans">Apply for a Loan</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Links Card */}
        <Card className="border shadow-xs">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Building2 className="size-5 text-primary" /> Member Services
            </CardTitle>
            <CardDescription>Shortcut to key financial tools</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Link
              to="/transactions"
              className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent/10 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-md bg-primary/10 text-primary">
                  <Wallet className="size-4" />
                </div>
                <div>
                  <div className="font-medium text-sm">Bank Transfer & Card Deposits</div>
                  <div className="text-xs text-muted-foreground">
                    Deposit funds or withdraw to bank
                  </div>
                </div>
              </div>
              <ArrowRight className="size-4 text-muted-foreground" />
            </Link>

            <Link
              to="/shares"
              className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent/10 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-md bg-indigo-500/10 text-indigo-600">
                  <PieChart className="size-4" />
                </div>
                <div>
                  <div className="font-medium text-sm">Buy & Transfer Sacco Shares</div>
                  <div className="text-xs text-muted-foreground">
                    Purchase approved share offerings
                  </div>
                </div>
              </div>
              <ArrowRight className="size-4 text-muted-foreground" />
            </Link>

            <Link
              to="/reports"
              className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent/10 transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-md bg-emerald-500/10 text-emerald-600">
                  <FileText className="size-4" />
                </div>
                <div>
                  <div className="font-medium text-sm">Download Member Statement</div>
                  <div className="text-xs text-muted-foreground">
                    Generate official PDF/Document report
                  </div>
                </div>
              </div>
              <ArrowRight className="size-4 text-muted-foreground" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity Table */}
      <Card className="border shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-lg">Recent Financial History</CardTitle>
            <CardDescription>Deposits, withdrawals, shares, and dividend payouts</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/transactions">View All →</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {txns.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No recent transactions recorded. Deposit funds to start building your savings!
            </div>
          ) : (
            <div className="space-y-3">
              {txns.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between p-3 border rounded-lg text-sm"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-full ${
                        t.type === "deposit" || t.type === "dividend"
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {t.type === "deposit" || t.type === "dividend" ? (
                        <ArrowDownLeft className="size-4" />
                      ) : (
                        <ArrowUpRight className="size-4" />
                      )}
                    </div>
                    <div>
                      <div className="font-medium capitalize">{t.type?.replace("_", " ")}</div>
                      <div className="text-xs text-muted-foreground">
                        {t.masked_card || t.payment_method || "System"} •{" "}
                        {t.created_at ? new Date(t.created_at).toLocaleString() : "-"}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`font-bold ${
                        t.type === "deposit" || t.type === "dividend"
                          ? "text-emerald-600"
                          : "text-foreground"
                      }`}
                    >
                      {t.type === "deposit" || t.type === "dividend" ? "+" : "-"} KSh{" "}
                      {t.amount?.toLocaleString()}
                    </div>
                    <Badge variant="outline" className="text-[10px] capitalize">
                      {t.status || "completed"}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
