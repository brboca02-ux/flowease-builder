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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_usage_log: {
        Row: {
          called_at: string
          function_name: string
          id: string
          user_id: string
        }
        Insert: {
          called_at?: string
          function_name: string
          id?: string
          user_id: string
        }
        Update: {
          called_at?: string
          function_name?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      hashtag_clusters: {
        Row: {
          cluster_name: string
          created_at: string
          hashtags: string[]
          id: string
          last_used_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          cluster_name: string
          created_at?: string
          hashtags?: string[]
          id?: string
          last_used_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cluster_name?: string
          created_at?: string
          hashtags?: string[]
          id?: string
          last_used_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      hashtag_performance: {
        Row: {
          avg_post_score: number | null
          created_at: string
          hashtag: string
          id: string
          last_post_status: Database["public"]["Enums"]["post_status"] | null
          last_used_at: string | null
          updated_at: string
          used_count: number
          user_id: string
        }
        Insert: {
          avg_post_score?: number | null
          created_at?: string
          hashtag: string
          id?: string
          last_post_status?: Database["public"]["Enums"]["post_status"] | null
          last_used_at?: string | null
          updated_at?: string
          used_count?: number
          user_id: string
        }
        Update: {
          avg_post_score?: number | null
          created_at?: string
          hashtag?: string
          id?: string
          last_post_status?: Database["public"]["Enums"]["post_status"] | null
          last_used_at?: string | null
          updated_at?: string
          used_count?: number
          user_id?: string
        }
        Relationships: []
      }
      instagram_posts: {
        Row: {
          awaiting_since: string | null
          buffer_post_id: string | null
          buffer_profile_id: string | null
          caption: string
          created_at: string
          error_message: string | null
          hashtags: string[]
          id: string
          media_type: string | null
          media_url: string | null
          next_retry_at: string | null
          post_type: Database["public"]["Enums"]["post_type"]
          posted_at: string | null
          published_confirmed_at: string | null
          quality_score: number | null
          retry_count: number
          scheduled_at: string | null
          service_update_id: string | null
          status: Database["public"]["Enums"]["post_status"]
          timezone: string
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          awaiting_since?: string | null
          buffer_post_id?: string | null
          buffer_profile_id?: string | null
          caption?: string
          created_at?: string
          error_message?: string | null
          hashtags?: string[]
          id?: string
          media_type?: string | null
          media_url?: string | null
          next_retry_at?: string | null
          post_type?: Database["public"]["Enums"]["post_type"]
          posted_at?: string | null
          published_confirmed_at?: string | null
          quality_score?: number | null
          retry_count?: number
          scheduled_at?: string | null
          service_update_id?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          timezone?: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          awaiting_since?: string | null
          buffer_post_id?: string | null
          buffer_profile_id?: string | null
          caption?: string
          created_at?: string
          error_message?: string | null
          hashtags?: string[]
          id?: string
          media_type?: string | null
          media_url?: string | null
          next_retry_at?: string | null
          post_type?: Database["public"]["Enums"]["post_type"]
          posted_at?: string | null
          published_confirmed_at?: string | null
          quality_score?: number | null
          retry_count?: number
          scheduled_at?: string | null
          service_update_id?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          timezone?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      post_events: {
        Row: {
          created_at: string
          event_type: Database["public"]["Enums"]["post_event_type"]
          id: string
          payload: Json
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_type: Database["public"]["Enums"]["post_event_type"]
          id?: string
          payload?: Json
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_type?: Database["public"]["Enums"]["post_event_type"]
          id?: string
          payload?: Json
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_events_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "instagram_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_templates: {
        Row: {
          caption_template: string
          created_at: string
          hashtags: string[]
          id: string
          name: string
          post_type: Database["public"]["Enums"]["post_type"]
          updated_at: string
          user_id: string
        }
        Insert: {
          caption_template?: string
          created_at?: string
          hashtags?: string[]
          id?: string
          name: string
          post_type?: Database["public"]["Enums"]["post_type"]
          updated_at?: string
          user_id: string
        }
        Update: {
          caption_template?: string
          created_at?: string
          hashtags?: string[]
          id?: string
          name?: string
          post_type?: Database["public"]["Enums"]["post_type"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          auto_pilot_enabled: boolean
          buffer_connected: boolean
          created_at: string
          default_buffer_profile_id: string | null
          display_name: string | null
          timezone: string
          updated_at: string
          user_id: string
        }
        Insert: {
          auto_pilot_enabled?: boolean
          buffer_connected?: boolean
          created_at?: string
          default_buffer_profile_id?: string | null
          display_name?: string | null
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_pilot_enabled?: boolean
          buffer_connected?: boolean
          created_at?: string
          default_buffer_profile_id?: string | null
          display_name?: string | null
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      system_metrics: {
        Row: {
          avg_latency_ms: number | null
          created_at: string
          hour: string
          id: string
          top_error_codes: Json
          total_attempts: number
          total_error: number
          total_success: number
          total_unknown: number
          user_id: string
        }
        Insert: {
          avg_latency_ms?: number | null
          created_at?: string
          hour: string
          id?: string
          top_error_codes?: Json
          total_attempts?: number
          total_error?: number
          total_success?: number
          total_unknown?: number
          user_id: string
        }
        Update: {
          avg_latency_ms?: number | null
          created_at?: string
          hour?: string
          id?: string
          top_error_codes?: Json
          total_attempts?: number
          total_error?: number
          total_success?: number
          total_unknown?: number
          user_id?: string
        }
        Relationships: []
      }
      user_content_profile: {
        Row: {
          created_at: string
          forbidden_topics: string[] | null
          niche: string | null
          signature_phrases: string[] | null
          target_audience: string | null
          updated_at: string
          user_id: string
          voice_tone: string | null
        }
        Insert: {
          created_at?: string
          forbidden_topics?: string[] | null
          niche?: string | null
          signature_phrases?: string[] | null
          target_audience?: string | null
          updated_at?: string
          user_id: string
          voice_tone?: string | null
        }
        Update: {
          created_at?: string
          forbidden_topics?: string[] | null
          niche?: string | null
          signature_phrases?: string[] | null
          target_audience?: string | null
          updated_at?: string
          user_id?: string
          voice_tone?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      post_event_type:
        | "created"
        | "updated"
        | "scheduled"
        | "publish_attempt"
        | "sent_to_buffer"
        | "awaiting_confirmation"
        | "posted"
        | "error"
        | "retry"
        | "manual_retry"
        | "reconciled"
        | "duplicated"
      post_status:
        | "draft"
        | "scheduled"
        | "publishing"
        | "sent_to_buffer"
        | "awaiting_confirmation"
        | "posted"
        | "error"
        | "unknown"
      post_type: "feed" | "reels" | "story"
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
      post_event_type: [
        "created",
        "updated",
        "scheduled",
        "publish_attempt",
        "sent_to_buffer",
        "awaiting_confirmation",
        "posted",
        "error",
        "retry",
        "manual_retry",
        "reconciled",
        "duplicated",
      ],
      post_status: [
        "draft",
        "scheduled",
        "publishing",
        "sent_to_buffer",
        "awaiting_confirmation",
        "posted",
        "error",
        "unknown",
      ],
      post_type: ["feed", "reels", "story"],
    },
  },
} as const
