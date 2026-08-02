import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { auth, db } from "@/lib/firebase";
import { collection, getDocs } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Transaction, Loan } from "@/types";
import {
  Download,
  Printer,
  BarChart3,
  Users,
  Wallet,
  PieChart,
  Landmark,
  Building2,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/reports")({
  head: () => ({
    meta: [
      { title: "Sacco Reports — Rupsa Sacco" },
      { name: "description", content: "Sacco-wide financial, savings, share, and asset reports." },
    ],
  }),
  component: AdminReportsPage,
});

function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

function downloadCsv(name: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function AdminReportsPage() {
  const [stats, setStats] = useState({
    totalMembers: 0,
    totalSavings: 0,
    totalShareCapital: 0,
    totalDividends: 0,
    totalAssetsValue: 0,
    totalLoansDisbursed: 0,
  });

  const [rawTxns, setRawTxns] = useState<Transaction[]>([]);
  const [rawLoans, setRawLoans] = useState<Loan[]>([]);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function loadData() {
      if (!auth.currentUser) return;
      try {
        const usersSnap = await getDocs(collection(db, "users"));
        const loansSnap = await getDocs(collection(db, "loans"));
        const txnsSnap = await getDocs(collection(db, "transactions"));
        const assetsSnap = await getDocs(collection(db, "sacco_assets"));

        const usersList = usersSnap.docs.map((d) => d.data());
        const loansList = loansSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const txnsList = txnsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const assetsList = assetsSnap.docs.map((d) => d.data());

        setRawTxns(txnsList);
        setRawLoans(loansList);

        const totalSavings = usersList.reduce((acc, u) => acc + (u.savings_balance || 0), 0);
        const totalShares = usersList.reduce((acc, u) => acc + (u.share_capital || 0), 0);
        const totalDividends = usersList.reduce((acc, u) => acc + (u.dividends_balance || 0), 0);
        const totalAssets = assetsList.reduce((acc, a) => acc + (a.valuation || 0), 0);
        const totalLoans = loansList.reduce((acc, l) => acc + (l.principal || 0), 0);

        setStats({
          totalMembers: usersList.length,
          totalSavings,
          totalShareCapital: totalShares,
          totalDividends,
          totalAssetsValue: totalAssets,
          totalLoansDisbursed: totalLoans,
        });
      } catch (err) {
        console.error(err);
      }
    }
    loadData();
  }, []);

  function handleExportTxns() {
    downloadCsv(
      `Rupsa_Sacco_Transactions_${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(rawTxns),
    );
  }

  function handleExportLoans() {
    downloadCsv(`Rupsa_Sacco_Loans_${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rawLoans));
  }

  function handlePrintReport() {
    window.print();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sacco Financial & Operations Report</h1>
          <p className="text-muted-foreground text-sm">
            Consolidated statement of members, savings, share capital, dividends, and assets.
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={handlePrintReport}>
            <Printer className="size-4 mr-1.5" /> Print Report
          </Button>
          <Button onClick={handleExportTxns} className="bg-primary">
            <Download className="size-4 mr-1.5" /> Export Transactions CSV
          </Button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Registered Members</CardTitle>
            <Users className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalMembers}</div>
          </CardContent>
        </Card>

        <Card className="border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Member Savings</CardTitle>
            <Wallet className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              KES {stats.totalSavings.toLocaleString()}
            </div>
          </CardContent>
        </Card>

        <Card className="border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Share Capital</CardTitle>
            <PieChart className="size-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-indigo-600">
              KES {stats.totalShareCapital.toLocaleString()}
            </div>
          </CardContent>
        </Card>

        <Card className="border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Dividends Distributed</CardTitle>
            <BarChart3 className="size-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              KES {stats.totalDividends.toLocaleString()}
            </div>
          </CardContent>
        </Card>

        <Card className="border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Sacco Assets</CardTitle>
            <Building2 className="size-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">
              KES {stats.totalAssetsValue.toLocaleString()}
            </div>
          </CardContent>
        </Card>

        <Card className="border shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Loans Disbursed</CardTitle>
            <Landmark className="size-4 text-slate-800" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              KES {stats.totalLoansDisbursed.toLocaleString()}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* CSV Export Bar */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Financial Data Exports</CardTitle>
          <CardDescription>Download structured reports in CSV format</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button onClick={handleExportTxns} variant="default">
            Download Transactions CSV ({rawTxns.length} records)
          </Button>
          <Button onClick={handleExportLoans} variant="outline">
            Download Loans CSV ({rawLoans.length} records)
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
