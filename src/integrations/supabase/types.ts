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
      acelera_creatives: {
        Row: {
          batch_id: string
          created_at: string
          error_message: string | null
          id: string
          image_url: string | null
          prompt: string
          prompt_settings: Json
          reference_image_url: string | null
          slot_index: number
          status: string
          updated_at: string
          user_id: string
          variation: string | null
        }
        Insert: {
          batch_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          image_url?: string | null
          prompt?: string
          prompt_settings?: Json
          reference_image_url?: string | null
          slot_index: number
          status?: string
          updated_at?: string
          user_id: string
          variation?: string | null
        }
        Update: {
          batch_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          image_url?: string | null
          prompt?: string
          prompt_settings?: Json
          reference_image_url?: string | null
          slot_index?: number
          status?: string
          updated_at?: string
          user_id?: string
          variation?: string | null
        }
        Relationships: []
      }
      ai_error_logs: {
        Row: {
          block_id: string | null
          created_at: string
          error_type: string | null
          fallback_used: boolean | null
          id: string
          item_id: string | null
          message: string | null
          provider_status: string | null
          retry_after_seconds: number | null
          status_code: number | null
          user_id: string
        }
        Insert: {
          block_id?: string | null
          created_at?: string
          error_type?: string | null
          fallback_used?: boolean | null
          id?: string
          item_id?: string | null
          message?: string | null
          provider_status?: string | null
          retry_after_seconds?: number | null
          status_code?: number | null
          user_id: string
        }
        Update: {
          block_id?: string | null
          created_at?: string
          error_type?: string | null
          fallback_used?: boolean | null
          id?: string
          item_id?: string | null
          message?: string | null
          provider_status?: string | null
          retry_after_seconds?: number | null
          status_code?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_error_logs_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "human_review_items"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_media_cache: {
        Row: {
          cache_key: string
          created_at: string
          format: string
          id: string
          mime: string
          storage_path: string
          user_id: string
        }
        Insert: {
          cache_key: string
          created_at?: string
          format?: string
          id?: string
          mime?: string
          storage_path: string
          user_id: string
        }
        Update: {
          cache_key?: string
          created_at?: string
          format?: string
          id?: string
          mime?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_provider_health: {
        Row: {
          cooldown_until: string | null
          error_count: number | null
          last_error_at: string | null
          last_error_code: number | null
          metadata: Json | null
          provider_name: string
          status: string
          success_rate: number | null
          updated_at: string | null
        }
        Insert: {
          cooldown_until?: string | null
          error_count?: number | null
          last_error_at?: string | null
          last_error_code?: number | null
          metadata?: Json | null
          provider_name: string
          status?: string
          success_rate?: number | null
          updated_at?: string | null
        }
        Update: {
          cooldown_until?: string | null
          error_count?: number | null
          last_error_at?: string | null
          last_error_code?: number | null
          metadata?: Json | null
          provider_name?: string
          status?: string
          success_rate?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      ai_usage_counters: {
        Row: {
          created_at: string | null
          estimated_limit: number | null
          failed_count: number | null
          id: string
          last_error: string | null
          model: string
          provider: string
          requests_count: number | null
          reset_at: string | null
          success_count: number | null
          updated_at: string | null
          usage_date: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          estimated_limit?: number | null
          failed_count?: number | null
          id?: string
          last_error?: string | null
          model: string
          provider: string
          requests_count?: number | null
          reset_at?: string | null
          success_count?: number | null
          updated_at?: string | null
          usage_date?: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          estimated_limit?: number | null
          failed_count?: number | null
          id?: string
          last_error?: string | null
          model?: string
          provider?: string
          requests_count?: number | null
          reset_at?: string | null
          success_count?: number | null
          updated_at?: string | null
          usage_date?: string
          user_id?: string
        }
        Relationships: []
      }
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
      auto_pilot_config: {
        Row: {
          active_days: number[]
          created_at: string
          econ_skip_image_cache: boolean
          econ_text_only: boolean
          enabled: boolean
          generation_day: number
          generation_hour: number
          last_generated_at: string | null
          locked_categories: string[]
          mix_educational: number
          mix_engagement: number
          mix_inspirational: number
          mix_sales: number
          posting_times: string[]
          posts_per_day: number
          require_approval: boolean
          theme_anchor: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          active_days?: number[]
          created_at?: string
          econ_skip_image_cache?: boolean
          econ_text_only?: boolean
          enabled?: boolean
          generation_day?: number
          generation_hour?: number
          last_generated_at?: string | null
          locked_categories?: string[]
          mix_educational?: number
          mix_engagement?: number
          mix_inspirational?: number
          mix_sales?: number
          posting_times?: string[]
          posts_per_day?: number
          require_approval?: boolean
          theme_anchor?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active_days?: number[]
          created_at?: string
          econ_skip_image_cache?: boolean
          econ_text_only?: boolean
          enabled?: boolean
          generation_day?: number
          generation_hour?: number
          last_generated_at?: string | null
          locked_categories?: string[]
          mix_educational?: number
          mix_engagement?: number
          mix_inspirational?: number
          mix_sales?: number
          posting_times?: string[]
          posts_per_day?: number
          require_approval?: boolean
          theme_anchor?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      autopilot_runs: {
        Row: {
          completed_at: string | null
          created_at: string
          duration_ms: number | null
          error_message: string | null
          id: string
          metadata: Json
          posts_generated: number
          status: string
          triggered_by: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          metadata?: Json
          posts_generated?: number
          status: string
          triggered_by: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          metadata?: Json
          posts_generated?: number
          status?: string
          triggered_by?: string
          user_id?: string
        }
        Relationships: []
      }
      bootstrap_logs: {
        Row: {
          attempt: number
          created_at: string | null
          error_details: Json | null
          error_message: string | null
          id: string
          origin: string | null
          stage: string
          trace_id: string | null
          user_id: string
        }
        Insert: {
          attempt: number
          created_at?: string | null
          error_details?: Json | null
          error_message?: string | null
          id?: string
          origin?: string | null
          stage: string
          trace_id?: string | null
          user_id: string
        }
        Update: {
          attempt?: number
          created_at?: string | null
          error_details?: Json | null
          error_message?: string | null
          id?: string
          origin?: string | null
          stage?: string
          trace_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      creative_batches: {
        Row: {
          completed_jobs: number
          count: number
          created_at: string | null
          expires_at: string | null
          failed_jobs: number
          id: string
          idempotency_key: string | null
          migrated_from_anon: boolean | null
          parent_batch_id: string | null
          prompt: string
          reference_image_url: string | null
          status: string
          total_jobs: number
          updated_at: string | null
          user_id: string | null
          user_priority: number | null
        }
        Insert: {
          completed_jobs?: number
          count?: number
          created_at?: string | null
          expires_at?: string | null
          failed_jobs?: number
          id?: string
          idempotency_key?: string | null
          migrated_from_anon?: boolean | null
          parent_batch_id?: string | null
          prompt: string
          reference_image_url?: string | null
          status?: string
          total_jobs?: number
          updated_at?: string | null
          user_id?: string | null
          user_priority?: number | null
        }
        Update: {
          completed_jobs?: number
          count?: number
          created_at?: string | null
          expires_at?: string | null
          failed_jobs?: number
          id?: string
          idempotency_key?: string | null
          migrated_from_anon?: boolean | null
          parent_batch_id?: string | null
          prompt?: string
          reference_image_url?: string | null
          status?: string
          total_jobs?: number
          updated_at?: string | null
          user_id?: string | null
          user_priority?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "creative_batches_parent_batch_id_fkey"
            columns: ["parent_batch_id"]
            isOneToOne: false
            referencedRelation: "creative_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_brands: {
        Row: {
          created_at: string | null
          font_family: string | null
          id: string
          is_default: boolean | null
          logo_url: string | null
          name: string
          primary_color: string | null
          secondary_color: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          font_family?: string | null
          id?: string
          is_default?: boolean | null
          logo_url?: string | null
          name: string
          primary_color?: string | null
          secondary_color?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          font_family?: string | null
          id?: string
          is_default?: boolean | null
          logo_url?: string | null
          name?: string
          primary_color?: string | null
          secondary_color?: string | null
          user_id?: string
        }
        Relationships: []
      }
      creative_draft_versions: {
        Row: {
          copy: string | null
          created_at: string
          draft_id: string
          id: string
          metadata: Json | null
          title: string | null
          user_id: string
        }
        Insert: {
          copy?: string | null
          created_at?: string
          draft_id: string
          id?: string
          metadata?: Json | null
          title?: string | null
          user_id: string
        }
        Update: {
          copy?: string | null
          created_at?: string
          draft_id?: string
          id?: string
          metadata?: Json | null
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creative_draft_versions_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "creative_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_drafts: {
        Row: {
          ai_cooldown_until: string | null
          alerts: string[] | null
          base_prompt: string | null
          batch_generation_metadata: Json | null
          batch_id: string | null
          brand_id: string | null
          caption_draft: string | null
          category: string | null
          confidence_score: number | null
          consumed_at: string | null
          consumed_by_job: string | null
          content_hash: string | null
          content_source: string | null
          copy: string | null
          copy_history: string[] | null
          count: number
          created_at: string
          creative_options: Json | null
          creative_type: string | null
          creative_variation: Json | null
          cta: string | null
          expires_at: string | null
          fallback_count: number | null
          format: string | null
          growth_projection: string | null
          headline_draft: string | null
          hook_draft: string | null
          id: string
          idempotency_key: string | null
          is_assisted_mode: boolean | null
          is_human_confirmed: boolean | null
          is_viral_opportunity: boolean | null
          last_ai_error: string | null
          local_opportunity_context: string | null
          market_insight_type: string | null
          market_score: number | null
          metadata: Json | null
          migrated_from_anon: boolean | null
          niche_name: string | null
          offer: string | null
          origin_screen: string | null
          pipeline_stage: string | null
          product_info: string | null
          prompt: string | null
          prompt_auto_generated: boolean | null
          reference_image_url: string | null
          regen_count: number | null
          render_config: Json | null
          revenue_potential: string | null
          sam_value: string | null
          schedule_payload: Json | null
          scheduled_for: string | null
          score: number | null
          score_tone: string | null
          selected_variant: string | null
          som_value: string | null
          source_post_id: string | null
          source_trend_id: string | null
          status: string
          subniche_detected: string | null
          suggestions: string[] | null
          tam_value: string | null
          template_id: string | null
          thumbnail: string | null
          title: string | null
          updated_at: string
          user_id: string
          user_locked: boolean | null
          variant_copy: string | null
          variations: string[]
        }
        Insert: {
          ai_cooldown_until?: string | null
          alerts?: string[] | null
          base_prompt?: string | null
          batch_generation_metadata?: Json | null
          batch_id?: string | null
          brand_id?: string | null
          caption_draft?: string | null
          category?: string | null
          confidence_score?: number | null
          consumed_at?: string | null
          consumed_by_job?: string | null
          content_hash?: string | null
          content_source?: string | null
          copy?: string | null
          copy_history?: string[] | null
          count?: number
          created_at?: string
          creative_options?: Json | null
          creative_type?: string | null
          creative_variation?: Json | null
          cta?: string | null
          expires_at?: string | null
          fallback_count?: number | null
          format?: string | null
          growth_projection?: string | null
          headline_draft?: string | null
          hook_draft?: string | null
          id?: string
          idempotency_key?: string | null
          is_assisted_mode?: boolean | null
          is_human_confirmed?: boolean | null
          is_viral_opportunity?: boolean | null
          last_ai_error?: string | null
          local_opportunity_context?: string | null
          market_insight_type?: string | null
          market_score?: number | null
          metadata?: Json | null
          migrated_from_anon?: boolean | null
          niche_name?: string | null
          offer?: string | null
          origin_screen?: string | null
          pipeline_stage?: string | null
          product_info?: string | null
          prompt?: string | null
          prompt_auto_generated?: boolean | null
          reference_image_url?: string | null
          regen_count?: number | null
          render_config?: Json | null
          revenue_potential?: string | null
          sam_value?: string | null
          schedule_payload?: Json | null
          scheduled_for?: string | null
          score?: number | null
          score_tone?: string | null
          selected_variant?: string | null
          som_value?: string | null
          source_post_id?: string | null
          source_trend_id?: string | null
          status?: string
          subniche_detected?: string | null
          suggestions?: string[] | null
          tam_value?: string | null
          template_id?: string | null
          thumbnail?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
          user_locked?: boolean | null
          variant_copy?: string | null
          variations?: string[]
        }
        Update: {
          ai_cooldown_until?: string | null
          alerts?: string[] | null
          base_prompt?: string | null
          batch_generation_metadata?: Json | null
          batch_id?: string | null
          brand_id?: string | null
          caption_draft?: string | null
          category?: string | null
          confidence_score?: number | null
          consumed_at?: string | null
          consumed_by_job?: string | null
          content_hash?: string | null
          content_source?: string | null
          copy?: string | null
          copy_history?: string[] | null
          count?: number
          created_at?: string
          creative_options?: Json | null
          creative_type?: string | null
          creative_variation?: Json | null
          cta?: string | null
          expires_at?: string | null
          fallback_count?: number | null
          format?: string | null
          growth_projection?: string | null
          headline_draft?: string | null
          hook_draft?: string | null
          id?: string
          idempotency_key?: string | null
          is_assisted_mode?: boolean | null
          is_human_confirmed?: boolean | null
          is_viral_opportunity?: boolean | null
          last_ai_error?: string | null
          local_opportunity_context?: string | null
          market_insight_type?: string | null
          market_score?: number | null
          metadata?: Json | null
          migrated_from_anon?: boolean | null
          niche_name?: string | null
          offer?: string | null
          origin_screen?: string | null
          pipeline_stage?: string | null
          product_info?: string | null
          prompt?: string | null
          prompt_auto_generated?: boolean | null
          reference_image_url?: string | null
          regen_count?: number | null
          render_config?: Json | null
          revenue_potential?: string | null
          sam_value?: string | null
          schedule_payload?: Json | null
          scheduled_for?: string | null
          score?: number | null
          score_tone?: string | null
          selected_variant?: string | null
          som_value?: string | null
          source_post_id?: string | null
          source_trend_id?: string | null
          status?: string
          subniche_detected?: string | null
          suggestions?: string[] | null
          tam_value?: string | null
          template_id?: string | null
          thumbnail?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
          user_locked?: boolean | null
          variant_copy?: string | null
          variations?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "creative_drafts_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "creative_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_drafts_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "creative_brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_drafts_source_post_id_fkey"
            columns: ["source_post_id"]
            isOneToOne: false
            referencedRelation: "instagram_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_drafts_source_post_id_fkey"
            columns: ["source_post_id"]
            isOneToOne: false
            referencedRelation: "recommended_bases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_drafts_source_trend_id_fkey"
            columns: ["source_trend_id"]
            isOneToOne: false
            referencedRelation: "trend_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_drafts_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "creative_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_job_items: {
        Row: {
          attempts: number
          created_at: string
          error_code: string | null
          error_message: string | null
          expires_at: string | null
          id: string
          image_url: string | null
          job_id: string
          migrated_from_anon: boolean | null
          prompt: string
          render_output: string | null
          slot_index: number
          status: string
          template_id: string | null
          updated_at: string
          user_id: string
          variation: string | null
        }
        Insert: {
          attempts?: number
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          expires_at?: string | null
          id?: string
          image_url?: string | null
          job_id: string
          migrated_from_anon?: boolean | null
          prompt: string
          render_output?: string | null
          slot_index: number
          status?: string
          template_id?: string | null
          updated_at?: string
          user_id: string
          variation?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          expires_at?: string | null
          id?: string
          image_url?: string | null
          job_id?: string
          migrated_from_anon?: boolean | null
          prompt?: string
          render_output?: string | null
          slot_index?: number
          status?: string
          template_id?: string | null
          updated_at?: string
          user_id?: string
          variation?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creative_job_items_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "creative_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_job_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "creative_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_job_logs: {
        Row: {
          created_at: string
          draft_id: string | null
          event: string
          id: string
          job_id: string | null
          payload: Json
          user_id: string
        }
        Insert: {
          created_at?: string
          draft_id?: string | null
          event: string
          id?: string
          job_id?: string | null
          payload?: Json
          user_id: string
        }
        Update: {
          created_at?: string
          draft_id?: string | null
          event?: string
          id?: string
          job_id?: string | null
          payload?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "creative_job_logs_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "creative_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_job_logs_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "creative_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_jobs: {
        Row: {
          attempts: number | null
          batch_id: string | null
          completed_at: string | null
          created_at: string
          deadline_at: string | null
          done: number
          draft_id: string | null
          error_code: string | null
          error_message: string | null
          expires_at: string | null
          failed: number
          finished_at: string | null
          id: string
          idempotency_key: string | null
          image_url: string | null
          last_heartbeat_at: string | null
          layout_spec: Json
          migrated_from_anon: boolean | null
          priority: number | null
          prompt: string | null
          prompt_hash: string | null
          prompt_version: string
          provider: string | null
          result_content: Json | null
          slot_index: number | null
          started_at: string | null
          status: string
          total: number | null
          updated_at: string
          user_id: string
          variation: string | null
        }
        Insert: {
          attempts?: number | null
          batch_id?: string | null
          completed_at?: string | null
          created_at?: string
          deadline_at?: string | null
          done?: number
          draft_id?: string | null
          error_code?: string | null
          error_message?: string | null
          expires_at?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          idempotency_key?: string | null
          image_url?: string | null
          last_heartbeat_at?: string | null
          layout_spec?: Json
          migrated_from_anon?: boolean | null
          priority?: number | null
          prompt?: string | null
          prompt_hash?: string | null
          prompt_version?: string
          provider?: string | null
          result_content?: Json | null
          slot_index?: number | null
          started_at?: string | null
          status?: string
          total?: number | null
          updated_at?: string
          user_id: string
          variation?: string | null
        }
        Update: {
          attempts?: number | null
          batch_id?: string | null
          completed_at?: string | null
          created_at?: string
          deadline_at?: string | null
          done?: number
          draft_id?: string | null
          error_code?: string | null
          error_message?: string | null
          expires_at?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          idempotency_key?: string | null
          image_url?: string | null
          last_heartbeat_at?: string | null
          layout_spec?: Json
          migrated_from_anon?: boolean | null
          priority?: number | null
          prompt?: string | null
          prompt_hash?: string | null
          prompt_version?: string
          provider?: string | null
          result_content?: Json | null
          slot_index?: number | null
          started_at?: string | null
          status?: string
          total?: number | null
          updated_at?: string
          user_id?: string
          variation?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "creative_jobs_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "creative_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creative_jobs_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "creative_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_jobs_dlq: {
        Row: {
          batch_id: string | null
          created_at: string | null
          error_log: Json | null
          id: string
          original_job_id: string | null
          payload: Json | null
          reason: string | null
          retry_count: number | null
          user_id: string | null
        }
        Insert: {
          batch_id?: string | null
          created_at?: string | null
          error_log?: Json | null
          id?: string
          original_job_id?: string | null
          payload?: Json | null
          reason?: string | null
          retry_count?: number | null
          user_id?: string | null
        }
        Update: {
          batch_id?: string | null
          created_at?: string | null
          error_log?: Json | null
          id?: string
          original_job_id?: string | null
          payload?: Json | null
          reason?: string | null
          retry_count?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      creative_prompt_versions: {
        Row: {
          batch_id: string | null
          created_at: string | null
          id: string
          metadata: Json | null
          prompt_hash: string
          prompt_text: string
          user_id: string | null
          version_label: string
        }
        Insert: {
          batch_id?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          prompt_hash: string
          prompt_text: string
          user_id?: string | null
          version_label: string
        }
        Update: {
          batch_id?: string | null
          created_at?: string | null
          id?: string
          metadata?: Json | null
          prompt_hash?: string
          prompt_text?: string
          user_id?: string | null
          version_label?: string
        }
        Relationships: [
          {
            foreignKeyName: "creative_prompt_versions_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "creative_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      creative_system_events: {
        Row: {
          aggregate_id: string
          created_at: string | null
          event_type: string
          id: number
          payload: Json | null
          user_id: string | null
        }
        Insert: {
          aggregate_id: string
          created_at?: string | null
          event_type: string
          id?: number
          payload?: Json | null
          user_id?: string | null
        }
        Update: {
          aggregate_id?: string
          created_at?: string | null
          event_type?: string
          id?: number
          payload?: Json | null
          user_id?: string | null
        }
        Relationships: []
      }
      creative_templates: {
        Row: {
          created_at: string | null
          description: string | null
          format: string
          id: string
          is_active: boolean | null
          layout_definition: Json
          name: string
          slug: string
          thumbnail_url: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          format?: string
          id?: string
          is_active?: boolean | null
          layout_definition: Json
          name: string
          slug: string
          thumbnail_url?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          format?: string
          id?: string
          is_active?: boolean | null
          layout_definition?: Json
          name?: string
          slug?: string
          thumbnail_url?: string | null
        }
        Relationships: []
      }
      cta_performance: {
        Row: {
          avg_post_score: number | null
          created_at: string
          cta_text: string
          id: string
          last_used_at: string | null
          objective: string | null
          thumbs_down: number
          thumbs_up: number
          updated_at: string
          used_count: number
          user_id: string
        }
        Insert: {
          avg_post_score?: number | null
          created_at?: string
          cta_text: string
          id?: string
          last_used_at?: string | null
          objective?: string | null
          thumbs_down?: number
          thumbs_up?: number
          updated_at?: string
          used_count?: number
          user_id: string
        }
        Update: {
          avg_post_score?: number | null
          created_at?: string
          cta_text?: string
          id?: string
          last_used_at?: string | null
          objective?: string | null
          thumbs_down?: number
          thumbs_up?: number
          updated_at?: string
          used_count?: number
          user_id?: string
        }
        Relationships: []
      }
      dna_evolution_logs: {
        Row: {
          changes: Json
          created_at: string
          current_dna: Json
          id: string
          previous_dna: Json | null
          user_id: string
        }
        Insert: {
          changes: Json
          created_at?: string
          current_dna: Json
          id?: string
          previous_dna?: Json | null
          user_id: string
        }
        Update: {
          changes?: Json
          created_at?: string
          current_dna?: Json
          id?: string
          previous_dna?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      draft_variation_feedback: {
        Row: {
          chosen: boolean
          created_at: string
          draft_id: string
          id: string
          impact_score: number | null
          suggestion_type: string
          thumbs: number | null
          user_id: string
          variant_content: string
          variant_label: string
        }
        Insert: {
          chosen?: boolean
          created_at?: string
          draft_id: string
          id?: string
          impact_score?: number | null
          suggestion_type: string
          thumbs?: number | null
          user_id: string
          variant_content: string
          variant_label: string
        }
        Update: {
          chosen?: boolean
          created_at?: string
          draft_id?: string
          id?: string
          impact_score?: number | null
          suggestion_type?: string
          thumbs?: number | null
          user_id?: string
          variant_content?: string
          variant_label?: string
        }
        Relationships: []
      }
      e2e_test_runs: {
        Row: {
          created_at: string | null
          error_message: string | null
          failed_step: string | null
          id: string
          mode: string
          status: string
          steps_report: Json | null
          test_id: string
          total_time_ms: number | null
        }
        Insert: {
          created_at?: string | null
          error_message?: string | null
          failed_step?: string | null
          id?: string
          mode?: string
          status: string
          steps_report?: Json | null
          test_id: string
          total_time_ms?: number | null
        }
        Update: {
          created_at?: string | null
          error_message?: string | null
          failed_step?: string | null
          id?: string
          mode?: string
          status?: string
          steps_report?: Json | null
          test_id?: string
          total_time_ms?: number | null
        }
        Relationships: []
      }
      execution_queue: {
        Row: {
          created_at: string
          execution_id: string | null
          finished_at: string | null
          id: string
          mode: Database["public"]["Enums"]["execution_mode"]
          priority: number
          started_at: string | null
          status: Database["public"]["Enums"]["queue_status"]
          user_id: string
          workflow_id: string
        }
        Insert: {
          created_at?: string
          execution_id?: string | null
          finished_at?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["execution_mode"]
          priority?: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["queue_status"]
          user_id: string
          workflow_id: string
        }
        Update: {
          created_at?: string
          execution_id?: string | null
          finished_at?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["execution_mode"]
          priority?: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["queue_status"]
          user_id?: string
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "execution_queue_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "workflow_executions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "execution_queue_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      execution_steps: {
        Row: {
          attempt: number
          created_at: string
          duration_ms: number | null
          error_code: string | null
          error_message: string | null
          execution_id: string
          finished_at: string | null
          id: string
          input_payload: Json | null
          node_id: string
          node_type: string
          output_payload: Json | null
          started_at: string | null
          status: Database["public"]["Enums"]["step_status"]
          step_order: number
          user_id: string
        }
        Insert: {
          attempt?: number
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          error_message?: string | null
          execution_id: string
          finished_at?: string | null
          id?: string
          input_payload?: Json | null
          node_id: string
          node_type: string
          output_payload?: Json | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["step_status"]
          step_order: number
          user_id: string
        }
        Update: {
          attempt?: number
          created_at?: string
          duration_ms?: number | null
          error_code?: string | null
          error_message?: string | null
          execution_id?: string
          finished_at?: string | null
          id?: string
          input_payload?: Json | null
          node_id?: string
          node_type?: string
          output_payload?: Json | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["step_status"]
          step_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "execution_steps_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "workflow_executions"
            referencedColumns: ["id"]
          },
        ]
      }
      generation_quotas: {
        Row: {
          created_at: string | null
          daily_batch_count: number | null
          hourly_batch_count: number | null
          id: string
          is_anonymous: boolean | null
          last_reset_at: string | null
          max_daily_quota: number | null
          max_hourly_quota: number | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          daily_batch_count?: number | null
          hourly_batch_count?: number | null
          id?: string
          is_anonymous?: boolean | null
          last_reset_at?: string | null
          max_daily_quota?: number | null
          max_hourly_quota?: number | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          daily_batch_count?: number | null
          hourly_batch_count?: number | null
          id?: string
          is_anonymous?: boolean | null
          last_reset_at?: string | null
          max_daily_quota?: number | null
          max_hourly_quota?: number | null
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
      human_review_items: {
        Row: {
          alerts: string[] | null
          category: string
          copy: string
          copy_history: string[] | null
          created_at: string
          creative_type: string | null
          cta: string | null
          format: string
          id: string
          idempotency_key: string | null
          last_job_error: string | null
          lifecycle: Database["public"]["Enums"]["review_lifecycle"]
          offer: string | null
          processing_started_at: string | null
          processing_status: string | null
          processing_worker_id: string | null
          prompt: string | null
          prompt_auto_generated: boolean | null
          regen_count: number | null
          schedule_payload: Json | null
          scheduled_for: string | null
          score: number | null
          score_tone: string | null
          selected_variant: string | null
          source_id: string | null
          suggestions: string[] | null
          thumbnail: string | null
          title: string
          updated_at: string
          user_id: string
          variant_copy: string | null
        }
        Insert: {
          alerts?: string[] | null
          category?: string
          copy: string
          copy_history?: string[] | null
          created_at?: string
          creative_type?: string | null
          cta?: string | null
          format?: string
          id?: string
          idempotency_key?: string | null
          last_job_error?: string | null
          lifecycle?: Database["public"]["Enums"]["review_lifecycle"]
          offer?: string | null
          processing_started_at?: string | null
          processing_status?: string | null
          processing_worker_id?: string | null
          prompt?: string | null
          prompt_auto_generated?: boolean | null
          regen_count?: number | null
          schedule_payload?: Json | null
          scheduled_for?: string | null
          score?: number | null
          score_tone?: string | null
          selected_variant?: string | null
          source_id?: string | null
          suggestions?: string[] | null
          thumbnail?: string | null
          title: string
          updated_at?: string
          user_id: string
          variant_copy?: string | null
        }
        Update: {
          alerts?: string[] | null
          category?: string
          copy?: string
          copy_history?: string[] | null
          created_at?: string
          creative_type?: string | null
          cta?: string | null
          format?: string
          id?: string
          idempotency_key?: string | null
          last_job_error?: string | null
          lifecycle?: Database["public"]["Enums"]["review_lifecycle"]
          offer?: string | null
          processing_started_at?: string | null
          processing_status?: string | null
          processing_worker_id?: string | null
          prompt?: string | null
          prompt_auto_generated?: boolean | null
          regen_count?: number | null
          schedule_payload?: Json | null
          scheduled_for?: string | null
          score?: number | null
          score_tone?: string | null
          selected_variant?: string | null
          source_id?: string | null
          suggestions?: string[] | null
          thumbnail?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          variant_copy?: string | null
        }
        Relationships: []
      }
      instagram_posts: {
        Row: {
          awaiting_since: string | null
          buffer_post_id: string | null
          buffer_profile_id: string | null
          caption: string
          content_category: string | null
          created_at: string
          error_message: string | null
          external_post_url: string | null
          generation_metadata: Json
          hashtags: string[]
          id: string
          last_publish_attempt_at: string | null
          media_type: string | null
          media_url: string | null
          next_retry_at: string | null
          pending_approval: boolean
          post_type: Database["public"]["Enums"]["post_type"]
          posted_at: string | null
          previous_caption: string | null
          published_confirmed_at: string | null
          quality_score: number | null
          retry_count: number
          scheduled_at: string | null
          series_day: number | null
          series_id: string | null
          service_update_id: string | null
          source: string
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
          content_category?: string | null
          created_at?: string
          error_message?: string | null
          external_post_url?: string | null
          generation_metadata?: Json
          hashtags?: string[]
          id?: string
          last_publish_attempt_at?: string | null
          media_type?: string | null
          media_url?: string | null
          next_retry_at?: string | null
          pending_approval?: boolean
          post_type?: Database["public"]["Enums"]["post_type"]
          posted_at?: string | null
          previous_caption?: string | null
          published_confirmed_at?: string | null
          quality_score?: number | null
          retry_count?: number
          scheduled_at?: string | null
          series_day?: number | null
          series_id?: string | null
          service_update_id?: string | null
          source?: string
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
          content_category?: string | null
          created_at?: string
          error_message?: string | null
          external_post_url?: string | null
          generation_metadata?: Json
          hashtags?: string[]
          id?: string
          last_publish_attempt_at?: string | null
          media_type?: string | null
          media_url?: string | null
          next_retry_at?: string | null
          pending_approval?: boolean
          post_type?: Database["public"]["Enums"]["post_type"]
          posted_at?: string | null
          previous_caption?: string | null
          published_confirmed_at?: string | null
          quality_score?: number | null
          retry_count?: number
          scheduled_at?: string | null
          series_day?: number | null
          series_id?: string | null
          service_update_id?: string | null
          source?: string
          status?: Database["public"]["Enums"]["post_status"]
          timezone?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "instagram_posts_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "post_series"
            referencedColumns: ["id"]
          },
        ]
      }
      make_integrations: {
        Row: {
          created_at: string
          hmac_secret: string | null
          id: string
          is_active: boolean | null
          mapping_config: Json | null
          updated_at: string
          user_id: string
          version: number | null
          webhook_url: string | null
        }
        Insert: {
          created_at?: string
          hmac_secret?: string | null
          id?: string
          is_active?: boolean | null
          mapping_config?: Json | null
          updated_at?: string
          user_id: string
          version?: number | null
          webhook_url?: string | null
        }
        Update: {
          created_at?: string
          hmac_secret?: string | null
          id?: string
          is_active?: boolean | null
          mapping_config?: Json | null
          updated_at?: string
          user_id?: string
          version?: number | null
          webhook_url?: string | null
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
          {
            foreignKeyName: "post_events_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "recommended_bases"
            referencedColumns: ["id"]
          },
        ]
      }
      post_series: {
        Row: {
          color: string
          created_at: string
          current_day: number
          description: string
          emoji: string
          id: string
          name: string
          status: string
          total_days: number
          updated_at: string
          user_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          current_day?: number
          description?: string
          emoji?: string
          id?: string
          name: string
          status?: string
          total_days?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          current_day?: number
          description?: string
          emoji?: string
          id?: string
          name?: string
          status?: string
          total_days?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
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
      profile_audit_log: {
        Row: {
          changed_by: string | null
          created_at: string | null
          field_name: string
          id: string
          new_source: string | null
          new_value: string | null
          old_source: string | null
          old_value: string | null
          user_id: string
        }
        Insert: {
          changed_by?: string | null
          created_at?: string | null
          field_name: string
          id?: string
          new_source?: string | null
          new_value?: string | null
          old_source?: string | null
          old_value?: string | null
          user_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string | null
          field_name?: string
          id?: string
          new_source?: string | null
          new_value?: string | null
          old_source?: string | null
          old_value?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profile_audit_logs: {
        Row: {
          action: string
          changed_by: string | null
          created_at: string | null
          error_message: string | null
          fields_changed: string[] | null
          final_completeness: number | null
          id: string
          payload_received: Json | null
          status: string
          user_id: string
        }
        Insert: {
          action: string
          changed_by?: string | null
          created_at?: string | null
          error_message?: string | null
          fields_changed?: string[] | null
          final_completeness?: number | null
          id?: string
          payload_received?: Json | null
          status: string
          user_id: string
        }
        Update: {
          action?: string
          changed_by?: string | null
          created_at?: string | null
          error_message?: string | null
          fields_changed?: string[] | null
          final_completeness?: number | null
          id?: string
          payload_received?: Json | null
          status?: string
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
          has_completed_onboarding: boolean | null
          is_admin: boolean | null
          migrated_from_anon: boolean | null
          notes: string | null
          onboarding_data: Json | null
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
          has_completed_onboarding?: boolean | null
          is_admin?: boolean | null
          migrated_from_anon?: boolean | null
          notes?: string | null
          onboarding_data?: Json | null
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
          has_completed_onboarding?: boolean | null
          is_admin?: boolean | null
          migrated_from_anon?: boolean | null
          notes?: string | null
          onboarding_data?: Json | null
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      scan_cache: {
        Row: {
          created_at: string
          domain: string
          id: string
          last_scan_at: string
          scan_ai: Json | null
          scan_base: Json | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          domain: string
          id?: string
          last_scan_at?: string
          scan_ai?: Json | null
          scan_base?: Json | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          domain?: string
          id?: string
          last_scan_at?: string
          scan_ai?: Json | null
          scan_base?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      signal_diagnosis_logs: {
        Row: {
          action: string | null
          action_path: string | null
          clicked: boolean | null
          clicked_at: string | null
          context_reliability: string | null
          created_at: string
          id: string
          impact: string | null
          match_level: string | null
          match_score: number
          matched_terms: string[] | null
          problem: string | null
          semantic_score: number | null
          signal_id: string
          signal_type: string
          solution: string | null
          user_id: string
        }
        Insert: {
          action?: string | null
          action_path?: string | null
          clicked?: boolean | null
          clicked_at?: string | null
          context_reliability?: string | null
          created_at?: string
          id?: string
          impact?: string | null
          match_level?: string | null
          match_score?: number
          matched_terms?: string[] | null
          problem?: string | null
          semantic_score?: number | null
          signal_id: string
          signal_type: string
          solution?: string | null
          user_id: string
        }
        Update: {
          action?: string | null
          action_path?: string | null
          clicked?: boolean | null
          clicked_at?: string | null
          context_reliability?: string | null
          created_at?: string
          id?: string
          impact?: string | null
          match_level?: string | null
          match_score?: number
          matched_terms?: string[] | null
          problem?: string | null
          semantic_score?: number | null
          signal_id?: string
          signal_type?: string
          solution?: string | null
          user_id?: string
        }
        Relationships: []
      }
      site_scan_cache: {
        Row: {
          created_at: string | null
          domain: string
          id: string
          last_scan_at: string | null
          scan_ai: Json | null
          scan_base: Json | null
          updated_at: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          domain: string
          id?: string
          last_scan_at?: string | null
          scan_ai?: Json | null
          scan_base?: Json | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          domain?: string
          id?: string
          last_scan_at?: string | null
          scan_ai?: Json | null
          scan_base?: Json | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      system_health_logs: {
        Row: {
          check_type: string
          created_at: string | null
          id: string
          message: string | null
          metadata: Json | null
          module: string
          status: string
          user_id: string | null
        }
        Insert: {
          check_type: string
          created_at?: string | null
          id?: string
          message?: string | null
          metadata?: Json | null
          module: string
          status: string
          user_id?: string | null
        }
        Update: {
          check_type?: string
          created_at?: string | null
          id?: string
          message?: string | null
          metadata?: Json | null
          module?: string
          status?: string
          user_id?: string | null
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
      system_settings: {
        Row: {
          key: string
          updated_at: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string | null
          value?: Json
        }
        Relationships: []
      }
      trend_automation_alerts: {
        Row: {
          created_at: string | null
          execution_id: string | null
          id: string
          is_resolved: boolean | null
          message: string
          metadata: Json | null
          resolved: boolean | null
          resolved_at: string | null
          severity: string
          type: string
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          execution_id?: string | null
          id?: string
          is_resolved?: boolean | null
          message: string
          metadata?: Json | null
          resolved?: boolean | null
          resolved_at?: string | null
          severity: string
          type: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          execution_id?: string | null
          id?: string
          is_resolved?: boolean | null
          message?: string
          metadata?: Json | null
          resolved?: boolean | null
          resolved_at?: string | null
          severity?: string
          type?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trend_automation_alerts_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "trend_automation_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_automation_runs: {
        Row: {
          duration_ms: number | null
          ended_at: string | null
          failures: Json | null
          id: string
          metadata: Json | null
          next_run_at: string | null
          quality_score: number | null
          quota_consumed: Json | null
          signals_blocked: number | null
          signals_captured: number | null
          signals_deduplicated: number | null
          sources_attempted: Json | null
          started_at: string | null
          status: string
          trigger_type: string | null
        }
        Insert: {
          duration_ms?: number | null
          ended_at?: string | null
          failures?: Json | null
          id?: string
          metadata?: Json | null
          next_run_at?: string | null
          quality_score?: number | null
          quota_consumed?: Json | null
          signals_blocked?: number | null
          signals_captured?: number | null
          signals_deduplicated?: number | null
          sources_attempted?: Json | null
          started_at?: string | null
          status?: string
          trigger_type?: string | null
        }
        Update: {
          duration_ms?: number | null
          ended_at?: string | null
          failures?: Json | null
          id?: string
          metadata?: Json | null
          next_run_at?: string | null
          quality_score?: number | null
          quota_consumed?: Json | null
          signals_blocked?: number | null
          signals_captured?: number | null
          signals_deduplicated?: number | null
          sources_attempted?: Json | null
          started_at?: string | null
          status?: string
          trigger_type?: string | null
        }
        Relationships: []
      }
      trend_automation_settings: {
        Row: {
          description: string | null
          id: string
          key: string
          updated_at: string | null
          value: Json
        }
        Insert: {
          description?: string | null
          id?: string
          key: string
          updated_at?: string | null
          value: Json
        }
        Update: {
          description?: string | null
          id?: string
          key?: string
          updated_at?: string | null
          value?: Json
        }
        Relationships: []
      }
      trend_capture_logs: {
        Row: {
          accepted: boolean | null
          created_at: string | null
          execution_id: string | null
          fallback_applied: boolean | null
          fingerprint: string | null
          id: string
          matched_terms: string[] | null
          profile_id: string | null
          profile_match_score: number | null
          raw_payload: Json | null
          rejection_reason: string | null
          semantic_score: number | null
          signal_id: string | null
          source: string
          source_confidence: number | null
          summary: string | null
          title: string | null
          url: string | null
        }
        Insert: {
          accepted?: boolean | null
          created_at?: string | null
          execution_id?: string | null
          fallback_applied?: boolean | null
          fingerprint?: string | null
          id?: string
          matched_terms?: string[] | null
          profile_id?: string | null
          profile_match_score?: number | null
          raw_payload?: Json | null
          rejection_reason?: string | null
          semantic_score?: number | null
          signal_id?: string | null
          source: string
          source_confidence?: number | null
          summary?: string | null
          title?: string | null
          url?: string | null
        }
        Update: {
          accepted?: boolean | null
          created_at?: string | null
          execution_id?: string | null
          fallback_applied?: boolean | null
          fingerprint?: string | null
          id?: string
          matched_terms?: string[] | null
          profile_id?: string | null
          profile_match_score?: number | null
          raw_payload?: Json | null
          rejection_reason?: string | null
          semantic_score?: number | null
          signal_id?: string | null
          source?: string
          source_confidence?: number | null
          summary?: string | null
          title?: string | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trend_capture_logs_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "trend_automation_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_items: {
        Row: {
          analysis_payload: Json
          channel_focus: string[]
          confianca_extracao: number
          consumed: boolean
          consumed_at: string | null
          consumed_post_id: string | null
          created_at: string
          dopamine_score: number
          dores_selecionadas: string[] | null
          expires_at: string
          extracted_data_json: Json | null
          extracted_raw_html: string | null
          fonte_extracao: string
          hook_idea: string
          id: string
          keywords: string[]
          niche_category: string | null
          niche_custom: string | null
          original_content: string | null
          raw_text: string | null
          source_name: string
          source_url: string
          suggested_format: Database["public"]["Enums"]["trend_format"]
          summary: string
          title: string
          updated_at: string
          url_hash: string | null
          user_id: string | null
        }
        Insert: {
          analysis_payload?: Json
          channel_focus?: string[]
          confianca_extracao?: number
          consumed?: boolean
          consumed_at?: string | null
          consumed_post_id?: string | null
          created_at?: string
          dopamine_score?: number
          dores_selecionadas?: string[] | null
          expires_at?: string
          extracted_data_json?: Json | null
          extracted_raw_html?: string | null
          fonte_extracao?: string
          hook_idea?: string
          id?: string
          keywords?: string[]
          niche_category?: string | null
          niche_custom?: string | null
          original_content?: string | null
          raw_text?: string | null
          source_name?: string
          source_url: string
          suggested_format?: Database["public"]["Enums"]["trend_format"]
          summary?: string
          title: string
          updated_at?: string
          url_hash?: string | null
          user_id?: string | null
        }
        Update: {
          analysis_payload?: Json
          channel_focus?: string[]
          confianca_extracao?: number
          consumed?: boolean
          consumed_at?: string | null
          consumed_post_id?: string | null
          created_at?: string
          dopamine_score?: number
          dores_selecionadas?: string[] | null
          expires_at?: string
          extracted_data_json?: Json | null
          extracted_raw_html?: string | null
          fonte_extracao?: string
          hook_idea?: string
          id?: string
          keywords?: string[]
          niche_category?: string | null
          niche_custom?: string | null
          original_content?: string | null
          raw_text?: string | null
          source_name?: string
          source_url?: string
          suggested_format?: Database["public"]["Enums"]["trend_format"]
          summary?: string
          title?: string
          updated_at?: string
          url_hash?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      trend_quality_metrics: {
        Row: {
          avg_match_score: number | null
          avg_semantic_score: number | null
          created_at: string | null
          execution_id: string | null
          id: string
          niche: string
          noise_ratio: number | null
          quality_score: number
          semantic_coverage: number | null
        }
        Insert: {
          avg_match_score?: number | null
          avg_semantic_score?: number | null
          created_at?: string | null
          execution_id?: string | null
          id?: string
          niche: string
          noise_ratio?: number | null
          quality_score: number
          semantic_coverage?: number | null
        }
        Update: {
          avg_match_score?: number | null
          avg_semantic_score?: number | null
          created_at?: string | null
          execution_id?: string | null
          id?: string
          niche?: string
          noise_ratio?: number | null
          quality_score?: number
          semantic_coverage?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "trend_quality_metrics_execution_id_fkey"
            columns: ["execution_id"]
            isOneToOne: false
            referencedRelation: "trend_automation_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_source_quotas: {
        Row: {
          cooldown_until: string | null
          is_active: boolean | null
          limit_count: number
          remaining_count: number
          reset_at: string
          source: string
          updated_at: string | null
        }
        Insert: {
          cooldown_until?: string | null
          is_active?: boolean | null
          limit_count: number
          remaining_count: number
          reset_at: string
          source: string
          updated_at?: string | null
        }
        Update: {
          cooldown_until?: string | null
          is_active?: boolean | null
          limit_count?: number
          remaining_count?: number
          reset_at?: string
          source?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      user_content_profile: {
        Row: {
          adapted_at: string | null
          brand_palette: Json | null
          communication_tone: string | null
          company_name: string | null
          competitor_terms: string[] | null
          confirmed_fields: string[] | null
          content_angles: string[] | null
          core_offer: string | null
          created_at: string
          cta_suggestions: string[] | null
          custom_sources: string[] | null
          diagnostic_queries: string[] | null
          editorial_dna: Json | null
          editorial_pillars: string[] | null
          excluded_keywords: string[] | null
          field_suggestions: Json | null
          fields_metadata: Json | null
          forbidden_topics: string[] | null
          instagram_safe_palette: Json | null
          is_adapted: boolean | null
          keywords: string[] | null
          last_profile_enrichment_at: string | null
          last_trend_sync_at: string | null
          last_trends_reset_at: string | null
          market_focus: string | null
          monitored_keywords: string[] | null
          niche: string | null
          niche_category: string | null
          niche_custom: string | null
          pending_fields: string[] | null
          persona: string | null
          preferred_sources: string[] | null
          primary_cta: string | null
          profile_completeness: number | null
          profile_source: string | null
          profile_status: string | null
          service_groups: Json | null
          service_topics: string[] | null
          services_list: string[] | null
          short_description: string | null
          signature_phrases: string[] | null
          site_analyzed_at: string | null
          site_import_history: Json | null
          site_import_status: string | null
          site_url: string | null
          suggested_cta: string | null
          target_audience: string | null
          template_topics: string[] | null
          trend_context: Json | null
          trend_queries: string[] | null
          updated_at: string
          user_id: string
          visual_aesthetic: string | null
        }
        Insert: {
          adapted_at?: string | null
          brand_palette?: Json | null
          communication_tone?: string | null
          company_name?: string | null
          competitor_terms?: string[] | null
          confirmed_fields?: string[] | null
          content_angles?: string[] | null
          core_offer?: string | null
          created_at?: string
          cta_suggestions?: string[] | null
          custom_sources?: string[] | null
          diagnostic_queries?: string[] | null
          editorial_dna?: Json | null
          editorial_pillars?: string[] | null
          excluded_keywords?: string[] | null
          field_suggestions?: Json | null
          fields_metadata?: Json | null
          forbidden_topics?: string[] | null
          instagram_safe_palette?: Json | null
          is_adapted?: boolean | null
          keywords?: string[] | null
          last_profile_enrichment_at?: string | null
          last_trend_sync_at?: string | null
          last_trends_reset_at?: string | null
          market_focus?: string | null
          monitored_keywords?: string[] | null
          niche?: string | null
          niche_category?: string | null
          niche_custom?: string | null
          pending_fields?: string[] | null
          persona?: string | null
          preferred_sources?: string[] | null
          primary_cta?: string | null
          profile_completeness?: number | null
          profile_source?: string | null
          profile_status?: string | null
          service_groups?: Json | null
          service_topics?: string[] | null
          services_list?: string[] | null
          short_description?: string | null
          signature_phrases?: string[] | null
          site_analyzed_at?: string | null
          site_import_history?: Json | null
          site_import_status?: string | null
          site_url?: string | null
          suggested_cta?: string | null
          target_audience?: string | null
          template_topics?: string[] | null
          trend_context?: Json | null
          trend_queries?: string[] | null
          updated_at?: string
          user_id: string
          visual_aesthetic?: string | null
        }
        Update: {
          adapted_at?: string | null
          brand_palette?: Json | null
          communication_tone?: string | null
          company_name?: string | null
          competitor_terms?: string[] | null
          confirmed_fields?: string[] | null
          content_angles?: string[] | null
          core_offer?: string | null
          created_at?: string
          cta_suggestions?: string[] | null
          custom_sources?: string[] | null
          diagnostic_queries?: string[] | null
          editorial_dna?: Json | null
          editorial_pillars?: string[] | null
          excluded_keywords?: string[] | null
          field_suggestions?: Json | null
          fields_metadata?: Json | null
          forbidden_topics?: string[] | null
          instagram_safe_palette?: Json | null
          is_adapted?: boolean | null
          keywords?: string[] | null
          last_profile_enrichment_at?: string | null
          last_trend_sync_at?: string | null
          last_trends_reset_at?: string | null
          market_focus?: string | null
          monitored_keywords?: string[] | null
          niche?: string | null
          niche_category?: string | null
          niche_custom?: string | null
          pending_fields?: string[] | null
          persona?: string | null
          preferred_sources?: string[] | null
          primary_cta?: string | null
          profile_completeness?: number | null
          profile_source?: string | null
          profile_status?: string | null
          service_groups?: Json | null
          service_topics?: string[] | null
          services_list?: string[] | null
          short_description?: string | null
          signature_phrases?: string[] | null
          site_analyzed_at?: string | null
          site_import_history?: Json | null
          site_import_status?: string | null
          site_url?: string | null
          suggested_cta?: string | null
          target_audience?: string | null
          template_topics?: string[] | null
          trend_context?: Json | null
          trend_queries?: string[] | null
          updated_at?: string
          user_id?: string
          visual_aesthetic?: string | null
        }
        Relationships: []
      }
      user_credentials: {
        Row: {
          created_at: string
          encrypted_secret: string
          id: string
          is_valid: boolean
          label: string
          last_heartbeat_at: string | null
          last_heartbeat_status: string | null
          last_validated_at: string | null
          metadata: Json
          provider: Database["public"]["Enums"]["credential_provider"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          encrypted_secret: string
          id?: string
          is_valid?: boolean
          label: string
          last_heartbeat_at?: string | null
          last_heartbeat_status?: string | null
          last_validated_at?: string | null
          metadata?: Json
          provider: Database["public"]["Enums"]["credential_provider"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          encrypted_secret?: string
          id?: string
          is_valid?: boolean
          label?: string
          last_heartbeat_at?: string | null
          last_heartbeat_status?: string | null
          last_validated_at?: string | null
          metadata?: Json
          provider?: Database["public"]["Enums"]["credential_provider"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      visitor_activity_logs: {
        Row: {
          action: string
          created_at: string | null
          fingerprint: string | null
          id: string
          ip_address: string | null
          metadata: Json | null
          resource_type: string | null
          session_id: string | null
        }
        Insert: {
          action: string
          created_at?: string | null
          fingerprint?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          resource_type?: string | null
          session_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          fingerprint?: string | null
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          resource_type?: string | null
          session_id?: string | null
        }
        Relationships: []
      }
      workflow_executions: {
        Row: {
          created_at: string
          duration_ms: number | null
          error_summary: string | null
          finished_at: string | null
          id: string
          mode: Database["public"]["Enums"]["execution_mode"]
          node_count: number
          started_at: string | null
          status: Database["public"]["Enums"]["execution_status"]
          user_id: string
          workflow_id: string
        }
        Insert: {
          created_at?: string
          duration_ms?: number | null
          error_summary?: string | null
          finished_at?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["execution_mode"]
          node_count?: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["execution_status"]
          user_id: string
          workflow_id: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          error_summary?: string | null
          finished_at?: string | null
          id?: string
          mode?: Database["public"]["Enums"]["execution_mode"]
          node_count?: number
          started_at?: string | null
          status?: Database["public"]["Enums"]["execution_status"]
          user_id?: string
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_executions_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      workflow_versions: {
        Row: {
          created_at: string
          id: string
          snapshot: Json
          snapshot_hash: string
          user_id: string
          version: number
          workflow_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          snapshot: Json
          snapshot_hash: string
          user_id: string
          version: number
          workflow_id: string
        }
        Update: {
          created_at?: string
          id?: string
          snapshot?: Json
          snapshot_hash?: string
          user_id?: string
          version?: number
          workflow_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workflow_versions_workflow_id_fkey"
            columns: ["workflow_id"]
            isOneToOne: false
            referencedRelation: "workflows"
            referencedColumns: ["id"]
          },
        ]
      }
      workflows: {
        Row: {
          created_at: string
          current_version: number
          description: string | null
          id: string
          is_template: boolean
          name: string
          snapshot: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          current_version?: number
          description?: string | null
          id?: string
          is_template?: boolean
          name?: string
          snapshot?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_version?: number
          description?: string | null
          id?: string
          is_template?: boolean
          name?: string
          snapshot?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      recommended_bases: {
        Row: {
          caption: string | null
          content_category: string | null
          created_at: string | null
          id: string | null
          post_type: Database["public"]["Enums"]["post_type"] | null
          posted_at: string | null
          quality_score: number | null
          recommendation_score: number | null
          scheduled_at: string | null
          status: Database["public"]["Enums"]["post_status"] | null
          title: string | null
          user_id: string | null
        }
        Insert: {
          caption?: string | null
          content_category?: string | null
          created_at?: string | null
          id?: string | null
          post_type?: Database["public"]["Enums"]["post_type"] | null
          posted_at?: string | null
          quality_score?: number | null
          recommendation_score?: never
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["post_status"] | null
          title?: string | null
          user_id?: string | null
        }
        Update: {
          caption?: string | null
          content_category?: string | null
          created_at?: string | null
          id?: string | null
          post_type?: Database["public"]["Enums"]["post_type"] | null
          posted_at?: string | null
          quality_score?: number | null
          recommendation_score?: never
          scheduled_at?: string | null
          status?: Database["public"]["Enums"]["post_status"] | null
          title?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      audit_consistency: { Args: never; Returns: Json }
      calculate_field_confidence: {
        Args: {
          field_name: string
          is_confirmed: boolean
          last_updated_at: string
          source: string
          val: string
        }
        Returns: string
      }
      calculate_profile_metrics: { Args: { profile_data: Json }; Returns: Json }
      can_read_admin_data: { Args: never; Returns: boolean }
      check_execution_allowed: {
        Args: { p_batch_size?: number }
        Returns: boolean
      }
      check_usage_quota: { Args: never; Returns: boolean }
      check_user_generation_limit: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      check_visitor_abuse: {
        Args: { p_fingerprint: string; p_ip: string }
        Returns: boolean
      }
      claim_creative_jobs: {
        Args: { p_limit?: number; p_user_id?: string }
        Returns: {
          job_id: string
        }[]
      }
      claim_due_posts: {
        Args: { _limit?: number }
        Returns: {
          caption: string
          content_category: string
          hashtags: string[]
          id: string
          media_type: string
          media_url: string
          post_type: Database["public"]["Enums"]["post_type"]
          retry_count: number
          scheduled_at: string
          source: string
          timezone: string
          title: string
          user_id: string
        }[]
      }
      claim_next_creative_job: {
        Args: { timeout_seconds?: number; worker_id: string }
        Returns: {
          alerts: string[] | null
          category: string
          copy: string
          copy_history: string[] | null
          created_at: string
          creative_type: string | null
          cta: string | null
          format: string
          id: string
          idempotency_key: string | null
          last_job_error: string | null
          lifecycle: Database["public"]["Enums"]["review_lifecycle"]
          offer: string | null
          processing_started_at: string | null
          processing_status: string | null
          processing_worker_id: string | null
          prompt: string | null
          prompt_auto_generated: boolean | null
          regen_count: number | null
          schedule_payload: Json | null
          scheduled_for: string | null
          score: number | null
          score_tone: string | null
          selected_variant: string | null
          source_id: string | null
          suggestions: string[] | null
          thumbnail: string | null
          title: string
          updated_at: string
          user_id: string
          variant_copy: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "human_review_items"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      clean_old_trend_runs: { Args: never; Returns: undefined }
      cleanup_anonymous_data: { Args: never; Returns: number }
      cleanup_expired_creative_drafts: { Args: never; Returns: number }
      cleanup_expired_visitor_data: { Args: never; Returns: undefined }
      cleanup_old_creative_jobs: { Args: never; Returns: number }
      cleanup_old_execution_steps: { Args: never; Returns: undefined }
      disable_protection_mode: { Args: { p_reason: string }; Returns: boolean }
      execute_e2e_health_test:
        | { Args: never; Returns: Json }
        | { Args: { p_mode?: string }; Returns: Json }
      export_health_report: { Args: never; Returns: Json }
      get_autopilot_cron_status: {
        Args: never
        Returns: {
          active: boolean
          jobname: string
          schedule: string
        }[]
      }
      get_e2e_stability_metrics: { Args: never; Returns: Json }
      get_heartbeat_cron_status: {
        Args: never
        Returns: {
          active: boolean
          jobname: string
          last_run: string
          last_status: string
          schedule: string
        }[]
      }
      get_system_health_dashboard: { Args: never; Returns: Json }
      get_system_health_dashboard_v2: { Args: never; Returns: Json }
      is_admin: { Args: never; Returns: boolean }
      is_anonymous: { Args: never; Returns: boolean }
      log_system_event: {
        Args: {
          p_event_type: string
          p_message: string
          p_metadata?: Json
          p_module: string
          p_stage: string
        }
        Returns: undefined
      }
      migrate_anonymous_data: {
        Args: { new_id: string; old_id: string }
        Returns: undefined
      }
      reconcile_system_states: { Args: never; Returns: Json }
      record_publish_metric: {
        Args: {
          _error_code?: string
          _latency_ms?: number
          _success: boolean
          _user_id: string
        }
        Returns: undefined
      }
      replay_batch: { Args: { p_batch_id: string }; Returns: string }
      replay_draft_status: { Args: { p_draft_id: string }; Returns: string }
      reprocess_dlq: {
        Args: { p_error_type?: string; p_provider_override?: string }
        Returns: Json
      }
      reprocess_dlq_jobs: {
        Args: {
          p_batch_id?: string
          p_error_type?: string
          p_force_provider?: string
        }
        Returns: number
      }
      rollback_draft_version: {
        Args: { p_version_id: string }
        Returns: boolean
      }
      simulate_failure: { Args: { p_mode: string }; Returns: undefined }
      toggle_system_override_mode:
        | { Args: { p_active: boolean }; Returns: boolean }
        | {
            Args: { p_active: boolean; p_hours?: number; p_reason?: string }
            Returns: boolean
          }
      track_ai_usage:
        | {
            Args: {
              p_error_msg?: string
              p_model: string
              p_provider: string
              p_success: boolean
            }
            Returns: undefined
          }
        | {
            Args: {
              p_error_msg?: string
              p_model: string
              p_provider: string
              p_success: boolean
              p_user_id?: string
            }
            Returns: undefined
          }
      track_provider_error_v2: {
        Args: { p_error_msg: string; p_provider: string }
        Returns: undefined
      }
      trigger_data_cleanup: { Args: never; Returns: undefined }
      try_lock_workflow: { Args: { _workflow_id: string }; Returns: boolean }
      unlock_workflow: { Args: { _workflow_id: string }; Returns: boolean }
      update_provider_health: {
        Args: { p_is_error: boolean; p_name: string; p_status_code: number }
        Returns: undefined
      }
      validate_and_upsert_content_profile: {
        Args: { profile_patch: Json }
        Returns: {
          adapted_at: string | null
          brand_palette: Json | null
          communication_tone: string | null
          company_name: string | null
          competitor_terms: string[] | null
          confirmed_fields: string[] | null
          content_angles: string[] | null
          core_offer: string | null
          created_at: string
          cta_suggestions: string[] | null
          custom_sources: string[] | null
          diagnostic_queries: string[] | null
          editorial_dna: Json | null
          editorial_pillars: string[] | null
          excluded_keywords: string[] | null
          field_suggestions: Json | null
          fields_metadata: Json | null
          forbidden_topics: string[] | null
          instagram_safe_palette: Json | null
          is_adapted: boolean | null
          keywords: string[] | null
          last_profile_enrichment_at: string | null
          last_trend_sync_at: string | null
          last_trends_reset_at: string | null
          market_focus: string | null
          monitored_keywords: string[] | null
          niche: string | null
          niche_category: string | null
          niche_custom: string | null
          pending_fields: string[] | null
          persona: string | null
          preferred_sources: string[] | null
          primary_cta: string | null
          profile_completeness: number | null
          profile_source: string | null
          profile_status: string | null
          service_groups: Json | null
          service_topics: string[] | null
          services_list: string[] | null
          short_description: string | null
          signature_phrases: string[] | null
          site_analyzed_at: string | null
          site_import_history: Json | null
          site_import_status: string | null
          site_url: string | null
          suggested_cta: string | null
          target_audience: string | null
          template_topics: string[] | null
          trend_context: Json | null
          trend_queries: string[] | null
          updated_at: string
          user_id: string
          visual_aesthetic: string | null
        }
        SetofOptions: {
          from: "*"
          to: "user_content_profile"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      validate_system_integrations: { Args: never; Returns: Json }
      verify_internal_hook_secret: {
        Args: { _candidate: string }
        Returns: boolean
      }
    }
    Enums: {
      credential_provider: "openai" | "webhook" | "buffer" | "google_sheets"
      execution_mode: "simulation" | "production"
      execution_status:
        | "queued"
        | "running"
        | "success"
        | "partial"
        | "error"
        | "cancelled"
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
        | "media_generated"
        | "apply_objective"
        | "carousel_edit"
        | "strategy_audit"
      post_status:
        | "draft"
        | "scheduled"
        | "in_transit"
        | "publishing"
        | "sent_to_buffer"
        | "awaiting_confirmation"
        | "posted"
        | "error"
        | "unknown"
      post_type: "feed" | "reels" | "story" | "carousel"
      queue_status: "queued" | "running" | "done" | "failed"
      review_lifecycle:
        | "gerado"
        | "em_revisao"
        | "pronto"
        | "aprovado"
        | "agendado"
        | "rejeitado"
      step_status:
        | "pending"
        | "running"
        | "success"
        | "error"
        | "skipped"
        | "empty_result"
      trend_format: "feed" | "reels" | "story"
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
      credential_provider: ["openai", "webhook", "buffer", "google_sheets"],
      execution_mode: ["simulation", "production"],
      execution_status: [
        "queued",
        "running",
        "success",
        "partial",
        "error",
        "cancelled",
      ],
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
        "media_generated",
        "apply_objective",
        "carousel_edit",
        "strategy_audit",
      ],
      post_status: [
        "draft",
        "scheduled",
        "in_transit",
        "publishing",
        "sent_to_buffer",
        "awaiting_confirmation",
        "posted",
        "error",
        "unknown",
      ],
      post_type: ["feed", "reels", "story", "carousel"],
      queue_status: ["queued", "running", "done", "failed"],
      review_lifecycle: [
        "gerado",
        "em_revisao",
        "pronto",
        "aprovado",
        "agendado",
        "rejeitado",
      ],
      step_status: [
        "pending",
        "running",
        "success",
        "error",
        "skipped",
        "empty_result",
      ],
      trend_format: ["feed", "reels", "story"],
    },
  },
} as const
