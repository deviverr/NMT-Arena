export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          id: string
          metadata: Json
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          id?: string
          metadata?: Json
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_logs_admin_id_fkey"
            columns: ["admin_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_audit_logs_admin_id_fkey"
            columns: ["admin_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      badge_definitions: {
        Row: {
          coin_price: number | null
          description_ua: string
          donor_coin_price: number | null
          emoji: string
          id: number
          is_rare: boolean | null
          is_shop_item: boolean
          name_ua: string
          slug: string
          trigger_type: string
          trigger_value: Json | null
          xp_reward: number | null
        }
        Insert: {
          coin_price?: number | null
          description_ua: string
          donor_coin_price?: number | null
          emoji: string
          id?: number
          is_rare?: boolean | null
          is_shop_item?: boolean
          name_ua: string
          slug: string
          trigger_type: string
          trigger_value?: Json | null
          xp_reward?: number | null
        }
        Update: {
          coin_price?: number | null
          description_ua?: string
          donor_coin_price?: number | null
          emoji?: string
          id?: number
          is_rare?: boolean | null
          is_shop_item?: boolean
          name_ua?: string
          slug?: string
          trigger_type?: string
          trigger_value?: Json | null
          xp_reward?: number | null
        }
        Relationships: []
      }
      coin_events: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          reason: string
          session_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string | null
          id?: string
          reason: string
          session_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          reason?: string
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_events_session_id_fkey"
            columns: ["session_id"]
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_events_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_events_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_packs: {
        Row: {
          coin_amount: number
          created_at: string | null
          description_ua: string
          id: number
          is_active: boolean
          name_ua: string
          price_uah: number
          slug: string
        }
        Insert: {
          coin_amount: number
          created_at?: string | null
          description_ua?: string
          id?: number
          is_active?: boolean
          name_ua: string
          price_uah: number
          slug: string
        }
        Update: {
          coin_amount?: number
          created_at?: string | null
          description_ua?: string
          id?: number
          is_active?: boolean
          name_ua?: string
          price_uah?: number
          slug?: string
        }
        Relationships: []
      }
      cosmetics: {
        Row: {
          coin_price: number | null
          created_at: string | null
          css_value: string | null
          description_ua: string
          id: number
          is_active: boolean
          is_premium: boolean
          money_price_uah: number | null
          name_ua: string
          preview_url: string | null
          rarity: string
          season_id: string | null
          slug: string
          type: string
        }
        Insert: {
          coin_price?: number | null
          created_at?: string | null
          css_value?: string | null
          description_ua?: string
          id?: number
          is_active?: boolean
          is_premium?: boolean
          money_price_uah?: number | null
          name_ua: string
          preview_url?: string | null
          rarity?: string
          season_id?: string | null
          slug: string
          type: string
        }
        Update: {
          coin_price?: number | null
          created_at?: string | null
          css_value?: string | null
          description_ua?: string
          id?: number
          is_active?: boolean
          is_premium?: boolean
          money_price_uah?: number | null
          name_ua?: string
          preview_url?: string | null
          rarity?: string
          season_id?: string | null
          slug?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "cosmetics_season_id_fkey"
            columns: ["season_id"]
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_challenge_completions: {
        Row: {
          challenge_id: string
          completed_at: string | null
          id: string
          rank_at_completion: number | null
          score_percent: number
          session_id: string
          user_id: string
          xp_earned: number
        }
        Insert: {
          challenge_id: string
          completed_at?: string | null
          id?: string
          rank_at_completion?: number | null
          score_percent: number
          session_id: string
          user_id: string
          xp_earned: number
        }
        Update: {
          challenge_id?: string
          completed_at?: string | null
          id?: string
          rank_at_completion?: number | null
          score_percent?: number
          session_id?: string
          user_id?: string
          xp_earned?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_challenge_completions_challenge_id_fkey"
            columns: ["challenge_id"]
            referencedRelation: "daily_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_challenge_completions_session_id_fkey"
            columns: ["session_id"]
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_challenge_completions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_challenge_completions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_challenges: {
        Row: {
          bonus_xp_for_first: number | null
          date: string
          description_ua: string
          id: string
          min_score_percent: number
          subject_id: number | null
          title_ua: string
          xp_reward: number
        }
        Insert: {
          bonus_xp_for_first?: number | null
          date?: string
          description_ua: string
          id?: string
          min_score_percent?: number
          subject_id?: number | null
          title_ua: string
          xp_reward?: number
        }
        Update: {
          bonus_xp_for_first?: number | null
          date?: string
          description_ua?: string
          id?: string
          min_score_percent?: number
          subject_id?: number | null
          title_ua?: string
          xp_reward?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_challenges_subject_id_fkey"
            columns: ["subject_id"]
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      donations: {
        Row: {
          amount: number
          created_at: string
          currency: string
          donor_name: string | null
          email: string | null
          external_id: string | null
          id: string
          is_public: boolean
          message: string | null
          provider: string
          raw: Json | null
          supporter_days: number
          user_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          currency: string
          donor_name?: string | null
          email?: string | null
          external_id?: string | null
          id?: string
          is_public?: boolean
          message?: string | null
          provider: string
          raw?: Json | null
          supporter_days?: number
          user_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          donor_name?: string | null
          email?: string | null
          external_id?: string | null
          id?: string
          is_public?: boolean
          message?: string | null
          provider?: string
          raw?: Json | null
          supporter_days?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "donations_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "donations_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      duels: {
        Row: {
          challenger_id: string
          challenger_score_percent: number | null
          challenger_session_id: string | null
          coin_reward: number
          created_at: string | null
          expires_at: string | null
          id: string
          opponent_id: string
          opponent_score_percent: number | null
          opponent_session_id: string | null
          status: string
          subject_id: number | null
          winner_id: string | null
        }
        Insert: {
          challenger_id: string
          challenger_score_percent?: number | null
          challenger_session_id?: string | null
          coin_reward?: number
          created_at?: string | null
          expires_at?: string | null
          id?: string
          opponent_id: string
          opponent_score_percent?: number | null
          opponent_session_id?: string | null
          status?: string
          subject_id?: number | null
          winner_id?: string | null
        }
        Update: {
          challenger_id?: string
          challenger_score_percent?: number | null
          challenger_session_id?: string | null
          coin_reward?: number
          created_at?: string | null
          expires_at?: string | null
          id?: string
          opponent_id?: string
          opponent_score_percent?: number | null
          opponent_session_id?: string | null
          status?: string
          subject_id?: number | null
          winner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "duels_challenger_id_fkey"
            columns: ["challenger_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duels_challenger_id_fkey"
            columns: ["challenger_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duels_challenger_session_id_fkey"
            columns: ["challenger_session_id"]
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duels_opponent_id_fkey"
            columns: ["opponent_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duels_opponent_id_fkey"
            columns: ["opponent_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duels_opponent_session_id_fkey"
            columns: ["opponent_session_id"]
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duels_subject_id_fkey"
            columns: ["subject_id"]
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duels_winner_id_fkey"
            columns: ["winner_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duels_winner_id_fkey"
            columns: ["winner_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friends: {
        Row: {
          addressee_id: string
          created_at: string | null
          id: string
          requester_id: string
          status: string
        }
        Insert: {
          addressee_id: string
          created_at?: string | null
          id?: string
          requester_id: string
          status?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string | null
          id?: string
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "friends_addressee_id_fkey"
            columns: ["addressee_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friends_addressee_id_fkey"
            columns: ["addressee_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friends_requester_id_fkey"
            columns: ["requester_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friends_requester_id_fkey"
            columns: ["requester_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_join_requests: {
        Row: {
          created_at: string | null
          group_id: string
          id: string
          status: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          group_id: string
          id?: string
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          group_id?: string
          id?: string
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_join_requests_group_id_fkey"
            columns: ["group_id"]
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_join_requests_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_join_requests_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          joined_at: string | null
          role: string | null
          user_id: string
        }
        Insert: {
          group_id: string
          joined_at?: string | null
          role?: string | null
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string | null
          role?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          description: string | null
          group_type: string | null
          id: string
          invite_code: string
          join_mode: string
          member_count: number | null
          name: string
          owner_id: string
          privacy: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          description?: string | null
          group_type?: string | null
          id?: string
          invite_code?: string
          join_mode?: string
          member_count?: number | null
          name: string
          owner_id: string
          privacy?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          description?: string | null
          group_type?: string | null
          id?: string
          invite_code?: string
          join_mode?: string
          member_count?: number | null
          name?: string
          owner_id?: string
          privacy?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_owner_id_fkey"
            columns: ["owner_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_owner_id_fkey"
            columns: ["owner_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_events: {
        Row: {
          amount_coins: number | null
          badge_id: number | null
          cosmetic_id: number | null
          created_at: string | null
          event_type: string
          id: string
          metadata: Json
          promo_code_id: string | null
          purchase_id: string | null
          title_ua: string
          user_id: string
        }
        Insert: {
          amount_coins?: number | null
          badge_id?: number | null
          cosmetic_id?: number | null
          created_at?: string | null
          event_type: string
          id?: string
          metadata?: Json
          promo_code_id?: string | null
          purchase_id?: string | null
          title_ua: string
          user_id: string
        }
        Update: {
          amount_coins?: number | null
          badge_id?: number | null
          cosmetic_id?: number | null
          created_at?: string | null
          event_type?: string
          id?: string
          metadata?: Json
          promo_code_id?: string | null
          purchase_id?: string | null
          title_ua?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_events_badge_id_fkey"
            columns: ["badge_id"]
            referencedRelation: "badge_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_events_cosmetic_id_fkey"
            columns: ["cosmetic_id"]
            referencedRelation: "cosmetics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_events_promo_code_id_fkey"
            columns: ["promo_code_id"]
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_events_purchase_id_fkey"
            columns: ["purchase_id"]
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_events_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_events_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string | null
          id: string
          is_read: boolean
          link: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body?: string
          created_at?: string | null
          id?: string
          is_read?: boolean
          link?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string | null
          id?: string
          is_read?: boolean
          link?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications_log: {
        Row: {
          created_at: string | null
          id: string
          sent_on: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          sent_on?: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          sent_on?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_log_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_log_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_loadout: {
        Row: {
          avatar_frame_id: number | null
          flair_id: number | null
          hud_theme_id: number | null
          name_color_id: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          avatar_frame_id?: number | null
          flair_id?: number | null
          hud_theme_id?: number | null
          name_color_id?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          avatar_frame_id?: number | null
          flair_id?: number | null
          hud_theme_id?: number | null
          name_color_id?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_loadout_avatar_frame_id_fkey"
            columns: ["avatar_frame_id"]
            referencedRelation: "cosmetics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_loadout_flair_id_fkey"
            columns: ["flair_id"]
            referencedRelation: "cosmetics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_loadout_hud_theme_id_fkey"
            columns: ["hud_theme_id"]
            referencedRelation: "cosmetics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_loadout_name_color_id_fkey"
            columns: ["name_color_id"]
            referencedRelation: "cosmetics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_loadout_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_loadout_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          birth_year: number | null
          city: string | null
          coin_balance: number
          college: string | null
          country: string | null
          created_at: string | null
          current_rank: string
          current_streak: number
          discord_username: string | null
          display_name: string | null
          email_notifications: boolean
          fair_play_enabled: boolean
          id: string
          instagram_handle: string | null
          is_admin: boolean
          is_banned: boolean
          last_active_date: string | null
          longest_streak: number
          parental_consent: boolean
          region: string | null
          school: string | null
          shadow_banned: boolean
          show_socials: boolean
          streak_freezes: number
          supporter_freeze_granted_at: string | null
          supporter_until: string | null
          telegram_handle: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          tests_completed: number
          total_xp: number
          updated_at: string | null
          username: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          birth_year?: number | null
          city?: string | null
          coin_balance?: number
          college?: string | null
          country?: string | null
          created_at?: string | null
          current_rank?: string
          current_streak?: number
          discord_username?: string | null
          display_name?: string | null
          email_notifications?: boolean
          fair_play_enabled?: boolean
          id: string
          instagram_handle?: string | null
          is_admin?: boolean
          is_banned?: boolean
          last_active_date?: string | null
          longest_streak?: number
          parental_consent?: boolean
          region?: string | null
          school?: string | null
          shadow_banned?: boolean
          show_socials?: boolean
          streak_freezes?: number
          supporter_freeze_granted_at?: string | null
          supporter_until?: string | null
          telegram_handle?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          tests_completed?: number
          total_xp?: number
          updated_at?: string | null
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          birth_year?: number | null
          city?: string | null
          coin_balance?: number
          college?: string | null
          country?: string | null
          created_at?: string | null
          current_rank?: string
          current_streak?: number
          discord_username?: string | null
          display_name?: string | null
          email_notifications?: boolean
          fair_play_enabled?: boolean
          id?: string
          instagram_handle?: string | null
          is_admin?: boolean
          is_banned?: boolean
          last_active_date?: string | null
          longest_streak?: number
          parental_consent?: boolean
          region?: string | null
          school?: string | null
          shadow_banned?: boolean
          show_socials?: boolean
          streak_freezes?: number
          supporter_freeze_granted_at?: string | null
          supporter_until?: string | null
          telegram_handle?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          tests_completed?: number
          total_xp?: number
          updated_at?: string | null
          username?: string
        }
        Relationships: []
      }
      promo_code_redemptions: {
        Row: {
          id: string
          promo_code_id: string
          redeemed_at: string | null
          reward: Json
          user_id: string
        }
        Insert: {
          id?: string
          promo_code_id: string
          redeemed_at?: string | null
          reward?: Json
          user_id: string
        }
        Update: {
          id?: string
          promo_code_id?: string
          redeemed_at?: string | null
          reward?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "promo_code_redemptions_promo_code_id_fkey"
            columns: ["promo_code_id"]
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_code_redemptions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_code_redemptions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_codes: {
        Row: {
          code: string
          created_at: string | null
          created_by: string | null
          description: string | null
          expires_at: string | null
          id: string
          is_active: boolean
          max_redemptions: number | null
          per_user_limit: number
          redeemed_count: number
          reward: Json
          starts_at: string | null
          updated_at: string | null
        }
        Insert: {
          code: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_redemptions?: number | null
          per_user_limit?: number
          redeemed_count?: number
          reward?: Json
          starts_at?: string | null
          updated_at?: string | null
        }
        Update: {
          code?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          max_redemptions?: number | null
          per_user_limit?: number
          redeemed_count?: number
          reward?: Json
          starts_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "promo_codes_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promo_codes_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      push_tokens: {
        Row: {
          created_at: string
          id: string
          last_seen_at: string
          platform: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      purchases: {
        Row: {
          coin_amount: number | null
          created_at: string | null
          id: string
          kind: string
          liqpay_order_id: string
          paid_at: string | null
          price_uah: number
          provider: string
          ref_id: number
          refunded_at: string | null
          status: string
          store_environment: string | null
          store_product_id: string | null
          user_id: string
        }
        Insert: {
          coin_amount?: number | null
          created_at?: string | null
          id?: string
          kind: string
          liqpay_order_id: string
          paid_at?: string | null
          price_uah: number
          provider?: string
          ref_id: number
          refunded_at?: string | null
          status?: string
          store_environment?: string | null
          store_product_id?: string | null
          user_id: string
        }
        Update: {
          coin_amount?: number | null
          created_at?: string | null
          id?: string
          kind?: string
          liqpay_order_id?: string
          paid_at?: string | null
          price_uah?: number
          provider?: string
          ref_id?: number
          refunded_at?: string | null
          status?: string
          store_environment?: string | null
          store_product_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchases_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quests: {
        Row: {
          description_ua: string
          emoji: string
          id: number
          is_active: boolean | null
          quest_type: string
          requirement_type: string
          requirement_value: Json
          slug: string
          title_ua: string
          xp_reward: number
        }
        Insert: {
          description_ua: string
          emoji: string
          id?: number
          is_active?: boolean | null
          quest_type: string
          requirement_type: string
          requirement_value: Json
          slug: string
          title_ua: string
          xp_reward: number
        }
        Update: {
          description_ua?: string
          emoji?: string
          id?: number
          is_active?: boolean | null
          quest_type?: string
          requirement_type?: string
          requirement_value?: Json
          slug?: string
          title_ua?: string
          xp_reward?: number
        }
        Relationships: []
      }
      schema_migrations: {
        Row: {
          applied_at: string
          version: string
        }
        Insert: {
          applied_at?: string
          version: string
        }
        Update: {
          applied_at?: string
          version?: string
        }
        Relationships: []
      }
      season_tiers: {
        Row: {
          id: number
          reward_coins: number
          reward_cosmetic_id: number | null
          season_id: string
          tier: number
          track: string
          xp_required: number
        }
        Insert: {
          id?: number
          reward_coins?: number
          reward_cosmetic_id?: number | null
          season_id: string
          tier: number
          track?: string
          xp_required: number
        }
        Update: {
          id?: number
          reward_coins?: number
          reward_cosmetic_id?: number | null
          season_id?: string
          tier?: number
          track?: string
          xp_required?: number
        }
        Relationships: [
          {
            foreignKeyName: "season_tiers_reward_cosmetic_id_fkey"
            columns: ["reward_cosmetic_id"]
            referencedRelation: "cosmetics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_tiers_season_id_fkey"
            columns: ["season_id"]
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          archived_at: string | null
          description_ua: string
          ended_at: string | null
          ends_at: string
          id: string
          is_active: boolean
          kind: string
          name_ua: string
          premium_price_coins: number | null
          slug: string
          starts_at: string
          status: string
        }
        Insert: {
          archived_at?: string | null
          description_ua?: string
          ended_at?: string | null
          ends_at: string
          id?: string
          is_active?: boolean
          kind: string
          name_ua: string
          premium_price_coins?: number | null
          slug: string
          starts_at?: string
          status?: string
        }
        Update: {
          archived_at?: string | null
          description_ua?: string
          ended_at?: string | null
          ends_at?: string
          id?: string
          is_active?: boolean
          kind?: string
          name_ua?: string
          premium_price_coins?: number | null
          slug?: string
          starts_at?: string
          status?: string
        }
        Relationships: []
      }
      site_spots: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          cta: string
          ends_at: string | null
          id: string
          image: string | null
          is_active: boolean
          places: string[]
          starts_at: string
          title: string
          updated_at: string
          url: string
        }
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          cta?: string
          ends_at?: string | null
          id?: string
          image?: string | null
          is_active?: boolean
          places: string[]
          starts_at?: string
          title: string
          updated_at?: string
          url: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          cta?: string
          ends_at?: string | null
          id?: string
          image?: string | null
          is_active?: boolean
          places?: string[]
          starts_at?: string
          title?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "site_spots_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          color: string
          icon: string
          id: number
          name_ua: string
          slug: string
        }
        Insert: {
          color: string
          icon: string
          id?: number
          name_ua: string
          slug: string
        }
        Update: {
          color?: string
          icon?: string
          id?: number
          name_ua?: string
          slug?: string
        }
        Relationships: []
      }
      test_attempts: {
        Row: {
          browser: string | null
          client_version: string | null
          consumed_at: string | null
          created_at: string
          fair_play: boolean
          id: string
          session_id: string | null
          started_at: string
          test_key: string
          user_id: string
        }
        Insert: {
          browser?: string | null
          client_version?: string | null
          consumed_at?: string | null
          created_at?: string
          fair_play?: boolean
          id?: string
          session_id?: string | null
          started_at?: string
          test_key: string
          user_id: string
        }
        Update: {
          browser?: string | null
          client_version?: string | null
          consumed_at?: string | null
          created_at?: string
          fair_play?: boolean
          id?: string
          session_id?: string | null
          started_at?: string
          test_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_attempts_session_id_fkey"
            columns: ["session_id"]
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_attempts_test_key_fkey"
            columns: ["test_key"]
            referencedRelation: "tests"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "test_attempts_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_attempts_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      test_sessions: {
        Row: {
          attempt_id: string | null
          created_at: string | null
          fingerprint: Json | null
          id: string
          integrity: Json | null
          integrity_score: number | null
          is_flagged: boolean | null
          review_status: string
          score: number
          score_percent: number
          session_hash: string | null
          source_site: string
          source_url: string | null
          speed_bonus: number | null
          streak_at_time: number | null
          streak_bonus: number | null
          subject_id: number | null
          test_key: string | null
          time_spent_seconds: number
          total_questions: number
          user_id: string
          xp_earned: number
          xp_multiplier: number
        }
        Insert: {
          attempt_id?: string | null
          created_at?: string | null
          fingerprint?: Json | null
          id?: string
          integrity?: Json | null
          integrity_score?: number | null
          is_flagged?: boolean | null
          review_status?: string
          score: number
          score_percent: number
          session_hash?: string | null
          source_site: string
          source_url?: string | null
          speed_bonus?: number | null
          streak_at_time?: number | null
          streak_bonus?: number | null
          subject_id?: number | null
          test_key?: string | null
          time_spent_seconds: number
          total_questions: number
          user_id: string
          xp_earned?: number
          xp_multiplier?: number
        }
        Update: {
          attempt_id?: string | null
          created_at?: string | null
          fingerprint?: Json | null
          id?: string
          integrity?: Json | null
          integrity_score?: number | null
          is_flagged?: boolean | null
          review_status?: string
          score?: number
          score_percent?: number
          session_hash?: string | null
          source_site?: string
          source_url?: string | null
          speed_bonus?: number | null
          streak_at_time?: number | null
          streak_bonus?: number | null
          subject_id?: number | null
          test_key?: string | null
          time_spent_seconds?: number
          total_questions?: number
          user_id?: string
          xp_earned?: number
          xp_multiplier?: number
        }
        Relationships: [
          {
            foreignKeyName: "test_sessions_attempt_id_fkey"
            columns: ["attempt_id"]
            referencedRelation: "test_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_sessions_subject_id_fkey"
            columns: ["subject_id"]
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_sessions_test_key_fkey"
            columns: ["test_key"]
            referencedRelation: "tests"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "test_sessions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_sessions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tests: {
        Row: {
          attempts_count: number
          created_at: string
          key: string
          min_seconds: number
          question_count: number | null
          source_site: string
          subject_id: number | null
          title: string | null
          verified: boolean
        }
        Insert: {
          attempts_count?: number
          created_at?: string
          key: string
          min_seconds?: number
          question_count?: number | null
          source_site?: string
          subject_id?: number | null
          title?: string | null
          verified?: boolean
        }
        Update: {
          attempts_count?: number
          created_at?: string
          key?: string
          min_seconds?: number
          question_count?: number | null
          source_site?: string
          subject_id?: number | null
          title?: string | null
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tests_subject_id_fkey"
            columns: ["subject_id"]
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_id: number
          earned_at: string | null
          id: string
          user_id: string
        }
        Insert: {
          badge_id: number
          earned_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          badge_id?: number
          earned_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            referencedRelation: "badge_definitions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_cosmetics: {
        Row: {
          acquired_at: string | null
          cosmetic_id: number
          id: string
          source: string
          user_id: string
        }
        Insert: {
          acquired_at?: string | null
          cosmetic_id: number
          id?: string
          source?: string
          user_id: string
        }
        Update: {
          acquired_at?: string | null
          cosmetic_id?: number
          id?: string
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_cosmetics_cosmetic_id_fkey"
            columns: ["cosmetic_id"]
            referencedRelation: "cosmetics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_cosmetics_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_cosmetics_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_quest_progress: {
        Row: {
          completed_at: string | null
          goal: number
          id: string
          is_completed: boolean | null
          period_start: string
          progress: number | null
          quest_id: number
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          goal: number
          id?: string
          is_completed?: boolean | null
          period_start: string
          progress?: number | null
          quest_id: number
          user_id: string
        }
        Update: {
          completed_at?: string | null
          goal?: number
          id?: string
          is_completed?: boolean | null
          period_start?: string
          progress?: number | null
          quest_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_quest_progress_quest_id_fkey"
            columns: ["quest_id"]
            referencedRelation: "quests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_quest_progress_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_quest_progress_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sanctions: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          kind: string
          reason: string
          revoked_at: string | null
          session_id: string | null
          starts_at: string
          user_id: string
          xp_penalty: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          kind: string
          reason: string
          revoked_at?: string | null
          session_id?: string | null
          starts_at?: string
          user_id: string
          xp_penalty?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          kind?: string
          reason?: string
          revoked_at?: string | null
          session_id?: string | null
          starts_at?: string
          user_id?: string
          xp_penalty?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_sanctions_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_sanctions_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_sanctions_session_id_fkey"
            columns: ["session_id"]
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_sanctions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_sanctions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_season_progress: {
        Row: {
          claimed_tiers: Json
          has_premium: boolean
          id: string
          season_id: string
          user_id: string
          xp_in_season: number
        }
        Insert: {
          claimed_tiers?: Json
          has_premium?: boolean
          id?: string
          season_id: string
          user_id: string
          xp_in_season?: number
        }
        Update: {
          claimed_tiers?: Json
          has_premium?: boolean
          id?: string
          season_id?: string
          user_id?: string
          xp_in_season?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_season_progress_season_id_fkey"
            columns: ["season_id"]
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_season_progress_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_season_progress_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      xp_events: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          reason: string
          session_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string | null
          id?: string
          reason: string
          session_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          reason?: string
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "xp_events_session_id_fkey"
            columns: ["session_id"]
            referencedRelation: "test_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_events_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_events_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      active_sanctions: {
        Row: {
          expires_at: string | null
          id: string | null
          kind: string | null
          reason: string | null
          starts_at: string | null
          user_id: string | null
        }
        Insert: {
          expires_at?: string | null
          id?: string | null
          kind?: string | null
          reason?: string | null
          starts_at?: string | null
          user_id?: string | null
        }
        Update: {
          expires_at?: string | null
          id?: string | null
          kind?: string | null
          reason?: string | null
          starts_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "user_sanctions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_sanctions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leaderboard_by_subject: {
        Row: {
          avatar_url: string | null
          avg_score: number | null
          current_rank: string | null
          display_name: string | null
          is_supporter: boolean | null
          subject_name: string | null
          subject_rank: number | null
          subject_slug: string | null
          subject_xp: number | null
          tests_in_subject: number | null
          user_id: string | null
          username: string | null
        }
        Relationships: [
          {
            foreignKeyName: "test_sessions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_sessions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leaderboard_global: {
        Row: {
          avatar_url: string | null
          city: string | null
          country: string | null
          current_rank: string | null
          current_streak: number | null
          display_name: string | null
          global_rank: number | null
          has_sanction: boolean | null
          id: string | null
          is_supporter: boolean | null
          region: string | null
          school: string | null
          tests_completed: number | null
          total_xp: number | null
          username: string | null
        }
        Relationships: []
      }
      profile_places: {
        Row: {
          city: string | null
          college: string | null
          id: string | null
          region: string | null
          school: string | null
        }
        Relationships: []
      }
      leaderboard_period: {
        Row: {
          avatar_url: string | null
          current_rank: string | null
          display_name: string | null
          user_id: string | null
          username: string | null
          xp_month: number | null
          xp_today: number | null
          xp_week: number | null
        }
        Relationships: [
          {
            foreignKeyName: "xp_events_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "leaderboard_global"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "xp_events_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      add_season_xp: {
        Args: { p_user_id: string; p_amount: number }
        Returns: undefined
      }
      advance_quests: {
        Args: {
          p_user_id: string
          p_score_percent: number
          p_subject_slug: string
        }
        Returns: undefined
      }
      apply_retention: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      armor: {
        Args: { "": string }
        Returns: string
      }
      award_coins: {
        Args: {
          p_user_id: string
          p_amount: number
          p_reason: string
          p_session_id?: string
        }
        Returns: number
      }
      award_xp: {
        Args: {
          p_user_id: string
          p_amount: number
          p_reason: string
          p_session_id?: string
        }
        Returns: number
      }
      buy_cosmetic_with_coins: {
        Args: { p_user_id: string; p_cosmetic_id: number }
        Returns: string
      }
      claim_season_tier: {
        Args: { p_user_id: string; p_tier_id: number }
        Returns: string
      }
      complete_purchase: {
        Args: { p_order_id: string }
        Returns: string
      }
      complete_store_purchase: {
        Args: {
          p_coin_amount: number
          p_environment: string
          p_kind: string
          p_price_uah: number
          p_product_id: string
          p_provider: string
          p_ref_id: number
          p_transaction_id: string
          p_user_id: string
        }
        Returns: string
      }
      dearmor: {
        Args: { "": string }
        Returns: string
      }
      equip_loadout: {
        Args: {
          p_avatar_frame_id?: number
          p_hud_theme_id?: number
          p_name_color_id?: number
          p_flair_id?: number
        }
        Returns: {
          avatar_frame_id: number | null
          flair_id: number | null
          hud_theme_id: number | null
          name_color_id: number | null
          updated_at: string | null
          user_id: string
        }
      }
      find_user_id_by_email: {
        Args: { p_email: string }
        Returns: string
      }
      gen_random_bytes: {
        Args: { "": number }
        Returns: string
      }
      gen_random_uuid: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      gen_salt: {
        Args: { "": string }
        Returns: string
      }
      get_my_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string | null
          bio: string | null
          birth_year: number | null
          city: string | null
          coin_balance: number
          college: string | null
          country: string | null
          created_at: string | null
          current_rank: string
          current_streak: number
          discord_username: string | null
          display_name: string | null
          email_notifications: boolean
          fair_play_enabled: boolean
          id: string
          instagram_handle: string | null
          is_admin: boolean
          is_banned: boolean
          last_active_date: string | null
          longest_streak: number
          parental_consent: boolean
          region: string | null
          school: string | null
          shadow_banned: boolean
          show_socials: boolean
          streak_freezes: number
          supporter_freeze_granted_at: string | null
          supporter_until: string | null
          telegram_handle: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          tests_completed: number
          total_xp: number
          updated_at: string | null
          username: string
        }[]
      }
      grant_supporter_freezes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      group_integrity_report: {
        Args: { p_group_id: string }
        Returns: {
          user_id: string
          username: string
          display_name: string
          total_xp: number
          tests_last_30d: number
          flagged_last_30d: number
          avg_integrity: number
          active_sanction: string
          sanction_expires_at: string
        }[]
      }
      group_invite_code: {
        Args: { p_group_id: string }
        Returns: string
      }
      gtrgm_compress: {
        Args: { "": unknown }
        Returns: unknown
      }
      gtrgm_decompress: {
        Args: { "": unknown }
        Returns: unknown
      }
      gtrgm_in: {
        Args: { "": unknown }
        Returns: unknown
      }
      gtrgm_options: {
        Args: { "": unknown }
        Returns: undefined
      }
      gtrgm_out: {
        Args: { "": unknown }
        Returns: unknown
      }
      join_group_by_code: {
        Args: { p_code: string }
        Returns: Json
      }
      kyiv_day_start: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      kyiv_today: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      pgp_armor_headers: {
        Args: { "": string }
        Returns: Record<string, unknown>[]
      }
      pgp_key_id: {
        Args: { "": string }
        Returns: string
      }
      rank_for_xp: {
        Args: { p_xp: number }
        Returns: string
      }
      redeem_promo_code: {
        Args: { p_user_id: string; p_code: string }
        Returns: Json
      }
      observe_test: {
        Args: {
          p_user_id: string
          p_key: string
          p_subject_id: number
          p_question_count: number
          p_title: string
        }
        Returns: {
          attempts_count: number
          created_at: string
          key: string
          min_seconds: number
          question_count: number | null
          source_site: string
          subject_id: number | null
          title: string | null
          verified: boolean
        }
      }
      refund_purchase: { Args: { p_order_id: string }; Returns: string }
      expire_duels: { Args: never; Returns: number }
      reset_broken_streaks: { Args: never; Returns: number }
      register_test_attempt: {
        Args: {
          p_key: string
          p_subject_id: number
          p_question_count: number
          p_title: string
        }
        Returns: {
          attempts_count: number
          created_at: string
          key: string
          min_seconds: number
          question_count: number | null
          source_site: string
          subject_id: number | null
          title: string | null
          verified: boolean
        }
      }
      request_friend: {
        Args: { p_addressee: string }
        Returns: Json
      }
      rotate_group_invite_code: {
        Args: { p_group_id: string }
        Returns: string | null
      }
      withdraw_group_join_request: {
        Args: { p_request_id: string }
        Returns: boolean
      }
      respond_group_join_request: {
        Args: { p_request_id: string; p_action: string }
        Returns: Json
      }
      roll_seasons: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      set_limit: {
        Args: { "": number }
        Returns: number
      }
      settle_duel_for_session: {
        Args: {
          p_user_id: string
          p_subject_id: number
          p_score_percent: number
          p_session_id: string
        }
        Returns: undefined
      }
      show_limit: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      show_trgm: {
        Args: { "": string }
        Returns: string[]
      }
      spend_coins: {
        Args: { p_user_id: string; p_amount: number; p_reason: string }
        Returns: boolean
      }
      test_duration_stats: {
        Args: { p_test_key: string; p_exclude_user?: string }
        Returns: {
          sessions: number
          median_seconds: number
        }[]
      }
      unlock_season_premium: {
        Args: { p_user_id: string; p_season_id: string }
        Returns: string
      }
      update_streak: {
        Args: { p_user_id: string }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const

