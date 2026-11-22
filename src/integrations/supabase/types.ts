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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      categories: {
        Row: {
          icon: string | null
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          icon?: string | null
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          icon?: string | null
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      credit_accounts: {
        Row: {
          approved_at: string
          approved_by: string | null
          credit_limit_yer: number
          is_active: boolean
          user_id: string
        }
        Insert: {
          approved_at?: string
          approved_by?: string | null
          credit_limit_yer?: number
          is_active?: boolean
          user_id: string
        }
        Update: {
          approved_at?: string
          approved_by?: string | null
          credit_limit_yer?: number
          is_active?: boolean
          user_id?: string
        }
        Relationships: []
      }
      credit_ledger: {
        Row: {
          amount_yer: number
          balance_yer: number
          created_at: string
          entry_type: string
          id: number
          note: string
          order_id: string | null
          recorded_by: string | null
          reference: string
          user_id: string
        }
        Insert: {
          amount_yer: number
          balance_yer: number
          created_at?: string
          entry_type: string
          id?: never
          note?: string
          order_id?: string | null
          recorded_by?: string | null
          reference: string
          user_id: string
        }
        Update: {
          amount_yer?: number
          balance_yer?: number
          created_at?: string
          entry_type?: string
          id?: never
          note?: string
          order_id?: string | null
          recorded_by?: string | null
          reference?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_requests: {
        Row: {
          created_at: string
          decided_by: string | null
          id: string
          proposed_limit_yer: number
          requested_by: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          decided_by?: string | null
          id?: string
          proposed_limit_yer: number
          requested_by: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          decided_by?: string | null
          id?: string
          proposed_limit_yer?: number
          requested_by?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      order_financials: {
        Row: {
          commission_earned_at: string | null
          commission_rate: number
          commission_yer: number
          created_at: string
          merchant_net_yer: number
          order_id: string
          pricing_breakdown: Json
          total_yer: number
        }
        Insert: {
          commission_earned_at?: string | null
          commission_rate?: number
          commission_yer: number
          created_at?: string
          merchant_net_yer: number
          order_id: string
          pricing_breakdown?: Json
          total_yer: number
        }
        Update: {
          commission_earned_at?: string | null
          commission_rate?: number
          commission_yer?: number
          created_at?: string
          merchant_net_yer?: number
          order_id?: string
          pricing_breakdown?: Json
          total_yer?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_financials_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          line_total_yer: number
          name: string
          order_id: string
          price_yer: number
          product_id: string | null
          quantity: number
          unit_type: string
        }
        Insert: {
          id?: string
          line_total_yer: number
          name: string
          order_id: string
          price_yer: number
          product_id?: string | null
          quantity: number
          unit_type: string
        }
        Update: {
          id?: string
          line_total_yer?: number
          name?: string
          order_id?: string
          price_yer?: number
          product_id?: string | null
          quantity?: number
          unit_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address_notes: string | null
          commission_rate: number
          commission_yer: number
          courier_name: string | null
          courier_phone: string | null
          created_at: string
          customer_name: string
          customer_phone: string
          expires_at: string | null
          id: string
          invoice_number: string
          merchant_net_yer: number
          neighborhood: string
          payment_context: Json
          payment_destination: string | null
          payment_method: string
          payment_recipient_name: string | null
          payment_verification_reference: string | null
          payment_verified_at: string | null
          payment_verified_by: string | null
          reservation_active: boolean
          status: string
          store_context: Json
          street: string | null
          subtotal_yer: number
          total_yer: number
          user_id: string | null
        }
        Insert: {
          address_notes?: string | null
          commission_rate: number
          commission_yer: number
          courier_name?: string | null
          courier_phone?: string | null
          created_at?: string
          customer_name: string
          customer_phone: string
          expires_at?: string | null
          id?: string
          invoice_number: string
          merchant_net_yer: number
          neighborhood: string
          payment_context?: Json
          payment_destination?: string | null
          payment_method: string
          payment_recipient_name?: string | null
          payment_verification_reference?: string | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          reservation_active?: boolean
          status?: string
          store_context?: Json
          street?: string | null
          subtotal_yer: number
          total_yer: number
          user_id?: string | null
        }
        Update: {
          address_notes?: string | null
          commission_rate?: number
          commission_yer?: number
          courier_name?: string | null
          courier_phone?: string | null
          created_at?: string
          customer_name?: string
          customer_phone?: string
          expires_at?: string | null
          id?: string
          invoice_number?: string
          merchant_net_yer?: number
          neighborhood?: string
          payment_context?: Json
          payment_destination?: string | null
          payment_method?: string
          payment_recipient_name?: string | null
          payment_verification_reference?: string | null
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          reservation_active?: boolean
          status?: string
          store_context?: Json
          street?: string | null
          subtotal_yer?: number
          total_yer?: number
          user_id?: string | null
        }
        Relationships: []
      }
      payment_receipts: {
        Row: {
          amount_yer: number
          created_at: string
          extracted_data: Json | null
          id: string
          image_path: string | null
          image_sha256: string | null
          order_id: string
          receipt_amount: number | null
          receipt_currency: string
          reference_number: string
          rejection_reason: string | null
          status: string
          transfer_at: string | null
        }
        Insert: {
          amount_yer: number
          created_at?: string
          extracted_data?: Json | null
          id?: string
          image_path?: string | null
          image_sha256?: string | null
          order_id: string
          receipt_amount?: number | null
          receipt_currency?: string
          reference_number: string
          rejection_reason?: string | null
          status?: string
          transfer_at?: string | null
        }
        Update: {
          amount_yer?: number
          created_at?: string
          extracted_data?: Json | null
          id?: string
          image_path?: string | null
          image_sha256?: string | null
          order_id?: string
          receipt_amount?: number | null
          receipt_currency?: string
          reference_number?: string
          rejection_reason?: string | null
          status?: string
          transfer_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_receipts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          base_price_sar: number | null
          base_price_yer: number | null
          category_id: string | null
          created_at: string
          id: string
          image_url: string | null
          is_active: boolean
          is_offer: boolean
          low_stock_threshold: number
          name: string
          price_options: Json
          price_yer: number
          pricing_currency: string
          sales_count: number
          sales_mode: string
          sales_quantity: number
          stock: number
          stock_quantity: number
          unit_type: string
          units_per_pack: number
        }
        Insert: {
          base_price_sar?: number | null
          base_price_yer?: number | null
          category_id?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_offer?: boolean
          low_stock_threshold?: number
          name: string
          price_options?: Json
          price_yer: number
          pricing_currency?: string
          sales_count?: number
          sales_mode?: string
          sales_quantity?: number
          stock?: number
          stock_quantity?: number
          unit_type?: string
          units_per_pack?: number
        }
        Update: {
          base_price_sar?: number | null
          base_price_yer?: number | null
          category_id?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_offer?: boolean
          low_stock_threshold?: number
          name?: string
          price_options?: Json
          price_yer?: number
          pricing_currency?: string
          sales_count?: number
          sales_mode?: string
          sales_quantity?: number
          stock?: number
          stock_quantity?: number
          unit_type?: string
          units_per_pack?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          customer_number: number | null
          full_name: string | null
          id: string
          phone: string | null
        }
        Insert: {
          created_at?: string
          customer_number?: number | null
          full_name?: string | null
          id: string
          phone?: string | null
        }
        Update: {
          created_at?: string
          customer_number?: number | null
          full_name?: string | null
          id?: string
          phone?: string | null
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          is_public: boolean
          key: string
          value: string
        }
        Insert: {
          is_public?: boolean
          key: string
          value: string
        }
        Update: {
          is_public?: boolean
          key?: string
          value?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_logs: {
        Row: {
          body: string
          created_at: string
          delivered_at: string | null
          failed_at: string | null
          id: string
          next_attempt_at: string
          order_id: string | null
          parameters: Json
          provider_message_id: string | null
          read_at: string | null
          recipient: string
          send_error: Json | null
          sent_at: string | null
          status: string
          template: string
        }
        Insert: {
          body: string
          created_at?: string
          delivered_at?: string | null
          failed_at?: string | null
          id?: string
          next_attempt_at?: string
          order_id?: string | null
          parameters?: Json
          provider_message_id?: string | null
          read_at?: string | null
          recipient: string
          send_error?: Json | null
          sent_at?: string | null
          status?: string
          template: string
        }
        Update: {
          body?: string
          created_at?: string
          delivered_at?: string | null
          failed_at?: string | null
          id?: string
          next_attempt_at?: string
          order_id?: string | null
          parameters?: Json
          provider_message_id?: string | null
          read_at?: string | null
          recipient?: string
          send_error?: Json | null
          sent_at?: string | null
          status?: string
          template?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_logs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_webhook_events: {
        Row: {
          delivery_id: string
          event: string
          id: string
          next_retry_at: string
          payload: Json
          processed_at: string | null
          processing_error: string | null
          received_at: string
        }
        Insert: {
          delivery_id: string
          event: string
          id?: string
          next_retry_at?: string
          payload: Json
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Update: {
          delivery_id?: string
          event?: string
          id?: string
          next_retry_at?: string
          payload?: Json
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      build_order_payment_context: {
        Args: { _fx: number; _items: Json; _method: string; _total: number }
        Returns: Json
      }
      can_edit_store_setting: {
        Args: { _key: string; _user: string }
        Returns: boolean
      }
      can_manage_inventory: { Args: { _user: string }; Returns: boolean }
      can_manage_store_settings: { Args: { _user: string }; Returns: boolean }
      claim_whatsapp_send: { Args: { _id: string }; Returns: boolean }
      commission_percentage: {
        Args: { _base: number; _credit: boolean; _mode: string }
        Returns: number
      }
      compute_commission: {
        Args: { _total_yer: number }
        Returns: {
          commission_yer: number
          merchant_net_yer: number
          rate: number
        }[]
      }
      expire_s_als_orders: { Args: never; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_platform_admin: { Args: { _user: string }; Returns: boolean }
      is_store_owner: { Args: { _user: string }; Returns: boolean }
      is_store_staff: { Args: { _user: string }; Returns: boolean }
      manage_credit: {
        Args: {
          _action: string
          _actor: string
          _amount: number
          _reference?: string
          _request?: string
          _user: string
        }
        Returns: undefined
      }
      next_invoice_number: { Args: never; Returns: string }
      place_s_als_order: {
        Args: {
          _customer_name: string
          _customer_phone: string
          _items: Json
          _neighborhood: string
          _notes: string
          _payment_method: string
          _street: string
          _user_id: string
        }
        Returns: Json
      }
      process_whatsapp_events: {
        Args: { _message_id?: string }
        Returns: number
      }
      product_pricing_rate: { Args: never; Returns: number }
      reset_store_for_new_client: {
        Args: { _actor: string; _purge_catalog: boolean }
        Returns: Json
      }
      reset_store_handover_data: { Args: never; Returns: number }
      review_s_als_payment: {
        Args: {
          _actor: string
          _approved: boolean
          _bank_reference: string
          _funds_received: boolean
          _reason?: string
          _receipt_id: string
        }
        Returns: undefined
      }
      review_s_als_receipt: {
        Args: { _approved: boolean; _reason: string; _receipt_id: string }
        Returns: undefined
      }
      save_store_settings: { Args: { _settings: Json }; Returns: undefined }
      transition_s_als_order: {
        Args: {
          _courier_name: string
          _courier_phone: string
          _id: string
          _status: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "platform_owner"
        | "store_manager"
        | "customer"
        | "platform_admin"
        | "store_owner"
        | "credit_customer"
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
      app_role: [
        "platform_owner",
        "store_manager",
        "customer",
        "platform_admin",
        "store_owner",
        "credit_customer",
      ],
    },
  },
} as const
