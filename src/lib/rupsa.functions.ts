import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const AskInput = z.object({ question: z.string().min(1).max(500) });

export const askRupsa = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => AskInput.parse(v))
  .handler(async ({ data }) => {
    const { askRupsaRag } = await import("./rupsa-rag.server");
    const result = await askRupsaRag(data.question, "");
    return result;
  });

// -------- Staff/Admin server functions --------

const TxnInput = z.object({
  account_id: z.string().uuid(),
  kind: z.enum(["deposit", "withdrawal", "fee"]),
  amount: z.number().positive(),
  note: z.string().max(200).optional(),
});

export const recordTransaction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => TxnInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const allowed = roles?.some((r) => r.role === "staff" || r.role === "admin");
    if (!allowed) throw new Error("Forbidden");

    const { data: txn, error } = await supabase
      .from("transactions")
      .insert({ ...data, created_by: userId })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: `txn:${data.kind}`,
      entity: "transaction",
      entity_id: txn.id,
      meta: { amount: data.amount },
    });

    return { ok: true, id: txn.id };
  });

const LoanDecisionInput = z.object({
  loan_id: z.string().uuid(),
  decision: z.enum(["approve", "reject", "disburse"]),
  note: z.string().max(200).optional(),
});

export const decideLoan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => LoanDecisionInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const isAdmin = roles?.some((r) => r.role === "admin");
    if (!isAdmin) throw new Error("Only administrators can decide on loans");

    const status: "approved" | "rejected" | "disbursed" =
      data.decision === "approve"
        ? "approved"
        : data.decision === "reject"
          ? "rejected"
          : "disbursed";

    // Fetch loan for disbursement side effects
    const { data: loan } = await supabase
      .from("loans")
      .select("*")
      .eq("id", data.loan_id)
      .maybeSingle();
    if (!loan) throw new Error("Loan not found");

    const balanceUpdate = data.decision === "disburse" ? { balance: loan.principal } : {};
    if (data.decision === "disburse") {
      // Credit member's savings account with disbursement
      const { data: acct } = await supabase
        .from("accounts")
        .select("id")
        .eq("member_id", loan.member_id)
        .eq("type", "savings")
        .maybeSingle();
      if (acct) {
        await supabase.from("transactions").insert({
          account_id: acct.id,
          kind: "loan_disbursement",
          amount: loan.principal,
          reference: `LOAN-${data.loan_id.slice(0, 8)}`,
          created_by: userId,
        });
      }
    }

    const { error } = await supabase
      .from("loans")
      .update({
        status,
        decided_by: userId,
        decided_at: new Date().toISOString(),
        decision_note: data.note ?? null,
        ...balanceUpdate,
      })
      .eq("id", data.loan_id);
    if (error) throw new Error(error.message);

    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: `loan:${data.decision}`,
      entity: "loan",
      entity_id: data.loan_id,
      meta: { note: data.note },
    });

    if (data.decision !== "disburse") {
      await supabase
        .from("pending_approvals")
        .update({
          status: data.decision === "approve" ? "approved" : "rejected",
          decided_by: userId,
          decided_at: new Date().toISOString(),
          decision_note: data.note ?? null,
        })
        .eq("type", "loan")
        .eq("reference_id", data.loan_id)
        .eq("status", "pending");
    }

    await supabase.from("notifications").insert({
      user_id: loan.member_id,
      title: `Loan ${data.decision === "disburse" ? "disbursed" : data.decision === "approve" ? "approved" : "rejected"}`,
      body: `Your ${loan.loan_type} loan of KSh ${Number(loan.principal).toLocaleString()} was ${status}.${data.note ? ` Note: ${data.note}` : ""}`,
    });

    return { ok: true };
  });

const RoleInput = z.object({
  user_id: z.string().uuid(),
  role: z.enum(["admin", "staff", "member"]),
  action: z.enum(["grant", "revoke"]),
});

export const changeRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => RoleInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    const isAdmin = roles?.some((r) => r.role === "admin");
    if (!isAdmin) throw new Error("Only admins can change roles");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.action === "grant") {
      await supabaseAdmin.from("user_roles").upsert({ user_id: data.user_id, role: data.role });
    } else {
      await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", data.user_id)
        .eq("role", data.role);
    }

    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: `role:${data.action}`,
      entity: "user_roles",
      entity_id: data.user_id,
      meta: { role: data.role },
    });

    return { ok: true };
  });
// -------- Loan eligibility (assets x 3, one active loan) --------

export const getLoanEligibility = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: accounts }, { data: assets }, { data: loans }, { data: profile }] =
      await Promise.all([
        supabase.from("accounts").select("type, balance").eq("member_id", userId),
        supabase.from("assets").select("value, verified, kind").eq("member_id", userId),
        supabase.from("loans").select("id, status").eq("member_id", userId),
        supabase.from("profiles").select("status").eq("id", userId).maybeSingle(),
      ]);

    const savings = (accounts ?? [])
      .filter((a) => a.type === "savings")
      .reduce((s, a) => s + Number(a.balance), 0);
    const shares = (accounts ?? [])
      .filter((a) => a.type === "shares")
      .reduce((s, a) => s + Number(a.balance), 0);
    const collateral = (assets ?? [])
      .filter((a) => a.kind === "collateral" && a.verified)
      .reduce((s, a) => s + Number(a.value), 0);
    const totalAssets = savings + shares + collateral;
    const activeLoan = (loans ?? []).some((l) =>
      ["pending", "approved", "disbursed", "repaying"].includes(l.status),
    );

    return {
      savings,
      shares,
      collateral,
      totalAssets,
      maxLoan: totalAssets * 3,
      hasActiveLoan: activeLoan,
      memberApproved: profile?.status === "approved",
    };
  });

// -------- Approval workflow --------

const ProfileUpdateInput = z.object({
  full_name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(20),
  address: z.string().trim().max(200).optional(),
  national_id: z.string().trim().max(30).optional(),
});

export const requestProfileUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => ProfileUpdateInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("pending_approvals").insert({
      type: "profile_update",
      reference_id: userId,
      submitted_by: userId,
      subject_id: userId,
      summary: "Profile update request",
      payload: data,
      status: "pending",
    });
    if (error) throw new Error(error.message);

    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: "profile_update:requested",
      entity: "profiles",
      entity_id: userId,
      meta: data,
    });
    return { ok: true };
  });

const ApprovalDecisionInput = z.object({
  approval_id: z.string().uuid(),
  decision: z.enum(["approve", "reject"]),
  note: z.string().max(200).optional(),
});

export const decideApproval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => ApprovalDecisionInput.parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    if (!roles?.some((r) => r.role === "admin"))
      throw new Error("Only administrators can approve or reject");

    const { data: approval } = await supabase
      .from("pending_approvals")
      .select("*")
      .eq("id", data.approval_id)
      .maybeSingle();
    if (!approval) throw new Error("Approval request not found");
    if (approval.status !== "pending") throw new Error("This request has already been decided");

    const approved = data.decision === "approve";
    const now = new Date().toISOString();

    if (approval.type === "registration" && approval.subject_id) {
      await supabase
        .from("profiles")
        .update({
          status: approved ? "approved" : "rejected",
          approved_by: userId,
          approved_at: now,
        })
        .eq("id", approval.subject_id);
    }

    if (approval.type === "profile_update" && approved && approval.subject_id) {
      const p = (approval.payload ?? {}) as Record<string, string>;
      await supabase
        .from("profiles")
        .update({
          full_name: p.full_name,
          phone: p.phone ?? null,
          address: p.address ?? null,
          national_id: p.national_id ?? null,
        })
        .eq("id", approval.subject_id);
    }

    if (approval.type === "loan" && approval.reference_id) {
      await supabase
        .from("loans")
        .update({
          status: approved ? "approved" : "rejected",
          decided_by: userId,
          decided_at: now,
          decision_note: data.note ?? null,
        })
        .eq("id", approval.reference_id);
    }

    await supabase
      .from("pending_approvals")
      .update({
        status: approved ? "approved" : "rejected",
        decided_by: userId,
        decided_at: now,
        decision_note: data.note ?? null,
      })
      .eq("id", data.approval_id);

    if (approval.subject_id) {
      await supabase.from("notifications").insert({
        user_id: approval.subject_id,
        title: `${approval.type.replace("_", " ")} ${approved ? "approved" : "rejected"}`,
        body: `${approval.summary ?? "Your request"} was ${approved ? "approved" : "rejected"}.${data.note ? ` Note: ${data.note}` : ""}`,
      });
    }

    await supabase.from("audit_log").insert({
      actor_id: userId,
      action: `approval:${data.decision}`,
      entity: "pending_approvals",
      entity_id: data.approval_id,
      meta: { type: approval.type, note: data.note },
    });

    return { ok: true };
  });
