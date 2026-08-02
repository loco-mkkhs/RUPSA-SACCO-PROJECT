import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useRef } from "react";
import { auth, db } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import { Transaction, Loan } from "@/types";
import { collection, query, where, getDocs, orderBy, limit } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Printer, Download, FileText, Landmark, Wallet, PieChart, Shield } from "lucide-react";

export const Route = createFileRoute("/_authenticated/reports")({
  component: ReportsPage,
});

function ReportsPage() {
  const user = auth.currentUser;
  const { profile } = useUserProfile(user?.uid);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const reportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    async function loadData() {
      setLoading(true);
      try {
        // Load member transactions
        const txQ = query(
          collection(db, "transactions"),
          where("user_id", "==", user.uid),
          orderBy("created_at", "desc"),
          limit(20),
        );
        const txSnap = await getDocs(txQ);
        setTransactions(txSnap.docs.map((d) => ({ id: d.id, ...d.data() })));

        // Load member loans
        const loanQ = query(collection(db, "loans"), where("member_id", "==", user.uid));
        const loanSnap = await getDocs(loanQ);
        setLoans(loanSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [user]);

  function handlePrintDownload() {
    window.print();
  }

  function handleDownloadDoc() {
    const reportHtml = reportRef.current?.innerHTML || "";
    const blob = new Blob(
      [
        `<!DOCTYPE html><html><head><title>Rupsa Sacco Statement - ${profile?.full_name}</title><style>
        body { font-family: sans-serif; margin: 30px; color: #1e293b; }
        .header { border-bottom: 2px solid #0f172a; padding-bottom: 15px; margin-bottom: 20px; }
        .grid { display: flex; gap: 20px; margin-bottom: 20px; }
        .card { border: 1px solid #cbd5e1; padding: 15px; border-radius: 8px; flex: 1; }
        table { width: 100%; border-collapse: collapse; margin-top: 15px; }
        th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; font-size: 13px; }
        th { background: #f1f5f9; }
        </style></head><body>${reportHtml}</body></html>`,
      ],
      { type: "text/html" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Rupsa_Sacco_Statement_${profile?.membership_number || "Member"}.html`;
    a.click();
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Member Account Status Report</h1>
          <p className="text-muted-foreground text-sm">
            Official account statement showing savings, share capital, dividends, and loan
            portfolio.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handlePrintDownload}
            className="flex items-center gap-2"
          >
            <Printer className="size-4" /> Print
          </Button>
          <Button onClick={handleDownloadDoc} className="bg-primary flex items-center gap-2">
            <Download className="size-4" /> Download Statement Document
          </Button>
        </div>
      </div>

      {/* Report Document Box */}
      <div
        ref={reportRef}
        className="bg-white text-slate-900 border rounded-xl p-8 shadow-sm space-y-6"
      >
        {/* Header */}
        <div className="border-b pb-6 flex justify-between items-start">
          <div>
            <div className="flex items-center gap-2">
              <div className="size-9 rounded-lg bg-primary text-primary-foreground font-bold grid place-items-center text-xl">
                R
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                RUPSA SACCO SOCIETY LTD
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Savings, Shares, Credit & Investment Cooperative | Reg No. RS-2026-KE
            </p>
          </div>
          <div className="text-right">
            <div className="inline-block bg-slate-100 text-slate-800 text-xs font-mono font-bold px-3 py-1 rounded-full">
              MEMBERSHIP STATEMENT
            </div>
            <div className="text-xs text-slate-500 mt-2">
              Date:{" "}
              {new Date().toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </div>
          </div>
        </div>

        {/* Member Profile Banner */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200 text-sm">
          <div>
            <span className="text-slate-500 text-xs block">Member Name</span>
            <strong className="text-slate-900 font-semibold">
              {profile?.full_name || user?.email}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 text-xs block">Membership Number</span>
            <strong className="text-slate-900 font-mono font-semibold">
              {profile?.membership_number || "RS-10001"}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 text-xs block">Email Address</span>
            <span className="text-slate-800">{profile?.email || user?.email}</span>
          </div>
          <div>
            <span className="text-slate-500 text-xs block">Account Status</span>
            <span className="inline-block px-2 py-0.5 text-xs font-bold uppercase rounded bg-emerald-100 text-emerald-800">
              {profile?.status || "APPROVED"}
            </span>
          </div>
        </div>

        {/* Financial Summary Cards */}
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-3">
            Account Balances Overview
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
              <span className="text-xs text-slate-500 block font-medium">
                Total Savings Balance
              </span>
              <strong className="text-xl text-primary font-bold">
                KES {(profile?.savings_balance || 0).toLocaleString()}
              </strong>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
              <span className="text-xs text-slate-500 block font-medium">Share Capital</span>
              <strong className="text-xl text-slate-900 font-bold">
                KES {(profile?.share_capital || 0).toLocaleString()}
              </strong>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
              <span className="text-xs text-slate-500 block font-medium">
                Dividends Accumulated
              </span>
              <strong className="text-xl text-emerald-700 font-bold">
                KES {(profile?.dividends_balance || 0).toLocaleString()}
              </strong>
            </div>
          </div>
        </div>

        {/* Active Loans Section */}
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-3">
            Loans Portfolio
          </h3>
          {loans.length === 0 ? (
            <div className="p-4 border border-slate-200 rounded-lg text-slate-500 text-xs text-center">
              No active or historical loans recorded for this account.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase font-semibold">
                  <tr>
                    <th className="p-2.5">Loan ID</th>
                    <th className="p-2.5">Principal</th>
                    <th className="p-2.5">Term</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loans.map((l) => (
                    <tr key={l.id}>
                      <td className="p-2.5 font-mono text-slate-600">{l.id.slice(0, 8)}</td>
                      <td className="p-2.5 font-bold">KES {l.principal.toLocaleString()}</td>
                      <td className="p-2.5">{l.duration_months} Months</td>
                      <td className="p-2.5">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-200 text-slate-800">
                          {l.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-slate-500">
                        {l.created_at ? new Date(l.created_at).toLocaleDateString() : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Transactions Table */}
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-3">
            Recent Financial Transactions
          </h3>
          {transactions.length === 0 ? (
            <div className="p-4 border border-slate-200 rounded-lg text-slate-500 text-xs text-center">
              No transaction history found for this account.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase font-semibold">
                  <tr>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Type</th>
                    <th className="p-2.5">Method / Ref</th>
                    <th className="p-2.5">Amount</th>
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="p-2.5 text-slate-600">
                        {t.created_at ? new Date(t.created_at).toLocaleString() : "-"}
                      </td>
                      <td className="p-2.5 font-semibold capitalize">
                        {t.type?.replace("_", " ")}
                      </td>
                      <td className="p-2.5 text-slate-500 font-mono">
                        {t.masked_card || t.payment_method || "System"}
                      </td>
                      <td className="p-2.5 font-bold">KES {t.amount?.toLocaleString()}</td>
                      <td className="p-2.5">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                          {t.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer Guarantee */}
        <div className="border-t pt-4 text-center text-[11px] text-slate-400">
          This is an electronically generated statement for Rupsa Sacco Society Ltd. Official Stamp:
          Verified by System.
        </div>
      </div>
    </div>
  );
}
