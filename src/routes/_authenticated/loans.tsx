import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { useUserProfile } from "@/lib/session";
import { Loan, LoanGuarantor, LoanCollateral, UserProfile, LoanRepayment } from "@/types";
import { collection, query, where, addDoc, onSnapshot } from "firebase/firestore";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Plus,
  Trash2,
  Building2,
  FileCheck,
  Users,
  CheckCircle2,
  Clock,
  CreditCard,
  Wallet,
  Landmark,
  Sparkles,
  ArrowRight,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/loans")({
  head: () => ({
    meta: [
      { title: "Loans & Repayments — Rupsa Sacco" },
      {
        name: "description",
        content:
          "Apply for Sacco loans, submit loan clearance repayments, and track staff approval status.",
      },
    ],
  }),
  component: LoansPage,
});

export function LoansPage() {
  const user = auth.currentUser;
  const { profile } = useUserProfile(user?.uid);

  const [loans, setLoans] = useState<Loan[]>([]);
  const [repayments, setRepayments] = useState<LoanRepayment[]>([]);
  const [approvedMembers, setApprovedMembers] = useState<UserProfile[]>([]);

  // Loan Application Form State
  const [loanType, setLoanType] = useState<string>("development");
  const [principal, setPrincipal] = useState<number>(50000);
  const [durationMonths, setDurationMonths] = useState<number>(12);
  const [purpose, setPurpose] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Loan Repayment Form State
  const [repayAmount, setRepayAmount] = useState<number>(0);
  const [repayMethod, setRepayMethod] = useState<string>("mpesa");
  const [repayPhone, setRepayPhone] = useState<string>("");
  const [repayRef, setRepayRef] = useState<string>("");
  const [repayNotes, setRepayNotes] = useState<string>("");
  const [submittingRepayment, setSubmittingRepayment] = useState(false);

  // Guarantors State
  const [guarantors, setGuarantors] = useState<LoanGuarantor[]>([]);
  const [selectedGuarantorUid, setSelectedGuarantorUid] = useState<string>("");
  const [guaranteeAmountInput, setGuaranteeAmountInput] = useState<number>(25000);

  // Collateral Assets State
  const [collateralList, setCollateralList] = useState<LoanCollateral[]>([]);
  const [collateralType, setCollateralType] = useState("Land Title Deed");
  const [collateralDesc, setCollateralDesc] = useState("");
  const [collateralRef, setCollateralRef] = useState("");
  const [collateralValue, setCollateralValue] = useState<number>(100000);

  useEffect(() => {
    if (!user) return;

    // 1. Fetch member's loans
    const qLoans = query(collection(db, "loans"), where("member_id", "==", user.uid));
    const unsubLoans = onSnapshot(qLoans, (snap) => {
      setLoans(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Loan));
    });

    // 2. Fetch member's loan repayments
    const qRepay = query(collection(db, "loan_repayments"), where("member_id", "==", user.uid));
    const unsubRepay = onSnapshot(qRepay, (snap) => {
      setRepayments(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as LoanRepayment));
    });

    // 3. Fetch approved Sacco members (for guarantor selection)
    const qMembers = query(collection(db, "users"), where("status", "==", "approved"));
    const unsubMembers = onSnapshot(qMembers, (snap) => {
      const list = snap.docs
        .map((d) => ({ uid: d.id, ...d.data() }) as UserProfile)
        .filter((m) => m.uid !== user.uid); // Exclude self
      setApprovedMembers(list);
    });

    return () => {
      unsubLoans();
      unsubRepay();
      unsubMembers();
    };
  }, [user]);

  const savingsBalance = profile?.savings_balance || 0;
  // STRICT 3X SAVINGS LIMIT
  const maxBorrowingLimit = savingsBalance * 3;

  const hasActiveOrPendingLoan = loans.some(
    (l) =>
      l.status === "pending" ||
      l.status === "approved" ||
      l.status === "repaying" ||
      l.status === "disbursed",
  );

  const activeLoan = loans.find(
    (l) => l.status === "approved" || l.status === "disbursed" || l.status === "repaying",
  );

  const currentActiveBalance = activeLoan
    ? activeLoan.balance !== undefined
      ? activeLoan.balance
      : activeLoan.principal || activeLoan.amount || 0
    : 0;

  const hasClearedPreviousLoan =
    loans.some((l) => l.status === "repaid") && !hasActiveOrPendingLoan;

  // Auto-fill phone and default amount when active loan updates
  useEffect(() => {
    if (activeLoan && currentActiveBalance > 0 && repayAmount === 0) {
      setRepayAmount(currentActiveBalance);
    }
    if (profile?.phone && !repayPhone) {
      setRepayPhone(profile.phone);
    }
  }, [activeLoan, currentActiveBalance, profile, repayAmount, repayPhone]);

  // Totals for security validation
  const totalGuaranteed = guarantors.reduce((sum, g) => sum + Number(g.guaranteed_amount || 0), 0);
  const totalCollateralVal = collateralList.reduce(
    (sum, c) => sum + Number(c.estimated_value || 0),
    0,
  );
  const totalSecurityVal = totalGuaranteed + totalCollateralVal;

  // Add Guarantor to local form list
  function handleAddGuarantor() {
    if (!selectedGuarantorUid) {
      toast.error("Please select a Sacco member to be a guarantor.");
      return;
    }

    const gMember = approvedMembers.find((m) => m.uid === selectedGuarantorUid);
    if (!gMember) {
      toast.error("Selected member not found.");
      return;
    }

    if (guarantors.some((g) => g.uid === selectedGuarantorUid)) {
      toast.error("This guarantor is already added to your application.");
      return;
    }

    if (!guaranteeAmountInput || guaranteeAmountInput <= 0) {
      toast.error("Please enter a valid guaranteed amount in KES.");
      return;
    }

    setGuarantors([
      ...guarantors,
      {
        uid: gMember.uid,
        name: gMember.full_name || gMember.email,
        membership_number: gMember.membership_number || "RS-MEMBER",
        email: gMember.email,
        guaranteed_amount: Number(guaranteeAmountInput),
      },
    ]);

    setSelectedGuarantorUid("");
    toast.success(
      `Added ${gMember.full_name || gMember.email} as Guarantor for KES ${guaranteeAmountInput.toLocaleString()}`,
    );
  }

  function handleRemoveGuarantor(uid: string) {
    setGuarantors(guarantors.filter((g) => g.uid !== uid));
  }

  // Add Collateral to local form list
  function handleAddCollateral() {
    if (!collateralDesc) {
      toast.error("Please describe the collateral asset.");
      return;
    }
    if (!collateralValue || collateralValue <= 0) {
      toast.error("Please enter a valid market value for the asset.");
      return;
    }

    setCollateralList([
      ...collateralList,
      {
        type: collateralType,
        description: collateralDesc,
        reference_number: collateralRef || "N/A",
        estimated_value: Number(collateralValue),
      },
    ]);

    setCollateralDesc("");
    setCollateralRef("");
    toast.success(
      `Pledged collateral added: ${collateralType} valued at KES ${collateralValue.toLocaleString()}`,
    );
  }

  function handleRemoveCollateral(index: number) {
    setCollateralList(collateralList.filter((_, idx) => idx !== index));
  }

  // Submit Loan Application
  async function handleSubmitLoan(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !profile) return;

    if (hasActiveOrPendingLoan) {
      toast.error(
        "You already have an active or pending loan application. Clear existing loans before applying.",
      );
      return;
    }

    if (principal > maxBorrowingLimit) {
      toast.error(
        `Loan amount KES ${principal.toLocaleString()} exceeds your maximum 3x savings limit (KES ${maxBorrowingLimit.toLocaleString()}).`,
      );
      return;
    }

    if (totalSecurityVal < principal) {
      toast.error(
        `Insufficient security! Total security (KES ${totalSecurityVal.toLocaleString()}) must equal or exceed loan principal (KES ${principal.toLocaleString()}).`,
      );
      return;
    }

    setSubmitting(true);
    try {
      await addDoc(collection(db, "loans"), {
        member_id: user.uid,
        member_name: profile.full_name || user.email,
        membership_number: profile.membership_number || "RS-10001",
        loan_type: loanType,
        principal,
        balance: principal,
        repaid_amount: 0,
        interest_rate: 12,
        duration_months: durationMonths,
        purpose,
        guarantors,
        collateral: collateralList,
        collateral_value: totalCollateralVal,
        status: "pending",
        created_at: new Date().toISOString(),
      });

      toast.success(
        "Loan application submitted! Sacco staff will verify security and disburse funds.",
      );
      setPurpose("");
      setGuarantors([]);
      setCollateralList([]);
    } catch (err) {
      toast.error((err as Error).message || "Failed to submit loan application");
    } finally {
      setSubmitting(false);
    }
  }

  // Submit Loan Repayment Request
  async function handleRepayLoan(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !profile || !activeLoan) return;

    if (repayAmount <= 0) {
      toast.error("Please enter a valid repayment amount in KES.");
      return;
    }

    if (repayAmount > currentActiveBalance) {
      toast.error(
        `Repayment amount cannot exceed current outstanding loan balance of KES ${currentActiveBalance.toLocaleString()}`,
      );
      return;
    }

    if (repayMethod === "savings_balance" && savingsBalance < repayAmount) {
      toast.error(
        `Insufficient savings balance (KES ${savingsBalance.toLocaleString()}) to cover loan repayment of KES ${repayAmount.toLocaleString()}`,
      );
      return;
    }

    setSubmittingRepayment(true);
    try {
      const isFull = repayAmount >= currentActiveBalance;
      const refCode = repayRef || `LRP-${Math.floor(100000 + Math.random() * 900000)}`;

      await addDoc(collection(db, "loan_repayments"), {
        loan_id: activeLoan.id,
        member_id: user.uid,
        member_name: profile.full_name || user.email,
        membership_number: profile.membership_number || "RS-MEMBER",
        loan_type: activeLoan.loan_type || "loan",
        principal: activeLoan.principal || activeLoan.amount || 0,
        current_balance: currentActiveBalance,
        amount: repayAmount,
        payment_method: repayMethod,
        phone_number: repayPhone || profile.phone || "",
        reference_number: refCode,
        notes: repayNotes || (isFull ? "Full Loan Clearance Payment" : "Partial Loan Repayment"),
        is_full_clearance: isFull,
        status: "pending",
        created_at: new Date().toISOString(),
      });

      toast.success(
        isFull
          ? `Full loan clearance request of KES ${repayAmount.toLocaleString()} submitted! Sacco Staff will review and approve your clearance.`
          : `Loan repayment request of KES ${repayAmount.toLocaleString()} submitted! Awaiting Sacco Staff verification.`,
      );

      setRepayNotes("");
      setRepayRef("");
    } catch (err) {
      toast.error((err as Error).message || "Failed to submit loan repayment request");
    } finally {
      setSubmittingRepayment(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border rounded-2xl p-6 shadow-xs">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Sacco Loans & Repayments Portal</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Apply for credit backed by guarantors & collateral, or submit loan repayments to clear
            existing loans and qualify for new borrowing.
          </p>
        </div>

        <div className="bg-primary/10 border border-primary/20 rounded-xl px-4 py-2.5 text-right shrink-0">
          <div className="text-xs text-muted-foreground font-medium">
            Borrowing Power (3x Savings)
          </div>
          <div className="text-lg font-bold text-primary">
            KES {maxBorrowingLimit.toLocaleString()}
          </div>
          <div className="text-[10px] text-muted-foreground">
            Savings: KES {savingsBalance.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Loan Clearance Celebration Banner */}
      {hasClearedPreviousLoan && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-950 dark:text-emerald-200 rounded-xl p-4 flex items-start gap-3 shadow-xs">
          <Sparkles className="size-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-sm flex items-center gap-2">
              <span>Previous Loan Fully Cleared & Approved!</span>
              <Badge className="bg-emerald-600 text-white text-[10px]">Cleared</Badge>
            </div>
            <div className="text-xs text-emerald-800 dark:text-emerald-300">
              Congratulations! Sacco Staff has verified and approved your full loan clearance. You
              are now unblocked and eligible to apply for a new loan below.
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Loan Application Form (Span 7) */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="border shadow-xs">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <FileCheck className="size-5 text-primary" /> Apply for a Sacco Loan
              </CardTitle>
              <CardDescription>
                Submit loan request. Must be backed by Sacco member guarantors or asset collateral
                equal to or exceeding requested principal.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {hasActiveOrPendingLoan ? (
                <div className="bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 rounded-xl p-4 space-y-2">
                  <div className="font-bold text-sm flex items-center gap-1.5">
                    <ShieldAlert className="size-4 text-amber-600" /> Loan Application Locked
                  </div>
                  <p className="text-xs text-amber-800 dark:text-amber-300">
                    You currently have an active or pending loan application. Sacco policy requires
                    existing loans to be fully paid and cleared by Sacco Staff before a new loan
                    application can be submitted.
                  </p>
                  {activeLoan && (
                    <div className="text-xs font-semibold text-amber-900 dark:text-amber-200 pt-1">
                      Outstanding Active Loan Balance: KES {currentActiveBalance.toLocaleString()} —
                      See repayment section on the right to clear your loan.
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSubmitLoan} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">Loan Product Category</Label>
                      <Select value={loanType} onValueChange={setLoanType}>
                        <SelectTrigger className="h-10">
                          <SelectValue placeholder="Select Product" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="development">Development Loan (12% p.a.)</SelectItem>
                          <SelectItem value="emergency">Emergency Loan (10% p.a.)</SelectItem>
                          <SelectItem value="school_fees">
                            Education / School Fees (8% p.a.)
                          </SelectItem>
                          <SelectItem value="asset_finance">
                            Asset Finance Loan (14% p.a.)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">Repayment Term (Months)</Label>
                      <Select
                        value={durationMonths.toString()}
                        onValueChange={(val) => setDurationMonths(parseInt(val))}
                      >
                        <SelectTrigger className="h-10">
                          <SelectValue placeholder="Select Duration" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="6">6 Months</SelectItem>
                          <SelectItem value="12">12 Months (1 Year)</SelectItem>
                          <SelectItem value="24">24 Months (2 Years)</SelectItem>
                          <SelectItem value="36">36 Months (3 Years)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label className="text-xs font-semibold">
                        Requested Principal Amount (KES)
                      </Label>
                      <span className="text-xs font-mono text-muted-foreground">
                        Max Allowed: KES {maxBorrowingLimit.toLocaleString()}
                      </span>
                    </div>
                    <Input
                      type="number"
                      step="1000"
                      min="5000"
                      max={maxBorrowingLimit}
                      value={principal}
                      onChange={(e) => setPrincipal(Number(e.target.value))}
                      className="h-10 font-bold text-base"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">Loan Purpose & Business Remarks</Label>
                    <Textarea
                      placeholder="Specify what the funds will be used for..."
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      className="min-h-[70px] text-xs"
                      required
                    />
                  </div>

                  {/* Security Section: Guarantors & Collateral */}
                  <div className="border rounded-xl p-4 bg-muted/20 space-y-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <div className="font-bold text-sm flex items-center gap-1.5">
                          <ShieldCheck className="size-4 text-emerald-600" /> Loan Security &
                          Backing
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Guarantors + Collateral total value must equal at least KES{" "}
                          {principal.toLocaleString()}
                        </p>
                      </div>

                      <Badge
                        variant={totalSecurityVal >= principal ? "default" : "destructive"}
                        className="text-xs font-mono"
                      >
                        Security: KES {totalSecurityVal.toLocaleString()} /{" "}
                        {principal.toLocaleString()}
                      </Badge>
                    </div>

                    {/* Section A: Sacco Member Guarantors */}
                    <div className="space-y-3 pt-2 border-t">
                      <Label className="text-xs font-semibold flex items-center gap-1 text-muted-foreground">
                        <Users className="size-3.5 text-primary" /> 1. Add Sacco Member Guarantors
                      </Label>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        <div className="md:col-span-1">
                          <Select
                            value={selectedGuarantorUid}
                            onValueChange={setSelectedGuarantorUid}
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue placeholder="Select Member" />
                            </SelectTrigger>
                            <SelectContent>
                              {approvedMembers.map((m) => (
                                <SelectItem key={m.uid} value={m.uid} className="text-xs">
                                  {m.full_name || m.email} ({m.membership_number || "RS-MEMBER"})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="md:col-span-1">
                          <Input
                            type="number"
                            placeholder="Guarantee Amount (KES)"
                            value={guaranteeAmountInput}
                            onChange={(e) => setGuaranteeAmountInput(Number(e.target.value))}
                            className="h-9 text-xs"
                          />
                        </div>

                        <Button
                          type="button"
                          onClick={handleAddGuarantor}
                          variant="secondary"
                          size="sm"
                          className="h-9 text-xs font-semibold"
                        >
                          <Plus className="size-3.5 mr-1" /> Add Guarantor
                        </Button>
                      </div>

                      {/* Display added guarantors */}
                      {guarantors.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {guarantors.map((g) => (
                            <div
                              key={g.uid}
                              className="flex items-center justify-between bg-card border rounded-lg px-3 py-2 text-xs"
                            >
                              <div>
                                <span className="font-semibold">{g.name}</span>{" "}
                                <span className="text-muted-foreground">
                                  ({g.membership_number})
                                </span>
                                <div className="text-emerald-600 font-bold">
                                  Guarantee: KES {g.guaranteed_amount.toLocaleString()}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveGuarantor(g.uid)}
                                className="text-destructive h-7 w-7 p-0"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Section B: Asset Collateral */}
                    <div className="space-y-3 pt-2 border-t">
                      <Label className="text-xs font-semibold flex items-center gap-1 text-muted-foreground">
                        <Building2 className="size-3.5 text-primary" /> 2. Add Asset Collateral
                      </Label>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <Select value={collateralType} onValueChange={setCollateralType}>
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue placeholder="Asset Category" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Land Title Deed">Land Title Deed</SelectItem>
                            <SelectItem value="Logbook / Vehicle">
                              Logbook / Motor Vehicle
                            </SelectItem>
                            <SelectItem value="Fixed Deposit Receipt">
                              Fixed Deposit Receipt
                            </SelectItem>
                            <SelectItem value="Shares Certificate">Shares Certificate</SelectItem>
                          </SelectContent>
                        </Select>

                        <Input
                          type="number"
                          placeholder="Estimated Value (KES)"
                          value={collateralValue}
                          onChange={(e) => setCollateralValue(Number(e.target.value))}
                          className="h-9 text-xs"
                        />

                        <Input
                          placeholder="Description (e.g. Plot 405 Ruiru)"
                          value={collateralDesc}
                          onChange={(e) => setCollateralDesc(e.target.value)}
                          className="h-9 text-xs"
                        />

                        <Input
                          placeholder="Ref / Serial No. (e.g. TITLE-90231)"
                          value={collateralRef}
                          onChange={(e) => setCollateralRef(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>

                      <Button
                        type="button"
                        onClick={handleAddCollateral}
                        variant="outline"
                        size="sm"
                        className="w-full h-8 text-xs font-semibold"
                      >
                        <Plus className="size-3.5 mr-1" /> Add Pledged Collateral Asset
                      </Button>

                      {/* Display added collateral */}
                      {collateralList.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {collateralList.map((c, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between bg-card border rounded-lg px-3 py-2 text-xs"
                            >
                              <div>
                                <span className="font-semibold">
                                  {c.type}: {c.description}
                                </span>{" "}
                                <span className="text-muted-foreground">
                                  ({c.reference_number})
                                </span>
                                <div className="text-primary font-bold">
                                  Market Value: KES {c.estimated_value.toLocaleString()}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveCollateral(idx)}
                                className="text-destructive h-7 w-7 p-0"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-primary font-semibold h-11 text-base shadow-xs"
                    disabled={submitting || hasActiveOrPendingLoan || savingsBalance <= 0}
                  >
                    {hasActiveOrPendingLoan
                      ? "Active or Pending Loan Exists"
                      : savingsBalance <= 0
                        ? "Deposit Savings to Qualify"
                        : submitting
                          ? "Submitting Application..."
                          : "Submit Loan Request with Security"}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Loan Clearance, Repayments & History (Span 5) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Active Loan Payment & Clearance Card */}
          {activeLoan && (
            <Card className="border-2 border-primary/30 shadow-xs relative overflow-hidden">
              <CardHeader className="bg-primary/5 pb-3">
                <div className="flex justify-between items-center">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Landmark className="size-5 text-primary" /> Pay & Clear Active Loan
                  </CardTitle>
                  <Badge variant="default" className="capitalize">
                    {activeLoan.status}
                  </Badge>
                </div>
                <CardDescription>
                  Make repayments or clear your remaining loan balance for Sacco Staff approval.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-muted/40 border text-xs">
                  <div>
                    <span className="text-muted-foreground">Loan Principal:</span>
                    <div className="text-sm font-bold">
                      KES {(activeLoan.principal || activeLoan.amount || 0).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Outstanding Balance:</span>
                    <div className="text-sm font-bold text-destructive">
                      KES {currentActiveBalance.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Repaid So Far:</span>
                    <div className="text-sm font-bold text-emerald-600">
                      KES {(activeLoan.repaid_amount || 0).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Interest Rate:</span>
                    <div className="text-sm font-bold">{activeLoan.interest_rate || 12}% p.a.</div>
                  </div>
                </div>

                <form onSubmit={handleRepayLoan} className="space-y-4 pt-1">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <Label className="text-xs font-semibold">Repayment Amount (KES)</Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setRepayAmount(currentActiveBalance)}
                        className="text-[11px] h-6 px-2 text-primary font-bold"
                      >
                        Clear Full Loan (KES {currentActiveBalance.toLocaleString()})
                      </Button>
                    </div>
                    <Input
                      type="number"
                      min="100"
                      max={currentActiveBalance}
                      value={repayAmount}
                      onChange={(e) => setRepayAmount(Number(e.target.value))}
                      className="h-10 font-bold text-base"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">Payment Channel</Label>
                    <Select value={repayMethod} onValueChange={setRepayMethod}>
                      <SelectTrigger className="h-10">
                        <SelectValue placeholder="Select Payment Channel" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mpesa">M-Pesa Mobile Money Express</SelectItem>
                        <SelectItem value="savings_balance">
                          Deduct from Sacco Savings Account
                        </SelectItem>
                        <SelectItem value="bank_transfer">
                          Direct Bank Wire / Cash Deposit
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {repayMethod === "mpesa" && (
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">M-Pesa Phone Number</Label>
                      <Input
                        placeholder="e.g. 0712345678"
                        value={repayPhone}
                        onChange={(e) => setRepayPhone(e.target.value)}
                        className="h-9 text-xs"
                        required
                      />
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">
                      {repayMethod === "mpesa"
                        ? "M-Pesa Transaction Code / Ref"
                        : "Bank Reference Code / Receipt No."}
                    </Label>
                    <Input
                      placeholder={repayMethod === "mpesa" ? "e.g. QHK981023X" : "e.g. TXN-892301"}
                      value={repayRef}
                      onChange={(e) => setRepayRef(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">Remarks / Payment Notes</Label>
                    <Input
                      placeholder="e.g. Full loan clearance payment for Q3"
                      value={repayNotes}
                      onChange={(e) => setRepayNotes(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>

                  <Button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold h-11 shadow-xs"
                    disabled={submittingRepayment || currentActiveBalance <= 0}
                  >
                    {submittingRepayment
                      ? "Submitting Repayment Request..."
                      : repayAmount >= currentActiveBalance
                        ? `Submit Full Loan Clearance (KES ${repayAmount.toLocaleString()})`
                        : `Submit Loan Repayment (KES ${repayAmount.toLocaleString()})`}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Submitted Repayments & Clearance Status */}
          {repayments.length > 0 && (
            <Card className="border shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Clock className="size-4 text-primary" /> Repayment History & Approval Status
                </CardTitle>
                <CardDescription className="text-xs">
                  Track repayment submissions awaiting staff verification and loan clearance.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {repayments.map((r) => (
                  <div key={r.id} className="border rounded-xl p-3 text-xs space-y-2 bg-card">
                    <div className="flex justify-between items-center">
                      <div className="font-bold text-sm">KES {r.amount?.toLocaleString()}</div>
                      <Badge
                        variant={
                          r.status === "approved"
                            ? "default"
                            : r.status === "rejected"
                              ? "destructive"
                              : "secondary"
                        }
                        className="capitalize text-[10px]"
                      >
                        {r.status === "approved" ? "Staff Approved" : r.status}
                      </Badge>
                    </div>

                    <div className="flex justify-between text-muted-foreground text-[11px]">
                      <span>
                        Method:{" "}
                        <strong className="text-foreground capitalize">
                          {r.payment_method?.replace("_", " ")}
                        </strong>
                      </span>
                      <span>
                        Ref:{" "}
                        <strong className="text-foreground font-mono">
                          {r.reference_number || "N/A"}
                        </strong>
                      </span>
                    </div>

                    {r.is_full_clearance && (
                      <div className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="size-3" /> Full Loan Clearance Submission
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Loan History & Application Status */}
          <Card className="border shadow-xs">
            <CardHeader>
              <CardTitle className="text-lg">Your Loan Portfolio</CardTitle>
              <CardDescription>
                Track application status, guarantors, and collateral backing.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loans.length === 0 ? (
                <div className="py-8 text-center text-muted-foreground text-sm">
                  You haven't submitted any loan applications yet. Fill in the security form on the
                  left to apply.
                </div>
              ) : (
                <div className="space-y-4">
                  {loans.map((l) => (
                    <div
                      key={l.id}
                      className="border rounded-xl p-4 space-y-3 text-sm bg-card hover:bg-secondary/10 transition-colors"
                    >
                      <div className="flex justify-between items-center">
                        <div className="font-bold text-base capitalize">{l.loan_type} Loan</div>
                        <Badge
                          variant={
                            l.status === "approved" || l.status === "disbursed"
                              ? "default"
                              : l.status === "repaid"
                                ? "outline"
                                : l.status === "rejected"
                                  ? "destructive"
                                  : "secondary"
                          }
                          className="capitalize"
                        >
                          {l.status === "repaid" ? "Fully Repaid & Cleared" : l.status}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-lg">
                        <div>
                          Principal:{" "}
                          <strong className="text-foreground">
                            KES {l.principal?.toLocaleString()}
                          </strong>
                        </div>
                        <div>
                          Balance:{" "}
                          <strong
                            className={
                              l.status === "repaid"
                                ? "text-emerald-600 font-bold"
                                : "text-foreground"
                            }
                          >
                            KES{" "}
                            {(l.balance !== undefined
                              ? l.balance
                              : l.principal || 0
                            ).toLocaleString()}
                          </strong>
                        </div>
                        <div>
                          Repaid:{" "}
                          <strong className="text-emerald-600">
                            KES {(l.repaid_amount || 0).toLocaleString()}
                          </strong>
                        </div>
                        <div>
                          Term:{" "}
                          <strong className="text-foreground">{l.duration_months} Months</strong>
                        </div>
                      </div>

                      {l.purpose && (
                        <div className="text-xs italic text-muted-foreground">"{l.purpose}"</div>
                      )}

                      {/* Display Guarantors */}
                      {l.guarantors && l.guarantors.length > 0 && (
                        <div className="text-xs border-t pt-2 space-y-1">
                          <div className="font-semibold flex items-center gap-1 text-muted-foreground">
                            <Users className="size-3 text-primary" /> Sacco Guarantors:
                          </div>
                          {l.guarantors.map((g, gi) => (
                            <div
                              key={gi}
                              className="flex justify-between pl-4 text-foreground font-medium"
                            >
                              <span>
                                • {g.name} ({g.membership_number})
                              </span>
                              <span className="text-emerald-600">
                                KES {g.guaranteed_amount?.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Display Collateral Assets */}
                      {l.collateral && l.collateral.length > 0 && (
                        <div className="text-xs border-t pt-2 space-y-1">
                          <div className="font-semibold flex items-center gap-1 text-muted-foreground">
                            <Building2 className="size-3 text-primary" /> Pledged Collateral:
                          </div>
                          {l.collateral.map((c, ci) => (
                            <div
                              key={ci}
                              className="flex justify-between pl-4 text-foreground font-medium"
                            >
                              <span>
                                • {c.type}: {c.description}
                              </span>
                              <span className="text-primary">
                                KES {c.estimated_value?.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
