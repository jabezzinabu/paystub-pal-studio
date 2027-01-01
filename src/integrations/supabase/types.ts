export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      billing_free_companies: {
        Row: {
          company_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
        }
        Update: {
          company_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_free_companies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_settings: {
        Row: {
          is_on: boolean
          only_row: boolean
        }
        ComputedFields: never
        Insert: {
          is_on?: boolean
          only_row?: boolean
        }
        Update: {
          is_on?: boolean
          only_row?: boolean
        }
        Relationships: []
      }
      companies: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          city: string | null
          created_at: string
          ein: string | null
          id: string
          logo_url: string | null
          name: string
          state: string | null
          updated_at: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          city?: string | null
          created_at?: string
          ein?: string | null
          id?: string
          logo_url?: string | null
          name: string
          state?: string | null
          updated_at?: string
          zip_code?: string | null
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          city?: string | null
          created_at?: string
          ein?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          state?: string | null
          updated_at?: string
          zip_code?: string | null
        }
        Relationships: []
      }
      contractor_payments: {
        Row: {
          amount: number
          company_id: string
          contractor_id: string
          created_at: string
          id: string
          job: string | null
          method: string | null
          paid_on: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          company_id: string
          contractor_id: string
          created_at?: string
          id?: string
          job?: string | null
          method?: string | null
          paid_on: string
        }
        Update: {
          amount?: number
          company_id?: string
          contractor_id?: string
          created_at?: string
          id?: string
          job?: string | null
          method?: string | null
          paid_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_payments_contractor_id_company_id_fkey"
            columns: ["contractor_id", "company_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id", "company_id"]
          },
        ]
      }
      contractors: {
        Row: {
          company_id: string
          created_at: string
          has_w9: boolean
          id: string
          is_active: boolean
          language: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          has_w9?: boolean
          id?: string
          is_active?: boolean
          language?: string
          name: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          has_w9?: boolean
          id?: string
          is_active?: boolean
          language?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractors_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_ytd_imports: {
        Row: {
          adjustments: Json | null
          company_id: string
          created_at: string
          employee_id: string | null
          id: string
          import_date: string
          notes: string | null
          source_document: string | null
          updated_at: string
          ytd_federal_tax: number | null
          ytd_gross_pay: number | null
          ytd_local_tax: number | null
          ytd_medicare: number | null
          ytd_net_pay: number | null
          ytd_other_deductions: number | null
          ytd_social_security: number | null
          ytd_state_tax: number | null
        }
        ComputedFields: never
        Insert: {
          adjustments?: Json | null
          company_id: string
          created_at?: string
          employee_id?: string | null
          id?: string
          import_date?: string
          notes?: string | null
          source_document?: string | null
          updated_at?: string
          ytd_federal_tax?: number | null
          ytd_gross_pay?: number | null
          ytd_local_tax?: number | null
          ytd_medicare?: number | null
          ytd_net_pay?: number | null
          ytd_other_deductions?: number | null
          ytd_social_security?: number | null
          ytd_state_tax?: number | null
        }
        Update: {
          adjustments?: Json | null
          company_id?: string
          created_at?: string
          employee_id?: string | null
          id?: string
          import_date?: string
          notes?: string | null
          source_document?: string | null
          updated_at?: string
          ytd_federal_tax?: number | null
          ytd_gross_pay?: number | null
          ytd_local_tax?: number | null
          ytd_medicare?: number | null
          ytd_net_pay?: number | null
          ytd_other_deductions?: number | null
          ytd_social_security?: number | null
          ytd_state_tax?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_ytd_imports_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_ytd_imports_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          annual_salary: number | null
          city: string | null
          company_id: string
          created_at: string
          department: string | null
          email: string | null
          employee_id_number: string | null
          federal_allowances: number | null
          filing_status: Database["public"]["Enums"]["filing_status"] | null
          first_name: string
          hire_date: string | null
          id: string
          is_active: boolean | null
          job_title: string | null
          last_name: string
          pay_frequency: Database["public"]["Enums"]["pay_frequency"] | null
          pay_rate: number | null
          ssn_last_four: string | null
          state: string | null
          state_allowances: number | null
          updated_at: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          annual_salary?: number | null
          city?: string | null
          company_id: string
          created_at?: string
          department?: string | null
          email?: string | null
          employee_id_number?: string | null
          federal_allowances?: number | null
          filing_status?: Database["public"]["Enums"]["filing_status"] | null
          first_name: string
          hire_date?: string | null
          id?: string
          is_active?: boolean | null
          job_title?: string | null
          last_name: string
          pay_frequency?: Database["public"]["Enums"]["pay_frequency"] | null
          pay_rate?: number | null
          ssn_last_four?: string | null
          state?: string | null
          state_allowances?: number | null
          updated_at?: string
          zip_code?: string | null
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          annual_salary?: number | null
          city?: string | null
          company_id?: string
          created_at?: string
          department?: string | null
          email?: string | null
          employee_id_number?: string | null
          federal_allowances?: number | null
          filing_status?: Database["public"]["Enums"]["filing_status"] | null
          first_name?: string
          hire_date?: string | null
          id?: string
          is_active?: boolean | null
          job_title?: string | null
          last_name?: string
          pay_frequency?: Database["public"]["Enums"]["pay_frequency"] | null
          pay_rate?: number | null
          ssn_last_four?: string | null
          state?: string | null
          state_allowances?: number | null
          updated_at?: string
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      first_paydays: {
        Row: {
          company_id: string
          created_at: string
          pay_date: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          pay_date: string
        }
        Update: {
          company_id?: string
          created_at?: string
          pay_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "first_paydays_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      paystub_batches: {
        Row: {
          company_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          failed_records: number | null
          file_name: string | null
          id: string
          status: string | null
          successful_records: number | null
          total_records: number | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          failed_records?: number | null
          file_name?: string | null
          id?: string
          status?: string | null
          successful_records?: number | null
          total_records?: number | null
        }
        Update: {
          company_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          failed_records?: number | null
          file_name?: string | null
          id?: string
          status?: string | null
          successful_records?: number | null
          total_records?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "paystub_batches_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      paystubs: {
        Row: {
          bonus: number | null
          commission: number | null
          company_id: string
          created_at: string
          dental_insurance: number | null
          employee_id: string
          federal_tax: number | null
          generated_by: string | null
          gross_pay: number
          health_insurance: number | null
          id: string
          medicare: number | null
          net_pay: number
          other_deductions: number | null
          other_earnings: number | null
          overtime_hours: number | null
          overtime_pay: number | null
          overtime_rate: number | null
          pay_date: string
          pay_period_end: string
          pay_period_start: string
          pdf_url: string | null
          regular_hours: number | null
          regular_pay: number | null
          regular_rate: number | null
          retirement_401k: number | null
          social_security: number | null
          state_tax: number | null
          total_deductions: number
          vision_insurance: number | null
          ytd_federal_tax: number | null
          ytd_gross_pay: number | null
          ytd_medicare: number | null
          ytd_net_pay: number | null
          ytd_social_security: number | null
          ytd_state_tax: number | null
        }
        ComputedFields: never
        Insert: {
          bonus?: number | null
          commission?: number | null
          company_id: string
          created_at?: string
          dental_insurance?: number | null
          employee_id: string
          federal_tax?: number | null
          generated_by?: string | null
          gross_pay: number
          health_insurance?: number | null
          id?: string
          medicare?: number | null
          net_pay: number
          other_deductions?: number | null
          other_earnings?: number | null
          overtime_hours?: number | null
          overtime_pay?: number | null
          overtime_rate?: number | null
          pay_date: string
          pay_period_end: string
          pay_period_start: string
          pdf_url?: string | null
          regular_hours?: number | null
          regular_pay?: number | null
          regular_rate?: number | null
          retirement_401k?: number | null
          social_security?: number | null
          state_tax?: number | null
          total_deductions: number
          vision_insurance?: number | null
          ytd_federal_tax?: number | null
          ytd_gross_pay?: number | null
          ytd_medicare?: number | null
          ytd_net_pay?: number | null
          ytd_social_security?: number | null
          ytd_state_tax?: number | null
        }
        Update: {
          bonus?: number | null
          commission?: number | null
          company_id?: string
          created_at?: string
          dental_insurance?: number | null
          employee_id?: string
          federal_tax?: number | null
          generated_by?: string | null
          gross_pay?: number
          health_insurance?: number | null
          id?: string
          medicare?: number | null
          net_pay?: number
          other_deductions?: number | null
          other_earnings?: number | null
          overtime_hours?: number | null
          overtime_pay?: number | null
          overtime_rate?: number | null
          pay_date?: string
          pay_period_end?: string
          pay_period_start?: string
          pdf_url?: string | null
          regular_hours?: number | null
          regular_pay?: number | null
          regular_rate?: number | null
          retirement_401k?: number | null
          social_security?: number | null
          state_tax?: number | null
          total_deductions?: number
          vision_insurance?: number | null
          ytd_federal_tax?: number | null
          ytd_gross_pay?: number | null
          ytd_medicare?: number | null
          ytd_net_pay?: number | null
          ytd_social_security?: number | null
          ytd_state_tax?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "paystubs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paystubs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_reads: {
        Row: {
          company_id: string | null
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          id?: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_reads_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_unlimited_companies: {
        Row: {
          company_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
        }
        Update: {
          company_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_unlimited_companies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          company_id: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          company_id: string
          is_ending: boolean
          paid_until: string | null
          status: string
          stripe_customer_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          is_ending?: boolean
          paid_until?: string | null
          status?: string
          stripe_customer_id: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          is_ending?: boolean
          paid_until?: string | null
          status?: string
          stripe_customer_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          company_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      billing_status: { Args: Record<PropertyKey, never>; Returns: Json }
      get_user_company_id: { Args: { _user_id: string }; Returns: string }
      has_plan: { Args: { _company_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _company_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      start_pdf_read: {
        Args: { _company_id: string }
        Returns: {
          outcome: string
          read_id: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "member"
      filing_status:
        | "single"
        | "married_filing_jointly"
        | "married_filing_separately"
        | "head_of_household"
      pay_frequency: "weekly" | "bi-weekly" | "semi-monthly" | "monthly"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "member"],
      filing_status: [
        "single",
        "married_filing_jointly",
        "married_filing_separately",
        "head_of_household",
      ],
      pay_frequency: ["weekly", "bi-weekly", "semi-monthly", "monthly"],
    },
  },
} as const
