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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      availability: {
        Row: {
          cleaner_id: string | null
          created_at: string
          date: string
          end_time: string
          id: string
          is_blocked: boolean
          start_time: string
        }
        Insert: {
          cleaner_id?: string | null
          created_at?: string
          date: string
          end_time: string
          id?: string
          is_blocked?: boolean
          start_time: string
        }
        Update: {
          cleaner_id?: string | null
          created_at?: string
          date?: string
          end_time?: string
          id?: string
          is_blocked?: boolean
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_cleaner_id_fkey"
            columns: ["cleaner_id"]
            isOneToOne: false
            referencedRelation: "cleaners"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_sources: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      booking_visits: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          status: string
          updated_at: string
          visit_date: string
          visit_time: string
        }
        Insert: {
          booking_id: string
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          visit_date: string
          visit_time: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          visit_date?: string
          visit_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_visits_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_workers: {
        Row: {
          booking_id: string
          cleaner_id: string
          created_at: string
          id: string
        }
        Insert: {
          booking_id: string
          cleaner_id: string
          created_at?: string
          id?: string
        }
        Update: {
          booking_id?: string
          cleaner_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_workers_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_workers_cleaner_id_fkey"
            columns: ["cleaner_id"]
            isOneToOne: false
            referencedRelation: "cleaners"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          address: string | null
          booking_date: string
          booking_source: string
          booking_time: string
          cleaner_id: string | null
          created_at: string
          customer_name: string
          id: string
          is_seen: boolean
          notes: string | null
          price: number
          reference_number: string
          service_id: string
          status: string
          telegram_notified_at: string | null
          updated_at: string
          whatsapp_number: string
          worker_count: number
        }
        Insert: {
          address?: string | null
          booking_date: string
          booking_source?: string
          booking_time: string
          cleaner_id?: string | null
          created_at?: string
          customer_name: string
          id?: string
          is_seen?: boolean
          notes?: string | null
          price: number
          reference_number: string
          service_id: string
          status?: string
          telegram_notified_at?: string | null
          updated_at?: string
          whatsapp_number: string
          worker_count?: number
        }
        Update: {
          address?: string | null
          booking_date?: string
          booking_source?: string
          booking_time?: string
          cleaner_id?: string | null
          created_at?: string
          customer_name?: string
          id?: string
          is_seen?: boolean
          notes?: string | null
          price?: number
          reference_number?: string
          service_id?: string
          status?: string
          telegram_notified_at?: string | null
          updated_at?: string
          whatsapp_number?: string
          worker_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "bookings_cleaner_id_fkey"
            columns: ["cleaner_id"]
            isOneToOne: false
            referencedRelation: "cleaners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      business_hours: {
        Row: {
          created_at: string
          day_of_week: number
          end_time: string
          excluded_times: Json
          id: string
          is_enabled: boolean
          start_time: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          day_of_week: number
          end_time?: string
          excluded_times?: Json
          id?: string
          is_enabled?: boolean
          start_time?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          day_of_week?: number
          end_time?: string
          excluded_times?: Json
          id?: string
          is_enabled?: boolean
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
      cleaners: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          photo_url: string | null
          specialty: string | null
          team_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          photo_url?: string | null
          specialty?: string | null
          team_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          photo_url?: string | null
          specialty?: string | null
          team_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaners_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      managed_users: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          last_seen_at: string | null
          updated_at: string
          user_id: string
          username: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          last_seen_at?: string | null
          updated_at?: string
          user_id: string
          username: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          last_seen_at?: string | null
          updated_at?: string
          user_id?: string
          username?: string
        }
        Relationships: []
      }
      reviews: {
        Row: {
          booking_id: string | null
          cleaner_id: string | null
          cleaner_name: string
          comment: string | null
          created_at: string
          customer_name: string
          id: string
          rating: number
          reference_number: string
          service_name: string
        }
        Insert: {
          booking_id?: string | null
          cleaner_id?: string | null
          cleaner_name: string
          comment?: string | null
          created_at?: string
          customer_name: string
          id?: string
          rating: number
          reference_number: string
          service_name: string
        }
        Update: {
          booking_id?: string | null
          cleaner_id?: string | null
          cleaner_name?: string
          comment?: string | null
          created_at?: string
          customer_name?: string
          id?: string
          rating?: number
          reference_number?: string
          service_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_cleaner_id_fkey"
            columns: ["cleaner_id"]
            isOneToOne: false
            referencedRelation: "cleaners"
            referencedColumns: ["id"]
          },
        ]
      }
      service_worker_pricing: {
        Row: {
          created_at: string
          id: string
          is_enabled: boolean
          price_per_worker: number
          service_id: string
          worker_count: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_enabled?: boolean
          price_per_worker: number
          service_id: string
          worker_count: number
        }
        Update: {
          created_at?: string
          id?: string
          is_enabled?: boolean
          price_per_worker?: number
          service_id?: string
          worker_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_worker_pricing_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          created_at: string
          default_worker_count: number
          description: string | null
          description_en: string | null
          display_order: number
          duration_hours: number
          duration_per_visit: number | null
          id: string
          is_active: boolean
          is_featured: boolean
          name: string
          name_en: string | null
          price: number
          service_type: string
          show_in_manual: boolean
          updated_at: string
          visits_count: number
        }
        Insert: {
          created_at?: string
          default_worker_count?: number
          description?: string | null
          description_en?: string | null
          display_order?: number
          duration_hours: number
          duration_per_visit?: number | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          name: string
          name_en?: string | null
          price: number
          service_type?: string
          show_in_manual?: boolean
          updated_at?: string
          visits_count?: number
        }
        Update: {
          created_at?: string
          default_worker_count?: number
          description?: string | null
          description_en?: string | null
          display_order?: number
          duration_hours?: number
          duration_per_visit?: number | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          name?: string
          name_en?: string | null
          price?: number
          service_type?: string
          show_in_manual?: boolean
          updated_at?: string
          visits_count?: number
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          created_at: string
          key: string
          updated_at: string
          value: string
        }
        Insert: {
          created_at?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      teams: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      user_permissions: {
        Row: {
          created_at: string
          id: string
          permission: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          permission: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          permission?: string
          user_id?: string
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_public_booking: {
        Args: {
          p_address?: string
          p_booking_date: string
          p_booking_source?: string
          p_booking_time: string
          p_cleaner_id: string
          p_cleaner_ids?: string[]
          p_customer_name: string
          p_notes?: string
          p_price: number
          p_service_id: string
          p_whatsapp_number: string
          p_worker_count: number
        }
        Returns: {
          booking_id: string
          reference_number: string
        }[]
      }
      get_busy_slots: {
        Args: { p_date: string }
        Returns: {
          cleaner_id: string
          end_hour: number
          start_hour: number
        }[]
      }
      get_direct_expanded_visits: {
        Args: never
        Returns: {
          address: string
          booking_date: string
          booking_id: string
          booking_source: string
          booking_time: string
          cleaner_id: string
          cleaner_name: string
          created_at: string
          customer_name: string
          id: string
          is_seen: boolean
          is_visit: boolean
          notes: string
          price: number
          reference_number: string
          service_name: string
          service_type: string
          visit_date: string
          visit_status: string
          visit_time: string
          whatsapp_number: string
          worker_count: number
        }[]
      }
      get_direct_visits_count: { Args: never; Returns: number }
      get_order_count: { Args: never; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin"],
    },
  },
} as const
