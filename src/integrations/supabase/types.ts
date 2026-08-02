export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      accounts: {
        Row: {
          balance: number;
          id: string;
          member_id: string;
          opened_at: string;
          type: Database["public"]["Enums"]["account_type"];
        };
        Insert: {
          balance?: number;
          id?: string;
          member_id: string;
          opened_at?: string;
          type?: Database["public"]["Enums"]["account_type"];
        };
        Update: {
          balance?: number;
          id?: string;
          member_id?: string;
          opened_at?: string;
          type?: Database["public"]["Enums"]["account_type"];
        };
        Relationships: [
          {
            foreignKeyName: "accounts_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      assets: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          kind: Database["public"]["Enums"]["asset_kind"];
          member_id: string;
          value: number;
          verified: boolean;
          verified_by: string | null;
        };
        Insert: {
          created_at?: string;
          description: string;
          id?: string;
          kind?: Database["public"]["Enums"]["asset_kind"];
          member_id: string;
          value?: number;
          verified?: boolean;
          verified_by?: string | null;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["asset_kind"];
          member_id?: string;
          value?: number;
          verified?: boolean;
          verified_by?: string | null;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          entity: string | null;
          entity_id: string | null;
          id: string;
          meta: Json | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          entity?: string | null;
          entity_id?: string | null;
          id?: string;
          meta?: Json | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          entity?: string | null;
          entity_id?: string | null;
          id?: string;
          meta?: Json | null;
        };
        Relationships: [];
      };
      fraud_flags: {
        Row: {
          created_at: string;
          id: string;
          meta: Json | null;
          reason: string;
          resolved: boolean;
          severity: string;
          subject_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          meta?: Json | null;
          reason: string;
          resolved?: boolean;
          severity?: string;
          subject_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          meta?: Json | null;
          reason?: string;
          resolved?: boolean;
          severity?: string;
          subject_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "fraud_flags_subject_id_fkey";
            columns: ["subject_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_repayments: {
        Row: {
          amount: number;
          id: string;
          loan_id: string;
          paid_at: string;
          transaction_id: string | null;
        };
        Insert: {
          amount: number;
          id?: string;
          loan_id: string;
          paid_at?: string;
          transaction_id?: string | null;
        };
        Update: {
          amount?: number;
          id?: string;
          loan_id?: string;
          paid_at?: string;
          transaction_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "loan_repayments_loan_id_fkey";
            columns: ["loan_id"];
            isOneToOne: false;
            referencedRelation: "loans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loan_repayments_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      loans: {
        Row: {
          applied_at: string;
          balance: number;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          id: string;
          interest_rate: number;
          loan_type: Database["public"]["Enums"]["loan_type"];
          member_id: string;
          principal: number;
          purpose: string | null;
          status: Database["public"]["Enums"]["loan_status"];
          term_months: number;
        };
        Insert: {
          applied_at?: string;
          balance?: number;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          id?: string;
          interest_rate?: number;
          loan_type?: Database["public"]["Enums"]["loan_type"];
          member_id: string;
          principal: number;
          purpose?: string | null;
          status?: Database["public"]["Enums"]["loan_status"];
          term_months: number;
        };
        Update: {
          applied_at?: string;
          balance?: number;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          id?: string;
          interest_rate?: number;
          loan_type?: Database["public"]["Enums"]["loan_type"];
          member_id?: string;
          principal?: number;
          purpose?: string | null;
          status?: Database["public"]["Enums"]["loan_status"];
          term_months?: number;
        };
        Relationships: [
          {
            foreignKeyName: "loans_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          id: string;
          read: boolean;
          title: string;
          user_id: string;
        };
        Insert: {
          body?: string | null;
          created_at?: string;
          id?: string;
          read?: boolean;
          title: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          id?: string;
          read?: boolean;
          title?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      pending_approvals: {
        Row: {
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_note: string | null;
          id: string;
          payload: Json | null;
          reference_id: string | null;
          status: Database["public"]["Enums"]["approval_status"];
          subject_id: string | null;
          submitted_by: string;
          summary: string | null;
          type: Database["public"]["Enums"]["approval_type"];
        };
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          id?: string;
          payload?: Json | null;
          reference_id?: string | null;
          status?: Database["public"]["Enums"]["approval_status"];
          subject_id?: string | null;
          submitted_by: string;
          summary?: string | null;
          type: Database["public"]["Enums"]["approval_type"];
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_note?: string | null;
          id?: string;
          payload?: Json | null;
          reference_id?: string | null;
          status?: Database["public"]["Enums"]["approval_status"];
          subject_id?: string | null;
          submitted_by?: string;
          summary?: string | null;
          type?: Database["public"]["Enums"]["approval_type"];
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          address: string | null;
          approved_at: string | null;
          approved_by: string | null;
          created_at: string;
          full_name: string;
          id: string;
          member_no: string | null;
          national_id: string | null;
          phone: string | null;
          status: Database["public"]["Enums"]["member_status"];
          updated_at: string;
        };
        Insert: {
          address?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          full_name: string;
          id: string;
          member_no?: string | null;
          national_id?: string | null;
          phone?: string | null;
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          full_name?: string;
          id?: string;
          member_no?: string | null;
          national_id?: string | null;
          phone?: string | null;
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          account_id: string;
          amount: number;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: Database["public"]["Enums"]["txn_kind"];
          note: string | null;
          reference: string | null;
        };
        Insert: {
          account_id: string;
          amount: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["txn_kind"];
          note?: string | null;
          reference?: string | null;
        };
        Update: {
          account_id?: string;
          amount?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["txn_kind"];
          note?: string | null;
          reference?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      max_loan: { Args: { _member_id: string }; Returns: number };
      total_assets: { Args: { _member_id: string }; Returns: number };
    };
    Enums: {
      account_type: "savings" | "shares";
      app_role: "admin" | "staff" | "member";
      approval_status: "pending" | "approved" | "rejected";
      approval_type: "registration" | "loan" | "profile_update" | "transaction";
      asset_kind: "savings" | "shares" | "collateral";
      loan_status: "pending" | "approved" | "rejected" | "disbursed" | "repaying" | "closed";
      loan_type: "education" | "emergency" | "development" | "asset" | "business" | "mobile";
      member_status: "pending" | "approved" | "rejected" | "suspended";
      txn_kind: "deposit" | "withdrawal" | "loan_disbursement" | "loan_repayment" | "fee";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      account_type: ["savings", "shares"],
      app_role: ["admin", "staff", "member"],
      approval_status: ["pending", "approved", "rejected"],
      approval_type: ["registration", "loan", "profile_update", "transaction"],
      asset_kind: ["savings", "shares", "collateral"],
      loan_status: ["pending", "approved", "rejected", "disbursed", "repaying", "closed"],
      loan_type: ["education", "emergency", "development", "asset", "business", "mobile"],
      member_status: ["pending", "approved", "rejected", "suspended"],
      txn_kind: ["deposit", "withdrawal", "loan_disbursement", "loan_repayment", "fee"],
    },
  },
} as const;
