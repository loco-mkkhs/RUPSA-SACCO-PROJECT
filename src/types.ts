export type Role = "admin" | "staff" | "member";

export interface UserProfile {
  uid: string;
  email: string;
  full_name: string;
  phone?: string;
  role: Role;
  membership_number?: string;
  status: "pending" | "approved" | "banned" | "deleted";
  savings_balance: number;
  share_capital: number;
  dividends_balance: number;
  banned_reason?: string;
  two_factor_enabled?: boolean;
  two_factor_secret?: string;
  two_factor_recovery_codes?: string[];
  two_factor_enabled_at?: string;
  payment_methods?: Array<{
    id: string;
    type: "card" | "bank";
    masked_card: string;
    holder_name?: string;
    expiry?: string;
    bank_name?: string;
    created_at: string;
  }>;
  created_at?: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  user_name?: string;
  amount: number;
  type:
    | "deposit"
    | "withdrawal"
    | "share_purchase"
    | "share_transfer"
    | "dividend_payout"
    | "loan_disbursement"
    | "loan_repayment";
  method?: "bank_transfer" | "card" | "internal" | "mpesa" | "cash";
  reference?: string;
  masked_card?: string;
  status: "completed" | "pending" | "rejected" | "failed";
  description?: string;
  recipient_user_id?: string;
  recipient_name?: string;
  created_at: string;
}

export interface LoanGuarantor {
  uid: string;
  name: string;
  membership_number?: string;
  email?: string;
  guaranteed_amount: number;
}

export interface LoanCollateral {
  id?: string;
  type: string;
  description: string;
  estimated_value: number;
  reference_number?: string;
}

export interface Loan {
  id: string;
  member_id?: string;
  user_id?: string;
  member_name?: string;
  user_name?: string;
  membership_number?: string;
  principal?: number;
  amount?: number;
  balance?: number;
  repaid_amount?: number;
  loan_type?: string;
  duration_months?: number;
  term_months?: number;
  interest_rate?: number;
  status: "pending" | "approved" | "rejected" | "disbursed" | "repaying" | "repaid";
  purpose?: string;
  guarantors?: LoanGuarantor[];
  collateral?: LoanCollateral[];
  collateral_value?: number;
  created_at: string;
  updated_at?: string;
}

export interface SharesOffering {
  id: string;
  title: string;
  total_shares: number;
  available_shares: number;
  price_per_share: number;
  status: "open" | "closed" | "completed";
  created_at: string;
  created_by?: string;
}

export interface SharesPurchase {
  id: string;
  offering_id: string;
  user_id: string;
  user_name?: string;
  shares_count: number;
  total_amount: number;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

export interface SaccoAsset {
  id: string;
  name: string;
  category: string;
  value: number;
  acquisition_date?: string;
  notes?: string;
  created_at: string;
  updated_at?: string;
}

export interface LoanRepayment {
  id: string;
  loan_id: string;
  member_id: string;
  member_name: string;
  membership_number?: string;
  loan_type?: string;
  principal?: number;
  current_balance?: number;
  amount: number;
  payment_method: string;
  reference_number?: string;
  phone_number?: string;
  notes?: string;
  is_full_clearance?: boolean;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  approved_by?: string;
  approved_at?: string;
}

export interface AuditLog {
  id: string;
  actor_uid: string;
  actor_email?: string;
  action: string;
  target: string;
  details?: Record<string, unknown>;
  created_at: string;
}
