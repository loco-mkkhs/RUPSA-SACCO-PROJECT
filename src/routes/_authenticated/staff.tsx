import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import {
  UserProfile,
  Loan,
  SharesOffering,
  SharesPurchase,
  SaccoAsset,
  LoanRepayment,
} from "@/types";
import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  doc,
  addDoc,
  updateDoc,
  increment,
  onSnapshot,
  deleteDoc,
} from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  Users,
  Landmark,
  PieChart,
  Building2,
  FileText,
  Percent,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  ShieldAlert,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/staff")({
  head: () => ({
    meta: [
      { title: "Staff Portal — Rupsa Sacco" },
      {
        name: "description",
        content: "Sacco Staff management portal for loans, shares, dividends, and assets.",
      },
    ],
  }),
  component: StaffPortal,
});

type LoanItem = {
  id: string;
  member_id?: string;
  user_id?: string;
  principal?: number;
  amount?: number;
  member_name?: string;
  user_name?: string;
};

type PurchaseItem = {
  id: string;
  member_id?: string;
  user_id?: string;
  total_cost?: number;
  total_amount?: number;
  offering_id?: string;
  shares_count?: number;
  member_name?: string;
  user_name?: string;
  offering_title?: string;
};

function StaffPortal() {
  const user = auth.currentUser;
  const { profile } = useUserProfile(user?.uid);

  const [members, setMembers] = useState<UserProfile[]>([]);
  const [pendingLoans, setPendingLoans] = useState<Loan[]>([]);
  const [pendingRepayments, setPendingRepayments] = useState<LoanRepayment[]>([]);
  const [shareOfferings, setShareOfferings] = useState<SharesOffering[]>([]);
  const [sharePurchases, setSharePurchases] = useState<SharesPurchase[]>([]);
  const [assets, setAssets] = useState<SaccoAsset[]>([]);

  // Dividend Calculator State
  const [agmRate, setAgmRate] = useState<number>(10);
  const [distributing, setDistributing] = useState(false);

  // New Share Offering Form
  const [offeringTitle, setOfferingTitle] = useState("2026 Q3 Class A Shares");
  const [offeringShares, setOfferingShares] = useState(5000);
  const [offeringPrice, setOfferingPrice] = useState(100);

  // New Asset Form
  const [assetName, setAssetName] = useState("");
  const [assetCategory, setAssetCategory] = useState("Property & Real Estate");
  const [assetValue, setAssetValue] = useState(5000000);

  useEffect(() => {
    if (!user) return;

    // Load members
    const unsubMembers = onSnapshot(collection(db, "users"), (snap) => {
      setMembers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    // Load pending loans
    const qLoans = query(collection(db, "loans"), where("status", "==", "pending"));
    const unsubLoans = onSnapshot(qLoans, (snap) => {
      setPendingLoans(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    // Load pending loan repayments
    const qRepay = query(collection(db, "loan_repayments"), where("status", "==", "pending"));
    const unsubRepay = onSnapshot(qRepay, (snap) => {
      setPendingRepayments(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as LoanRepayment));
    });

    // Load share offerings
    const unsubOff = onSnapshot(collection(db, "shares_offerings"), (snap) => {
      setShareOfferings(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    // Load pending share purchases
    const qPur = query(collection(db, "shares_purchases"), where("status", "==", "pending"));
    const unsubPur = onSnapshot(qPur, (snap) => {
      setSharePurchases(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    // Load assets
    const unsubAssets = onSnapshot(collection(db, "sacco_assets"), (snap) => {
      setAssets(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubMembers();
      unsubLoans();
      unsubRepay();
      unsubOff();
      unsubPur();
      unsubAssets();
    };
  }, [user]);

  // Loan Approval / Rejection
  async function handleLoanDecision(loan: LoanItem, approve: boolean) {
    try {
      const status = approve ? "disbursed" : "rejected";
      const principalAmt = loan.principal || loan.amount || 0;
      await updateDoc(doc(db, "loans", loan.id), {
        status,
        balance: principalAmt,
        repaid_amount: 0,
        updated_at: new Date().toISOString(),
      });

      if (approve) {
        const targetMemberId = loan.member_id || loan.user_id;
        if (targetMemberId) {
          // Disburse loan to member's savings
          await updateDoc(doc(db, "users", targetMemberId), {
            savings_balance: increment(principalAmt),
          });
        }

        // Log transaction
        await addDoc(collection(db, "transactions"), {
          user_id: loan.member_id || loan.user_id || "N/A",
          member_name: loan.member_name || loan.user_name || "Sacco Member",
          type: "loan_disbursement",
          amount: principalAmt,
          payment_method: "sacco_disbursement",
          status: "completed",
          description: `Disbursed loan principal of KES ${principalAmt.toLocaleString()}`,
          created_at: new Date().toISOString(),
        });
      }

      toast.success(approve ? "Loan approved and disbursed!" : "Loan application rejected.");
    } catch (err) {
      toast.error((err as Error).message || "Action failed");
    }
  }

  // Loan Repayment Approval / Rejection Decision
  async function handleRepaymentDecision(repayment: LoanRepayment, approve: boolean) {
    try {
      if (!approve) {
        await updateDoc(doc(db, "loan_repayments", repayment.id), {
          status: "rejected",
          rejected_by: user?.email || "Sacco Staff",
          rejected_at: new Date().toISOString(),
        });
        toast.info("Loan repayment request rejected.");
        return;
      }

      // 1. Fetch current loan document
      const loanRef = doc(db, "loans", repayment.loan_id);
      const loanSnap = await getDoc(loanRef);
      if (!loanSnap.exists()) {
        toast.error("Associated loan record not found in database.");
        return;
      }

      const loanData = loanSnap.data() as Loan;
      const principal = loanData.principal || loanData.amount || 0;
      const currentBal = loanData.balance !== undefined ? loanData.balance : principal;
      const currentRepaid = loanData.repaid_amount || 0;

      const newBalance = Math.max(0, currentBal - repayment.amount);
      const newRepaidAmount = currentRepaid + repayment.amount;
      const newStatus = newBalance <= 0 ? "repaid" : "repaying";

      // 2. Update loan document
      await updateDoc(loanRef, {
        balance: newBalance,
        repaid_amount: newRepaidAmount,
        status: newStatus,
        updated_at: new Date().toISOString(),
        ...(newBalance <= 0 ? { cleared_at: new Date().toISOString() } : {}),
      });

      // 3. Mark repayment document as approved
      await updateDoc(doc(db, "loan_repayments", repayment.id), {
        status: "approved",
        approved_by: user?.email || "Sacco Staff",
        approved_at: new Date().toISOString(),
      });

      // 4. If payment_method was savings_balance, deduct from member's savings_balance
      if (repayment.payment_method === "savings_balance") {
        await updateDoc(doc(db, "users", repayment.member_id), {
          savings_balance: increment(-repayment.amount),
        });
      }

      // 5. Log completed transaction
      await addDoc(collection(db, "transactions"), {
        user_id: repayment.member_id,
        member_name: repayment.member_name,
        type: "loan_repayment",
        amount: repayment.amount,
        payment_method: repayment.payment_method,
        reference: repayment.reference_number || "N/A",
        status: "completed",
        description: `Loan Repayment approved by Sacco staff (${repayment.payment_method}). ${
          newBalance <= 0
            ? "LOAN FULLY CLEARED & SETTLED!"
            : `Remaining loan balance: KES ${newBalance.toLocaleString()}`
        }`,
        created_at: new Date().toISOString(),
      });

      if (newBalance <= 0) {
        toast.success(
          `Repayment of KES ${repayment.amount.toLocaleString()} Approved! Loan for ${repayment.member_name} is now FULLY CLEARED and SETTLED. Member is now unblocked to take new loans!`,
        );
      } else {
        toast.success(
          `Repayment of KES ${repayment.amount.toLocaleString()} Approved! Updated remaining loan balance: KES ${newBalance.toLocaleString()}`,
        );
      }
    } catch (err) {
      toast.error((err as Error).message || "Failed to process repayment decision");
    }
  }

  // Calculate & Distribute Dividends
  async function handleDistributeDividends() {
    if (agmRate <= 0) {
      toast.error("Please enter a valid AGM dividend percentage rate");
      return;
    }

    setDistributing(true);
    try {
      let count = 0;
      let totalPayout = 0;

      for (const m of members) {
        const memberId = m.id || m.uid;
        if (!memberId) continue;
        const shareCapital = m.share_capital || 0;
        if (shareCapital > 0) {
          const dividendAmount = Math.round(shareCapital * (agmRate / 100));
          if (dividendAmount > 0) {
            // Credit member dividends balance
            await updateDoc(doc(db, "users", memberId), {
              dividends_balance: increment(dividendAmount),
            });

            // Log dividend transaction
            await addDoc(collection(db, "transactions"), {
              user_id: memberId,
              member_name: m.full_name || m.email || "Sacco Member",
              type: "dividend",
              amount: dividendAmount,
              payment_method: "agm_dividend_payout",
              status: "completed",
              description: `AGM Dividend Payout @ ${agmRate}% rate on Share Capital KES ${shareCapital.toLocaleString()}`,
              created_at: new Date().toISOString(),
            });

            count++;
            totalPayout += dividendAmount;
          }
        }
      }

      toast.success(
        `Distributed KES ${totalPayout.toLocaleString()} in dividends to ${count} members at ${agmRate}% AGM rate!`,
      );
    } catch (err) {
      toast.error((err as Error).message || "Dividend distribution failed");
    } finally {
      setDistributing(false);
    }
  }

  // Create Share Offering
  async function handleCreateOffering(e: React.FormEvent) {
    e.preventDefault();
    try {
      await addDoc(collection(db, "shares_offerings"), {
        title: offeringTitle,
        total_shares: offeringShares,
        available_shares: offeringShares,
        price_per_share: offeringPrice,
        status: "active",
        created_at: new Date().toISOString(),
      });
      toast.success("New Share Offering published successfully!");
      setOfferingTitle("");
    } catch (err) {
      toast.error((err as Error).message || "Failed to create share offering");
    }
  }

  // Approve Share Purchase
  async function handleApprovePurchase(pur: PurchaseItem) {
    try {
      const targetMemberId = pur.member_id || pur.user_id;

      // 1. Mark purchase approved
      await updateDoc(doc(db, "shares_purchases", pur.id), { status: "approved" });

      // 2. Increase member share capital
      if (targetMemberId) {
        await updateDoc(doc(db, "users", targetMemberId), {
          share_capital: increment(pur.total_cost || pur.total_amount || 0),
        });
      }

      // 3. Decrease available shares in offering
      if (pur.offering_id) {
        await updateDoc(doc(db, "shares_offerings", pur.offering_id), {
          available_shares: increment(-(pur.shares_count || 0)),
        });
      }

      // 4. Log transaction
      await addDoc(collection(db, "transactions"), {
        user_id: targetMemberId || "N/A",
        member_name: pur.member_name || pur.user_name || "Sacco Member",
        type: "share_purchase",
        amount: pur.total_cost || pur.total_amount || 0,
        payment_method: "share_purchase_approved",
        status: "completed",
        description: `Purchased ${pur.shares_count || 0} shares from ${pur.offering_title || "Offering"}`,
        created_at: new Date().toISOString(),
      });

      toast.success(
        `Share purchase approved! Credited KES ${(pur.total_cost || pur.total_amount || 0).toLocaleString()} to share capital.`,
      );
    } catch (err) {
      toast.error((err as Error).message || "Approval failed");
    }
  }

  // Reject Share Purchase
  async function handleRejectPurchase(pur: PurchaseItem) {
    try {
      const targetMemberId = pur.member_id || pur.user_id;
      await updateDoc(doc(db, "shares_purchases", pur.id), { status: "rejected" });

      if (pur.payment_method === "dividends" && targetMemberId) {
        await updateDoc(doc(db, "users", targetMemberId), {
          dividends_balance: increment(pur.total_cost || pur.total_amount || 0),
        });
      }

      toast.info(
        `Share purchase rejected.${pur.payment_method === "dividends" ? " Dividends refunded to member account." : ""}`,
      );
    } catch (err) {
      toast.error((err as Error).message || "Rejection failed");
    }
  }

  // Add Asset
  async function handleAddAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!assetName) return;
    try {
      await addDoc(collection(db, "sacco_assets"), {
        name: assetName,
        category: assetCategory,
        valuation: assetValue,
        created_at: new Date().toISOString(),
      });
      toast.success("Sacco Asset registered!");
      setAssetName("");
    } catch (err) {
      toast.error((err as Error).message || "Failed to register asset");
    }
  }

  // Approve or Reject Member Application
  async function handleMemberApproval(memberId: string, memberName: string, approve: boolean) {
    try {
      const status = approve ? "approved" : "rejected";
      await updateDoc(doc(db, "users", memberId), { status });
      if (approve) {
        toast.success(`Membership for ${memberName} approved successfully!`);
      } else {
        toast.info(`Membership application for ${memberName} rejected.`);
      }
    } catch (err) {
      toast.error((err as Error).message || "Action failed");
    }
  }

  // Staff Self-Account Deletion
  async function handleDeleteOwnStaffAccount() {
    if (!user) return;
    try {
      await updateDoc(doc(db, "users", user.uid), { status: "deleted" });
      await deleteDoc(doc(db, "users", user.uid));
      await user.delete();
      toast.info("Your Staff Account has been permanently deleted.");
      window.location.href = "/auth";
    } catch (err) {
      toast.error((err as Error).message || "Account deletion failed");
    }
  }

  const pendingMembers = members.filter(
    (m) => (m.role === "member" || !m.role) && m.status === "pending",
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sacco Staff Management Portal</h1>
          <p className="text-muted-foreground text-sm">
            Approve loans, calculate & distribute AGM dividends, publish share offerings, and track
            assets.
          </p>
        </div>

        {/* Permanent Staff Account Deletion */}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="outline"
              className="text-destructive border-destructive/30 hover:bg-destructive/10"
            >
              <Trash2 className="size-4 mr-1.5" /> Delete My Staff Account
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-destructive flex items-center gap-2">
                <ShieldAlert className="size-5" /> Permanent Staff Account Deletion
              </AlertDialogTitle>
              <AlertDialogDescription>
                WARNING: This action is permanent and cannot be undone. Your Sacco staff credentials
                and profile will be wiped completely.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteOwnStaffAccount}
                className="bg-destructive text-destructive-foreground"
              >
                Permanently Delete Account
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {/* Portal Tabs */}
      <Tabs defaultValue="loans" className="w-full">
        <TabsList className="grid w-full grid-cols-5 mb-6">
          <TabsTrigger value="loans" className="flex items-center gap-1.5">
            <Landmark className="size-4" /> Loans ({pendingLoans.length})
          </TabsTrigger>
          <TabsTrigger value="dividends" className="flex items-center gap-1.5">
            <Percent className="size-4" /> Dividend Calculator
          </TabsTrigger>
          <TabsTrigger value="shares" className="flex items-center gap-1.5">
            <PieChart className="size-4" /> Share Tranches ({sharePurchases.length})
          </TabsTrigger>
          <TabsTrigger value="assets" className="flex items-center gap-1.5">
            <Building2 className="size-4" /> Sacco Assets
          </TabsTrigger>
          <TabsTrigger value="members" className="flex items-center gap-1.5">
            <Users className="size-4" /> Members ({members.length})
            {pendingMembers.length > 0 && (
              <Badge variant="destructive" className="ml-1 text-[10px] px-1.5 py-0 h-4">
                {pendingMembers.length} pending
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Loans Tab */}
        <TabsContent value="loans" className="space-y-6">
          {/* Pending Loan Repayments & Clearance Queue */}
          <Card className="border-2 border-emerald-500/20 shadow-xs">
            <CardHeader className="bg-emerald-50/50 dark:bg-emerald-950/20 rounded-t-xl pb-4">
              <div className="flex justify-between items-center">
                <div>
                  <CardTitle className="flex items-center gap-2 text-emerald-900 dark:text-emerald-300">
                    <CheckCircle2 className="size-5 text-emerald-600" /> Loan Repayments & Clearance
                    Queue
                  </CardTitle>
                  <CardDescription className="text-emerald-700/80 dark:text-emerald-400/80">
                    Approve member loan repayments and full clearances so members can unlock and
                    take new loans.
                  </CardDescription>
                </div>
                {pendingRepayments.length > 0 && (
                  <Badge
                    variant="default"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                  >
                    {pendingRepayments.length} Pending Approval
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {pendingRepayments.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground text-sm">
                  No pending loan repayments or clearance requests awaiting staff approval.
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingRepayments.map((r) => {
                    const isFull =
                      r.is_full_clearance ||
                      (r.current_balance !== undefined && r.amount >= r.current_balance);
                    return (
                      <div
                        key={r.id}
                        className="border rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-card hover:bg-accent/5 transition-colors"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-base">{r.member_name}</span>
                            <Badge variant="outline" className="text-xs font-mono">
                              {r.membership_number || "RS-MEMBER"}
                            </Badge>
                            {isFull ? (
                              <Badge className="bg-emerald-600 text-white font-semibold">
                                Full Loan Clearance Request
                              </Badge>
                            ) : (
                              <Badge variant="secondary">Partial Repayment</Badge>
                            )}
                          </div>

                          <div className="text-sm font-semibold text-primary flex items-center gap-2">
                            <span>Repayment Amount: KES {r.amount.toLocaleString()}</span>
                            {r.current_balance !== undefined && (
                              <span className="text-xs text-muted-foreground font-normal">
                                (Current Balance: KES {r.current_balance.toLocaleString()})
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs text-muted-foreground bg-muted/40 p-2.5 rounded-lg border">
                            <div>
                              Payment Method:{" "}
                              <strong className="text-foreground capitalize">
                                {r.payment_method?.replace("_", " ")}
                              </strong>
                            </div>
                            <div>
                              Ref / Receipt:{" "}
                              <strong className="text-foreground font-mono">
                                {r.reference_number || "N/A"}
                              </strong>
                            </div>
                            {r.phone_number && (
                              <div>
                                Phone: <strong className="text-foreground">{r.phone_number}</strong>
                              </div>
                            )}
                            <div>
                              Submitted:{" "}
                              <strong className="text-foreground">
                                {r.created_at ? new Date(r.created_at).toLocaleDateString() : "-"}
                              </strong>
                            </div>
                            {r.notes && (
                              <div className="col-span-2">
                                Notes: <span className="text-foreground italic">"{r.notes}"</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            onClick={() => handleRepaymentDecision(r, true)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs"
                          >
                            <CheckCircle2 className="size-4 mr-1.5" /> Approve & Clear
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleRepaymentDecision(r, false)}
                          >
                            <XCircle className="size-4 mr-1.5" /> Reject
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Pending Loan Applications */}
          <Card>
            <CardHeader>
              <CardTitle>Pending Loan Applications</CardTitle>
              <CardDescription>
                Review and disburse member loan applications (Validated against 3x savings limit)
              </CardDescription>
            </CardHeader>
            <CardContent>
              {pendingLoans.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground text-sm">
                  No pending loan applications awaiting staff review.
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingLoans.map((l) => (
                    <div
                      key={l.id}
                      className="border rounded-xl p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
                    >
                      <div className="space-y-2">
                        <div>
                          <div className="font-bold text-base">
                            {l.member_name} ({l.membership_number})
                          </div>
                          <div className="text-sm font-semibold text-primary">
                            Requested Loan: KES {l.principal?.toLocaleString()} ({l.loan_type})
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            Term: {l.duration_months} Months @ {l.interest_rate || 12}% p.a. |
                            Purpose: "{l.purpose}"
                          </div>
                        </div>

                        {/* Guarantors Review */}
                        {l.guarantors && l.guarantors.length > 0 && (
                          <div className="text-xs bg-muted/40 p-2 rounded-lg border space-y-1">
                            <div className="font-semibold text-muted-foreground flex items-center gap-1">
                              <Users className="size-3 text-primary" /> Member Guarantors:
                            </div>
                            {l.guarantors.map((g, gi) => (
                              <div
                                key={gi}
                                className="flex justify-between pl-3 text-foreground font-medium"
                              >
                                <span>
                                  • {g.name} ({g.membership_number})
                                </span>
                                <span className="text-emerald-600 font-bold">
                                  KES {g.guaranteed_amount?.toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Collateral Review */}
                        {l.collateral && l.collateral.length > 0 && (
                          <div className="text-xs bg-muted/40 p-2 rounded-lg border space-y-1">
                            <div className="font-semibold text-muted-foreground flex items-center gap-1">
                              <Building2 className="size-3 text-primary" /> Submitted Collateral:
                            </div>
                            {l.collateral.map((c, ci) => (
                              <div
                                key={ci}
                                className="flex justify-between pl-3 text-foreground font-medium"
                              >
                                <span>
                                  • {c.type}: {c.description} ({c.reference_number || "N/A"})
                                </span>
                                <span className="text-primary font-bold">
                                  Valued KES {c.estimated_value?.toLocaleString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleLoanDecision(l, true)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <CheckCircle2 className="size-4 mr-1" /> Approve & Disburse
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleLoanDecision(l, false)}
                        >
                          <XCircle className="size-4 mr-1" /> Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Dividend Calculator Tab */}
        <TabsContent value="dividends">
          <Card>
            <CardHeader>
              <CardTitle>AGM Dividend Rate Calculator & Distribution Engine</CardTitle>
              <CardDescription>
                Calculate and credit dividends directly to members' Dividend Accounts based on their
                Share Capital.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="bg-accent/10 border border-accent/20 rounded-xl p-6 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-semibold text-base">
                    Annual General Meeting (AGM) Agreed Dividend Rate
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Formula: Member Dividend = Member Share Capital x (AGM Rate / 100)
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-32">
                    <Input
                      type="number"
                      step="0.5"
                      min="1"
                      max="100"
                      value={agmRate}
                      onChange={(e) => setAgmRate(parseFloat(e.target.value) || 0)}
                      className="font-bold text-lg text-center"
                    />
                  </div>
                  <span className="font-bold text-xl">%</span>
                  <Button
                    onClick={handleDistributeDividends}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                    disabled={distributing}
                  >
                    {distributing
                      ? "Calculating & Crediting..."
                      : "Distribute Dividends to All Members"}
                  </Button>
                </div>
              </div>

              {/* Members Share Capital Table Preview */}
              <div>
                <h3 className="text-sm font-semibold mb-3">Members Dividend Calculation Preview</h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Member Name</TableHead>
                      <TableHead>Member ID</TableHead>
                      <TableHead>Share Capital</TableHead>
                      <TableHead className="text-right">Projected Dividend ({agmRate}%)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {members.map((m) => {
                      const shareCap = m.share_capital || 0;
                      const projDiv = Math.round(shareCap * (agmRate / 100));
                      return (
                        <TableRow key={m.id}>
                          <TableCell className="font-medium">{m.full_name || m.email}</TableCell>
                          <TableCell className="font-mono text-xs">
                            {m.membership_number || "-"}
                          </TableCell>
                          <TableCell className="font-semibold">
                            KES {shareCap.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-bold text-emerald-600">
                            KES {projDiv.toLocaleString()}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Share Tranches Tab */}
        <TabsContent value="shares">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Create Offering */}
            <Card>
              <CardHeader>
                <CardTitle>Publish New Share Offering</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateOffering} className="space-y-4">
                  <div>
                    <Label htmlFor="off-title">Offering Title</Label>
                    <Input
                      id="off-title"
                      required
                      value={offeringTitle}
                      onChange={(e) => setOfferingTitle(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="off-shares">Total Shares</Label>
                      <Input
                        id="off-shares"
                        type="number"
                        required
                        value={offeringShares}
                        onChange={(e) => setOfferingShares(parseInt(e.target.value) || 0)}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="off-price">Price Per Share (KES)</Label>
                      <Input
                        id="off-price"
                        type="number"
                        required
                        value={offeringPrice}
                        onChange={(e) => setOfferingPrice(parseFloat(e.target.value) || 0)}
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full bg-primary">
                    <Plus className="size-4 mr-1" /> Publish Offering
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Pending Share Purchases */}
            <Card>
              <CardHeader>
                <CardTitle>Pending Member Share Purchases</CardTitle>
              </CardHeader>
              <CardContent>
                {sharePurchases.length === 0 ? (
                  <div className="py-6 text-center text-muted-foreground text-sm">
                    No share purchases pending approval.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {sharePurchases.map((pur) => (
                      <div
                        key={pur.id}
                        className="border rounded-xl p-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-sm bg-card"
                      >
                        <div className="space-y-1">
                          <div className="font-semibold flex items-center gap-2">
                            <span>{pur.member_name}</span>
                            {pur.payment_method === "dividends" ? (
                              <Badge className="bg-emerald-600 text-white text-[10px]">
                                Paid with Dividends
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px]">
                                Direct / Cash
                              </Badge>
                            )}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {pur.offering_title || "Share Purchase"}:{" "}
                            <strong className="text-foreground">
                              {pur.shares_count} shares = KES{" "}
                              {(pur.total_cost || pur.total_amount || 0).toLocaleString()}
                            </strong>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs"
                            onClick={() => handleApprovePurchase(pur)}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="text-xs"
                            onClick={() => handleRejectPurchase(pur)}
                          >
                            Reject
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Assets Tab */}
        <TabsContent value="assets">
          <div className="grid gap-6 md:grid-cols-3">
            <Card className="md:col-span-1">
              <CardHeader>
                <CardTitle>Register Sacco Asset</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddAsset} className="space-y-4">
                  <div>
                    <Label htmlFor="ast-name">Asset Name</Label>
                    <Input
                      id="ast-name"
                      placeholder="e.g. Sacco Plaza Commercial Building"
                      required
                      value={assetName}
                      onChange={(e) => setAssetName(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ast-cat">Category</Label>
                    <Input
                      id="ast-cat"
                      value={assetCategory}
                      onChange={(e) => setAssetCategory(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ast-val">Current Valuation (KES)</Label>
                    <Input
                      id="ast-val"
                      type="number"
                      required
                      value={assetValue}
                      onChange={(e) => setAssetValue(parseFloat(e.target.value) || 0)}
                      className="mt-1"
                    />
                  </div>
                  <Button type="submit" className="w-full bg-primary">
                    Register Asset
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle>Sacco Asset Register</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Asset Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Valuation (KES)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assets.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-semibold">{a.name}</TableCell>
                        <TableCell>{a.category}</TableCell>
                        <TableCell className="text-right font-bold text-primary">
                          KES {a.valuation?.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Members List Tab */}
        <TabsContent value="members" className="space-y-6">
          {/* Pending Member Applications Section */}
          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Users className="size-4 text-amber-600" /> Pending Member Applications
                  </CardTitle>
                  <CardDescription className="text-xs">
                    New members awaiting Sacco Staff membership approval
                  </CardDescription>
                </div>
                <Badge variant={pendingMembers.length > 0 ? "destructive" : "secondary"}>
                  {pendingMembers.length} Awaiting Approval
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              {pendingMembers.length === 0 ? (
                <div className="py-6 text-center text-muted-foreground text-sm">
                  No pending member applications at this time. All new members are verified.
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingMembers.map((m) => (
                    <div
                      key={m.id}
                      className="border bg-card rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-2xs"
                    >
                      <div>
                        <div className="font-bold text-sm">
                          {m.full_name || "Unnamed Applicant"}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Email: {m.email} | Phone: {m.phone || "N/A"} | Mem #:{" "}
                          <span className="font-mono">{m.membership_number || "RS-NEW"}</span>
                        </div>
                        <div className="text-[11px] text-amber-600 font-medium mt-0.5">
                          Status: Pending Staff Approval
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          onClick={() => handleMemberApproval(m.id, m.full_name || m.email, true)}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs"
                        >
                          <CheckCircle2 className="size-3.5 mr-1" /> Approve Membership
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleMemberApproval(m.id, m.full_name || m.email, false)}
                          className="h-8 text-xs"
                        >
                          <XCircle className="size-3.5 mr-1" /> Reject Application
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Sacco Members Register */}
          <Card>
            <CardHeader>
              <CardTitle>Sacco Members Register</CardTitle>
              <CardDescription>Full membership roster and account status</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Membership #</TableHead>
                    <TableHead>Savings</TableHead>
                    <TableHead>Share Capital</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">{m.full_name || m.email}</TableCell>
                      <TableCell className="capitalize">{m.role || "member"}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {m.membership_number || "-"}
                      </TableCell>
                      <TableCell>KES {(m.savings_balance || 0).toLocaleString()}</TableCell>
                      <TableCell>KES {(m.share_capital || 0).toLocaleString()}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            m.status === "approved"
                              ? "default"
                              : m.status === "pending"
                                ? "secondary"
                                : "destructive"
                          }
                        >
                          {m.status || "approved"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {m.status === "pending" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleMemberApproval(m.id, m.full_name || m.email, true)}
                            className="h-7 text-xs border-emerald-600 text-emerald-600 hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="size-3 mr-1" /> Approve
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
