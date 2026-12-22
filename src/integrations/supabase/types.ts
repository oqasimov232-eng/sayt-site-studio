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
      arena_deploys: {
        Row: {
          at_ms: number
          card: string
          created_at: string
          id: number
          lane: number
          match_id: string
          spent_ms: number
          user_id: string
          x: number | null
          y: number | null
        }
        ComputedFields: never
        Insert: {
          at_ms: number
          card: string
          created_at?: string
          id?: never
          lane: number
          match_id: string
          spent_ms: number
          user_id: string
          x?: number | null
          y?: number | null
        }
        Update: {
          at_ms?: number
          card?: string
          created_at?: string
          id?: never
          lane?: number
          match_id?: string
          spent_ms?: number
          user_id?: string
          x?: number | null
          y?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "arena_deploys_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "arena_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_matches: {
        Row: {
          created_at: string
          finished_at: string | null
          id: string
          p1: string
          p2: string | null
          round: number | null
          seen_at: string
          started_at: string | null
          status: string
          tournament_id: string | null
          winner: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          finished_at?: string | null
          id?: string
          p1: string
          p2?: string | null
          round?: number | null
          seen_at?: string
          started_at?: string | null
          status?: string
          tournament_id?: string | null
          winner?: string | null
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          id?: string
          p1?: string
          p2?: string | null
          round?: number | null
          seen_at?: string
          started_at?: string | null
          status?: string
          tournament_id?: string | null
          winner?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "arena_matches_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "arena_tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_tournament_players: {
        Row: {
          alive: boolean
          byes: number
          joined_at: string
          out_round: number | null
          tournament_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alive?: boolean
          byes?: number
          joined_at?: string
          out_round?: number | null
          tournament_id: string
          user_id: string
        }
        Update: {
          alive?: boolean
          byes?: number
          joined_at?: string
          out_round?: number | null
          tournament_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_tournament_players_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "arena_tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_tournament_rewards: {
        Row: {
          box: number
          created_at: string
          id: number
          reward_name: string
          tournament_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          box: number
          created_at?: string
          id?: never
          reward_name: string
          tournament_id: string
          user_id: string
        }
        Update: {
          box?: number
          created_at?: string
          id?: never
          reward_name?: string
          tournament_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_tournament_rewards_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "arena_tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      arena_tournaments: {
        Row: {
          champion: string | null
          created_at: string
          day: string
          id: string
          join_until: string
          opening_retry_match: string | null
          opening_waiter: string | null
          round: number
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          champion?: string | null
          created_at?: string
          day: string
          id?: string
          join_until: string
          opening_retry_match?: string | null
          opening_waiter?: string | null
          round?: number
          starts_at: string
          status?: string
        }
        Update: {
          champion?: string | null
          created_at?: string
          day?: string
          id?: string
          join_until?: string
          opening_retry_match?: string | null
          opening_waiter?: string | null
          round?: number
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "arena_tournaments_opening_retry_match_fkey"
            columns: ["opening_retry_match"]
            isOneToOne: false
            referencedRelation: "arena_matches"
            referencedColumns: ["id"]
          },
        ]
      }
      auction_lots: {
        Row: {
          bid: number
          bidder_id: string | null
          category: string
          created_at: string
          enhancement_count: number
          enhancement_pct: number
          expires_at: string
          icon_url: string
          id: string
          kind: string
          lot_no: number
          max_price: number
          min_price: number
          name: string
          owned_id: string
          rarity: string
          ref_id: string
          seller_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          bid?: number
          bidder_id?: string | null
          category: string
          created_at?: string
          enhancement_count?: number
          enhancement_pct?: number
          expires_at: string
          icon_url?: string
          id?: string
          kind: string
          lot_no?: number
          max_price: number
          min_price: number
          name: string
          owned_id: string
          rarity?: string
          ref_id: string
          seller_id: string
          status?: string
        }
        Update: {
          bid?: number
          bidder_id?: string | null
          category?: string
          created_at?: string
          enhancement_count?: number
          enhancement_pct?: number
          expires_at?: string
          icon_url?: string
          id?: string
          kind?: string
          lot_no?: number
          max_price?: number
          min_price?: number
          name?: string
          owned_id?: string
          rarity?: string
          ref_id?: string
          seller_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "auction_lots_bidder_id_fkey"
            columns: ["bidder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auction_lots_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_deposits: {
        Row: {
          amount: number
          created_at: string
          id: string
          matures_at: string
          percent: number
          plan: string
          profit: number
          user_id: string
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          matures_at: string
          percent: number
          plan: string
          profit: number
          user_id: string
          withdrawn_at?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          matures_at?: string
          percent?: number
          plan?: string
          profit?: number
          user_id?: string
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_deposits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_activity: {
        Row: {
          gaps: number[]
          kind: string
          last_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          gaps?: number[]
          kind: string
          last_at?: string
          user_id: string
        }
        Update: {
          gaps?: number[]
          kind?: string
          last_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_activity_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_suspicions: {
        Row: {
          created_at: string
          id: string
          note: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          note: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          note?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_suspicions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_bans: {
        Row: {
          created_at: string
          created_by: string | null
          reason: string
          until_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          reason: string
          until_at: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          reason?: string
          until_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_bans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_bans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          message_color: string
          system_link: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          message_color?: string
          system_link?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          message_color?: string
          system_link?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reports: {
        Row: {
          body: string
          channel: string
          created_at: string
          id: string
          reporter_id: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel: string
          created_at?: string
          id?: string
          reporter_id: string
          target_id: string
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          id?: string
          reporter_id?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reports_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clan_chat_messages: {
        Row: {
          body: string
          clan_id: string
          created_at: string
          id: string
          message_color: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          clan_id: string
          created_at?: string
          id?: string
          message_color?: string
          user_id: string
        }
        Update: {
          body?: string
          clan_id?: string
          created_at?: string
          id?: string
          message_color?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_chat_messages_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clan_chat_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clan_deposits: {
        Row: {
          amount: number
          clan_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          clan_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          amount?: number
          clan_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_deposits_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clan_deposits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clan_emblems: {
        Row: {
          active: boolean
          created_at: string
          id: string
          image_url: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          image_url: string
          name: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          image_url?: string
          name?: string
        }
        Relationships: []
      }
      clan_members: {
        Row: {
          clan_id: string
          joined_at: string
          rank: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clan_id: string
          joined_at?: string
          rank?: string
          user_id: string
        }
        Update: {
          clan_id?: string
          joined_at?: string
          rank?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_members_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clan_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clan_requests: {
        Row: {
          clan_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clan_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          clan_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clan_requests_clan_id_fkey"
            columns: ["clan_id"]
            isOneToOne: false
            referencedRelation: "clans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clan_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clans: {
        Row: {
          about: string
          capacity: number
          championship: number
          created_at: string
          emblem_id: string | null
          gold: number
          gold_limit: number
          id: string
          leader_id: string
          medals: number
          name: string
        }
        ComputedFields: never
        Insert: {
          about?: string
          capacity?: number
          championship?: number
          created_at?: string
          emblem_id?: string | null
          gold?: number
          gold_limit?: number
          id?: string
          leader_id: string
          medals?: number
          name: string
        }
        Update: {
          about?: string
          capacity?: number
          championship?: number
          created_at?: string
          emblem_id?: string | null
          gold?: number
          gold_limit?: number
          id?: string
          leader_id?: string
          medals?: number
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "clans_emblem_id_fkey"
            columns: ["emblem_id"]
            isOneToOne: false
            referencedRelation: "clan_emblems"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clans_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_bans: {
        Row: {
          created_at: string
          created_by: string | null
          duration_seconds: number
          id: string
          reason: string
          revoked_at: string | null
          revoked_by: string | null
          scope: string
          until_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          duration_seconds: number
          id?: string
          reason: string
          revoked_at?: string | null
          revoked_by?: string | null
          scope: string
          until_at: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          duration_seconds?: number
          id?: string
          reason?: string
          revoked_at?: string | null
          revoked_by?: string | null
          scope?: string
          until_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_bans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_bans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_quest_completions: {
        Row: {
          created_at: string
          day: string
          id: string
          quest: string
          reward_exp: number
          reward_gold: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          id?: string
          quest: string
          reward_exp?: number
          reward_gold?: number
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          id?: string
          quest?: string
          reward_exp?: number
          reward_gold?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_quest_completions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_quest_starts: {
        Row: {
          day: string
          start_coordinate: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          start_coordinate: number
          user_id: string
        }
        Update: {
          day?: string
          start_coordinate?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_quest_starts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_top_rewards: {
        Row: {
          created_at: string
          day: string
          kind: string
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          kind: string
          user_id: string
          value: number
        }
        Update: {
          created_at?: string
          day?: string
          kind?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "daily_top_rewards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dragon_chat: {
        Row: {
          body: string
          created_at: string
          group_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          group_id: string
          id?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dragon_chat_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "dragon_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dragon_chat_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dragon_groups: {
        Row: {
          created_at: string
          hp: number
          id: string
          leader_id: string
          name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hp?: number
          id?: string
          leader_id: string
          name: string
          status?: string
        }
        Update: {
          created_at?: string
          hp?: number
          id?: string
          leader_id?: string
          name?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dragon_groups_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dragon_invites: {
        Row: {
          created_at: string
          group_id: string
          id: string
          recipient_id: string
          sender_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          recipient_id: string
          sender_id: string
          status?: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          recipient_id?: string
          sender_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dragon_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "dragon_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dragon_invites_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dragon_invites_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dragon_members: {
        Row: {
          active: boolean
          damage: number
          direction: number
          group_id: string
          hp: number
          joined_at: string
          last_shot: string | null
          spent: number
          user_id: string
          version: number
          dragon_own_json: Json | null
        }
        ComputedFields: "dragon_own_json"
        Insert: {
          active?: boolean
          damage?: number
          direction?: number
          group_id: string
          hp?: number
          joined_at?: string
          last_shot?: string | null
          spent?: number
          user_id: string
          version?: number
        }
        Update: {
          active?: boolean
          damage?: number
          direction?: number
          group_id?: string
          hp?: number
          joined_at?: string
          last_shot?: string | null
          spent?: number
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "dragon_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "dragon_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dragon_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dragon_rewards: {
        Row: {
          box: number
          created_at: string
          group_id: string
          id: string
          reward_name: string
          strong_item: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          box: number
          created_at?: string
          group_id: string
          id?: string
          reward_name: string
          strong_item?: boolean
          user_id: string
        }
        Update: {
          box?: number
          created_at?: string
          group_id?: string
          id?: string
          reward_name?: string
          strong_item?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dragon_rewards_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "dragon_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dragon_rewards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      duel_requests: {
        Row: {
          battle_id: string | null
          created_at: string
          expires_at: string
          id: string
          recipient_id: string
          sender_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          battle_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          recipient_id: string
          sender_id: string
          status?: string
        }
        Update: {
          battle_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          recipient_id?: string
          sender_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "duel_requests_battle_id_fkey"
            columns: ["battle_id"]
            isOneToOne: false
            referencedRelation: "pvp_battles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duel_requests_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duel_requests_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      faction_tickets: {
        Row: {
          created_at: string
          entered_at: string | null
          event_at: string
          paid: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entered_at?: string | null
          event_at: string
          paid: number
          user_id: string
        }
        Update: {
          created_at?: string
          entered_at?: string | null
          event_at?: string
          paid?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "faction_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      faction_tournaments: {
        Row: {
          battle_id: string | null
          event_at: string
          finished_at: string | null
          status: string
          winner_side: string | null
        }
        ComputedFields: never
        Insert: {
          battle_id?: string | null
          event_at: string
          finished_at?: string | null
          status?: string
          winner_side?: string | null
        }
        Update: {
          battle_id?: string | null
          event_at?: string
          finished_at?: string | null
          status?: string
          winner_side?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "faction_tournaments_battle_id_fkey"
            columns: ["battle_id"]
            isOneToOne: false
            referencedRelation: "pvp_battles"
            referencedColumns: ["id"]
          },
        ]
      }
      flood_violations: {
        Row: {
          blocked_until: string | null
          created_at: string
          id: string
          ip: unknown
          level: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_until?: string | null
          created_at?: string
          id?: string
          ip?: unknown
          level: number
          user_id: string
        }
        Update: {
          blocked_until?: string | null
          created_at?: string
          id?: string
          ip?: unknown
          level?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flood_violations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_replies: {
        Row: {
          body: string
          created_at: string
          id: string
          topic_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          topic_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          topic_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_replies_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "forum_topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forum_replies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forum_topics: {
        Row: {
          approval_status: string
          body: string
          category: number
          created_at: string
          id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          body: string
          category: number
          created_at?: string
          id?: string
          title: string
          user_id: string
        }
        Update: {
          approval_status?: string
          body?: string
          category?: number
          created_at?: string
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forum_topics_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_access_bans: {
        Row: {
          created_at: string
          created_by: string
          device_ids: string[]
          id: string
          ips: unknown[]
          reason: string
          revoked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          device_ids?: string[]
          id?: string
          ips?: unknown[]
          reason: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          device_ids?: string[]
          id?: string
          ips?: unknown[]
          reason?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_access_bans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_announcement_reads: {
        Row: {
          announcement_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_announcement_reads_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "game_announcements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_announcement_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      game_announcements: {
        Row: {
          active: boolean
          body: string
          created_at: string
          created_by: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body: string
          created_at?: string
          created_by?: string | null
          id?: string
        }
        Update: {
          active?: boolean
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
        }
        Relationships: []
      }
      game_consumables: {
        Row: {
          affiliation: string
          boost_pct: number
          created_at: string
          description: string
          icon_url: string
          id: string
          in_shop: boolean
          kind: string
          name: string
          potion_stat: string | null
          price_brilliant: number
          success_pct: number
        }
        ComputedFields: never
        Insert: {
          affiliation?: string
          boost_pct: number
          created_at?: string
          description?: string
          icon_url?: string
          id?: string
          in_shop?: boolean
          kind: string
          name: string
          potion_stat?: string | null
          price_brilliant?: number
          success_pct?: number
        }
        Update: {
          affiliation?: string
          boost_pct?: number
          created_at?: string
          description?: string
          icon_url?: string
          id?: string
          in_shop?: boolean
          kind?: string
          name?: string
          potion_stat?: string | null
          price_brilliant?: number
          success_pct?: number
        }
        Relationships: []
      }
      game_items: {
        Row: {
          anti_crit: number
          anti_dodge: number
          created_at: string
          crit: number
          damage_max: number
          damage_min: number
          defense: number
          dodge: number
          hp: number
          icon_url: string
          id: string
          in_shop: boolean
          layer_scale: number
          layer_url: string
          layer_x: number
          layer_y: number
          level: number
          name: string
          price_gold: number
          slot: string
        }
        ComputedFields: never
        Insert: {
          anti_crit?: number
          anti_dodge?: number
          created_at?: string
          crit?: number
          damage_max?: number
          damage_min?: number
          defense?: number
          dodge?: number
          hp?: number
          icon_url?: string
          id?: string
          in_shop?: boolean
          layer_scale?: number
          layer_url?: string
          layer_x?: number
          layer_y?: number
          level?: number
          name: string
          price_gold?: number
          slot: string
        }
        Update: {
          anti_crit?: number
          anti_dodge?: number
          created_at?: string
          crit?: number
          damage_max?: number
          damage_min?: number
          defense?: number
          dodge?: number
          hp?: number
          icon_url?: string
          id?: string
          in_shop?: boolean
          layer_scale?: number
          layer_url?: string
          layer_x?: number
          layer_y?: number
          level?: number
          name?: string
          price_gold?: number
          slot?: string
        }
        Relationships: []
      }
      game_medals: {
        Row: {
          created_at: string
          id: string
          image_url: string
          name: string
          reason: string
          rule_key: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          name: string
          reason: string
          rule_key?: string | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          name?: string
          reason?: string
          rule_key?: string | null
          sort_order?: number
        }
        Relationships: []
      }
      game_mobs: {
        Row: {
          anti_crit: number
          anti_dodge: number
          created_at: string
          crit: number
          damage_max: number
          damage_min: number
          defense: number
          dodge: number
          hp: number
          id: string
          image_scale: number
          image_url: string
          level: number
          name: string
        }
        ComputedFields: never
        Insert: {
          anti_crit?: number
          anti_dodge?: number
          created_at?: string
          crit?: number
          damage_max?: number
          damage_min?: number
          defense?: number
          dodge?: number
          hp?: number
          id?: string
          image_scale?: number
          image_url?: string
          level?: number
          name: string
        }
        Update: {
          anti_crit?: number
          anti_dodge?: number
          created_at?: string
          crit?: number
          damage_max?: number
          damage_min?: number
          defense?: number
          dodge?: number
          hp?: number
          id?: string
          image_scale?: number
          image_url?: string
          level?: number
          name?: string
        }
        Relationships: []
      }
      game_smileys: {
        Row: {
          category: string
          code: string
          created_at: string
          id: string
          image_url: string
        }
        ComputedFields: never
        Insert: {
          category: string
          code: string
          created_at?: string
          id?: string
          image_url: string
        }
        Update: {
          category?: string
          code?: string
          created_at?: string
          id?: string
          image_url?: string
        }
        Relationships: []
      }
      game_visual_products: {
        Row: {
          created_at: string
          id: string
          image_url: string
          in_shop: boolean
          kind: string
          price_brilliant: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          in_shop?: boolean
          kind: string
          price_brilliant: number
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          in_shop?: boolean
          kind?: string
          price_brilliant?: number
        }
        Relationships: []
      }
      group_chat: {
        Row: {
          body: string
          created_at: string
          id: number
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: number
          room_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: number
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_chat_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "group_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_chat_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_invites: {
        Row: {
          created_at: string
          id: string
          room_id: string
          sender_id: string
          status: string
          target_id: string
          team: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          room_id: string
          sender_id: string
          status?: string
          target_id: string
          team?: number
        }
        Update: {
          created_at?: string
          id?: string
          room_id?: string
          sender_id?: string
          status?: string
          target_id?: string
          team?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_invites_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "group_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          active: boolean
          joined_at: string
          paid: number
          room_id: string
          team: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          joined_at?: string
          paid?: number
          room_id: string
          team: number
          user_id: string
        }
        Update: {
          active?: boolean
          joined_at?: string
          paid?: number
          room_id?: string
          team?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "group_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_rooms: {
        Row: {
          battle_id: string | null
          capacity: number
          created_at: string
          gold: number
          id: string
          leader_id: string
          leader_side: string
          max_level: number | null
          min_level: number | null
          mode: string
          name: string
          start_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          battle_id?: string | null
          capacity: number
          created_at?: string
          gold?: number
          id?: string
          leader_id: string
          leader_side: string
          max_level?: number | null
          min_level?: number | null
          mode: string
          name: string
          start_at?: string
          status?: string
        }
        Update: {
          battle_id?: string | null
          capacity?: number
          created_at?: string
          gold?: number
          id?: string
          leader_id?: string
          leader_side?: string
          max_level?: number | null
          min_level?: number | null
          mode?: string
          name?: string
          start_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_rooms_battle_id_fkey"
            columns: ["battle_id"]
            isOneToOne: false
            referencedRelation: "pvp_battles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_rooms_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      item_transfers: {
        Row: {
          bound: boolean
          created_at: string
          expires_at: string
          icon_url: string
          id: string
          kind: string
          name: string
          owned_id: string
          owned_ids: string[]
          price: number
          quantity: number
          rarity: string
          recipient_id: string
          sender_id: string
          sender_paid: boolean
          status: string
        }
        ComputedFields: never
        Insert: {
          bound?: boolean
          created_at?: string
          expires_at?: string
          icon_url: string
          id?: string
          kind?: string
          name: string
          owned_id: string
          owned_ids?: string[]
          price?: number
          quantity?: number
          rarity: string
          recipient_id: string
          sender_id: string
          sender_paid?: boolean
          status?: string
        }
        Update: {
          bound?: boolean
          created_at?: string
          expires_at?: string
          icon_url?: string
          id?: string
          kind?: string
          name?: string
          owned_id?: string
          owned_ids?: string[]
          price?: number
          quantity?: number
          rarity?: string
          recipient_id?: string
          sender_id?: string
          sender_paid?: boolean
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_transfers_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_transfers_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      labyrinth_log: {
        Row: {
          body: string
          created_at: string
          id: number
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: never
          kind: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: never
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "labyrinth_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      labyrinth_maps: {
        Row: {
          chest_dists: number[]
          exit_dist: number
          id: number
          mob_count: number
          seed: number
        }
        ComputedFields: never
        Insert: {
          chest_dists: number[]
          exit_dist: number
          id: number
          mob_count: number
          seed: number
        }
        Update: {
          chest_dists?: number[]
          exit_dist?: number
          id?: number
          mob_count?: number
          seed?: number
        }
        Relationships: []
      }
      lottery_rounds: {
        Row: {
          burned: number
          closes_at: string
          fee_pct: number
          finished_at: string | null
          fund: number
          id: string
          number: number
          participants: number
          prize: number
          started_at: string
          status: string
          ticket_count: number
          winner_id: string | null
          winning_ticket: number | null
        }
        ComputedFields: never
        Insert: {
          burned?: number
          closes_at?: string
          fee_pct?: number
          finished_at?: string | null
          fund?: number
          id?: string
          number?: never
          participants?: number
          prize?: number
          started_at?: string
          status?: string
          ticket_count?: number
          winner_id?: string | null
          winning_ticket?: number | null
        }
        Update: {
          burned?: number
          closes_at?: string
          fee_pct?: number
          finished_at?: string | null
          fund?: number
          id?: string
          number?: never
          participants?: number
          prize?: number
          started_at?: string
          status?: string
          ticket_count?: number
          winner_id?: string | null
          winning_ticket?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lottery_rounds_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lottery_tickets: {
        Row: {
          created_at: string
          id: string
          purchase_id: string
          round_id: string
          ticket_no: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          purchase_id: string
          round_id: string
          ticket_no: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          purchase_id?: string
          round_id?: string
          ticket_no?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lottery_tickets_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "lottery_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lottery_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mail_audit_log: {
        Row: {
          admin_id: string
          created_at: string
          id: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          id?: string
          target_id: string
        }
        Update: {
          admin_id?: string
          created_at?: string
          id?: string
          target_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mail_audit_log_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mail_audit_log_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      mob_battles: {
        Row: {
          castle_coordinate: number | null
          castle_origin: string | null
          completed_at: string | null
          created_at: string
          drop_exp: number | null
          drop_gold: number | null
          drop_item: string | null
          drop_note: string | null
          drop_ornament: number | null
          drop_owned_item: string | null
          drop_potion: string | null
          drop_rarity: string | null
          id: string
          lab_stats: Json | null
          log: NonNullable<Json>
          mob_hp: number
          mob_id: string
          mob_max: number
          player_hp: number
          player_max: number
          round: number
          status: string
          user_id: string
          zombie_hit_deadline: string | null
          zombie_room_id: string | null
        }
        ComputedFields: never
        Insert: {
          castle_coordinate?: number | null
          castle_origin?: string | null
          completed_at?: string | null
          created_at?: string
          drop_exp?: number | null
          drop_gold?: number | null
          drop_item?: string | null
          drop_note?: string | null
          drop_ornament?: number | null
          drop_owned_item?: string | null
          drop_potion?: string | null
          drop_rarity?: string | null
          id?: string
          lab_stats?: Json | null
          log?: NonNullable<Json>
          mob_hp: number
          mob_id: string
          mob_max: number
          player_hp: number
          player_max: number
          round?: number
          status?: string
          user_id: string
          zombie_hit_deadline?: string | null
          zombie_room_id?: string | null
        }
        Update: {
          castle_coordinate?: number | null
          castle_origin?: string | null
          completed_at?: string | null
          created_at?: string
          drop_exp?: number | null
          drop_gold?: number | null
          drop_item?: string | null
          drop_note?: string | null
          drop_ornament?: number | null
          drop_owned_item?: string | null
          drop_potion?: string | null
          drop_rarity?: string | null
          id?: string
          lab_stats?: Json | null
          log?: NonNullable<Json>
          mob_hp?: number
          mob_id?: string
          mob_max?: number
          player_hp?: number
          player_max?: number
          round?: number
          status?: string
          user_id?: string
          zombie_hit_deadline?: string | null
          zombie_room_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mob_battles_mob_id_fkey"
            columns: ["mob_id"]
            isOneToOne: false
            referencedRelation: "game_mobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mob_battles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mob_battles_zombie_room_id_fkey"
            columns: ["zombie_room_id"]
            isOneToOne: false
            referencedRelation: "zombie_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      mob_confirmation_state: {
        Row: {
          challenge_id: string | null
          choices: Json | null
          fails: number
          retry_at: string | null
          target: number | null
          user_id: string
          wins: number
        }
        ComputedFields: never
        Insert: {
          challenge_id?: string | null
          choices?: Json | null
          fails?: number
          retry_at?: string | null
          target?: number | null
          user_id: string
          wins?: number
        }
        Update: {
          challenge_id?: string | null
          choices?: Json | null
          fails?: number
          retry_at?: string | null
          target?: number | null
          user_id?: string
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "mob_confirmation_state_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_events: {
        Row: {
          body: string
          channel: string
          created_at: string
          id: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          channel: string
          created_at?: string
          id?: string
          reason: string
          user_id: string
        }
        Update: {
          body?: string
          channel?: string
          created_at?: string
          id?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moderation_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      password_resets: {
        Row: {
          reset_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          reset_at?: string
          user_id: string
        }
        Update: {
          reset_at?: string
          user_id?: string
        }
        Relationships: []
      }
      player_access_records: {
        Row: {
          device: string
          device_id: string | null
          fingerprint: string
          first_seen: string
          id: string
          ip: unknown
          last_seen: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          device: string
          device_id?: string | null
          fingerprint: string
          first_seen?: string
          id?: string
          ip?: unknown
          last_seen?: string
          user_id: string
        }
        Update: {
          device?: string
          device_id?: string | null
          fingerprint?: string
          first_seen?: string
          id?: string
          ip?: unknown
          last_seen?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_access_records_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_avatars: {
        Row: {
          created_at: string
          image_url: string
          price_paid: number
          product_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          image_url: string
          price_paid: number
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          image_url?: string
          price_paid?: number
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_avatars_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "game_visual_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_avatars_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_bag_upgrades: {
        Row: {
          capacity: number
          expires_at: string
          purchased_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          expires_at: string
          purchased_at?: string
          user_id: string
        }
        Update: {
          capacity?: number
          expires_at?: string
          purchased_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_bag_upgrades_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_big_castle: {
        Row: {
          chest: number | null
          encounter_mob: string | null
          loot_visual: Json | null
          message: string | null
          search_times: NonNullable<Json>
          user_id: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          chest?: number | null
          encounter_mob?: string | null
          loot_visual?: Json | null
          message?: string | null
          search_times?: NonNullable<Json>
          user_id: string
          x?: number
          y?: number
        }
        Update: {
          chest?: number | null
          encounter_mob?: string | null
          loot_visual?: Json | null
          message?: string | null
          search_times?: NonNullable<Json>
          user_id?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "player_big_castle_encounter_mob_fkey"
            columns: ["encounter_mob"]
            isOneToOne: false
            referencedRelation: "game_mobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_big_castle_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_browser_entries: {
        Row: {
          browser_key: string
          confirmed_at: string | null
          device: string
          ip: unknown
          last_seen: string
          left_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          browser_key: string
          confirmed_at?: string | null
          device?: string
          ip?: unknown
          last_seen?: string
          left_at?: string | null
          user_id: string
        }
        Update: {
          browser_key?: string
          confirmed_at?: string | null
          device?: string
          ip?: unknown
          last_seen?: string
          left_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      player_castles: {
        Row: {
          coordinate: number
          encounter_mob: string | null
          previous_coordinate: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          coordinate?: number
          encounter_mob?: string | null
          previous_coordinate?: number | null
          user_id: string
        }
        Update: {
          coordinate?: number
          encounter_mob?: string | null
          previous_coordinate?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_castles_encounter_mob_fkey"
            columns: ["encounter_mob"]
            isOneToOne: false
            referencedRelation: "game_mobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_castles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_consumables: {
        Row: {
          consumable_id: string
          created_at: string
          id: string
          item_no: number
          kind: string
          on_auction: boolean
          price_paid: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consumable_id: string
          created_at?: string
          id?: string
          item_no?: number
          kind: string
          on_auction?: boolean
          price_paid?: number
          user_id: string
        }
        Update: {
          consumable_id?: string
          created_at?: string
          id?: string
          item_no?: number
          kind?: string
          on_auction?: boolean
          price_paid?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_consumables_consumable_id_fkey"
            columns: ["consumable_id"]
            isOneToOne: false
            referencedRelation: "game_consumables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_consumables_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_equipment: {
        Row: {
          equipped: boolean
          slot: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          equipped?: boolean
          slot: string
          user_id: string
        }
        Update: {
          equipped?: boolean
          slot?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_equipment_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_flood_blocks: {
        Row: {
          blocked_until: string | null
          last_strike_at: string
          strikes: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_until?: string | null
          last_strike_at?: string
          strikes?: number
          user_id: string
        }
        Update: {
          blocked_until?: string | null
          last_strike_at?: string
          strikes?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_flood_blocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_gifts: {
        Row: {
          created_at: string
          id: string
          image_url: string
          note: string
          price_paid: number
          product_id: string
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          note?: string
          price_paid: number
          product_id: string
          recipient_id: string
          sender_id: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          note?: string
          price_paid?: number
          product_id?: string
          recipient_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_gifts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "game_visual_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_gifts_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_gifts_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_items: {
        Row: {
          bagged_at: string | null
          bound_to: string | null
          created_at: string
          enhancement_count: number
          enhancement_pct: number
          enhancement_steps: NonNullable<Json>
          equipped: boolean
          finder_id: string | null
          id: string
          item_id: string
          item_no: number | null
          on_auction: boolean
          price_paid: number
          rarity: string
          sell_percent: number
          stats: Json | null
          user_id: string
          vip_castle_run_id: string | null
        }
        ComputedFields: never
        Insert: {
          bagged_at?: string | null
          bound_to?: string | null
          created_at?: string
          enhancement_count?: number
          enhancement_pct?: number
          enhancement_steps?: NonNullable<Json>
          equipped?: boolean
          finder_id?: string | null
          id?: string
          item_id: string
          item_no?: number | null
          on_auction?: boolean
          price_paid?: number
          rarity?: string
          sell_percent: number
          stats?: Json | null
          user_id: string
          vip_castle_run_id?: string | null
        }
        Update: {
          bagged_at?: string | null
          bound_to?: string | null
          created_at?: string
          enhancement_count?: number
          enhancement_pct?: number
          enhancement_steps?: NonNullable<Json>
          equipped?: boolean
          finder_id?: string | null
          id?: string
          item_id?: string
          item_no?: number | null
          on_auction?: boolean
          price_paid?: number
          rarity?: string
          sell_percent?: number
          stats?: Json | null
          user_id?: string
          vip_castle_run_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_items_finder_id_fkey"
            columns: ["finder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "game_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_items_vip_castle_run_id_fkey"
            columns: ["vip_castle_run_id"]
            isOneToOne: false
            referencedRelation: "vip_castle_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      player_items_damage_backup_20261221: {
        Row: {
          id: string | null
          saved_at: string | null
          stats: Json | null
        }
        ComputedFields: never
        Insert: {
          id?: string | null
          saved_at?: string | null
          stats?: Json | null
        }
        Update: {
          id?: string | null
          saved_at?: string | null
          stats?: Json | null
        }
        Relationships: []
      }
      player_labyrinth: {
        Row: {
          boss_dead: boolean
          chests: number[]
          day: string
          dir: number | null
          entries: number
          fight_battle: string | null
          fight_idx: number | null
          last_chest_at: string | null
          last_result: Json | null
          loot: NonNullable<Json>
          map: number | null
          mobs: number[]
          pending: NonNullable<Json>
          pos: number | null
          started_at: string | null
          stones: number
          tick_at: string | null
          used_secs: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          boss_dead?: boolean
          chests?: number[]
          day?: string
          dir?: number | null
          entries?: number
          fight_battle?: string | null
          fight_idx?: number | null
          last_chest_at?: string | null
          last_result?: Json | null
          loot?: NonNullable<Json>
          map?: number | null
          mobs?: number[]
          pending?: NonNullable<Json>
          pos?: number | null
          started_at?: string | null
          stones?: number
          tick_at?: string | null
          used_secs?: number
          user_id: string
        }
        Update: {
          boss_dead?: boolean
          chests?: number[]
          day?: string
          dir?: number | null
          entries?: number
          fight_battle?: string | null
          fight_idx?: number | null
          last_chest_at?: string | null
          last_result?: Json | null
          loot?: NonNullable<Json>
          map?: number | null
          mobs?: number[]
          pending?: NonNullable<Json>
          pos?: number | null
          started_at?: string | null
          stones?: number
          tick_at?: string | null
          used_secs?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_labyrinth_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_links: {
        Row: {
          kind: string
          target_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          target_id: string
          user_id: string
        }
        Update: {
          kind?: string
          target_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_links_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_mail: {
        Row: {
          body: string
          created_at: string
          id: string
          is_read: boolean
          message_color: string
          read_at: string | null
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_read?: boolean
          message_color?: string
          read_at?: string | null
          recipient_id: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_read?: boolean
          message_color?: string
          read_at?: string | null
          recipient_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_mail_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_mail_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_medals: {
        Row: {
          awarded_at: string
          id: string
          medal_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string
          id?: string
          medal_id: string
          user_id: string
        }
        Update: {
          awarded_at?: string
          id?: string
          medal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_medals_medal_id_fkey"
            columns: ["medal_id"]
            isOneToOne: false
            referencedRelation: "game_medals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_medals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_potion_effects: {
        Row: {
          boost_pct: number
          expires_at: string
          name: string
          started_at: string
          stat: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          boost_pct: number
          expires_at: string
          name: string
          started_at?: string
          stat: string
          user_id: string
        }
        Update: {
          boost_pct?: number
          expires_at?: string
          name?: string
          started_at?: string
          stat?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_potion_effects_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_preferences: {
        Row: {
          auto_reply: string
          contact_email: string
          mail_enabled: boolean
          mail_from: string
          show_online: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_reply?: string
          contact_email?: string
          mail_enabled?: boolean
          mail_from?: string
          show_online?: boolean
          user_id: string
        }
        Update: {
          auto_reply?: string
          contact_email?: string
          mail_enabled?: boolean
          mail_from?: string
          show_online?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_presence: {
        Row: {
          last_seen: string
          today_date: string
          today_seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seen?: string
          today_date?: string
          today_seconds?: number
          user_id: string
        }
        Update: {
          last_seen?: string
          today_date?: string
          today_seconds?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_presence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          about: string
          anti_crit: number
          anti_dodge: number
          auth_alias: string | null
          birth_date: string | null
          bonus_spent: number
          brilliant: number
          created_at: string
          crit: number
          damage_max: number
          damage_min: number
          defense: number
          dodge: number
          draws: number
          energy: number
          energy_at: string
          exp: number
          format_count: number
          gender: string
          gold: number
          hp: number
          id: string
          level: number
          login: string
          losses: number
          mob_confirmation_due: boolean
          name: string
          player_number: number
          rank: string
          rank_points: number
          referrer: string | null
          shield_until: string | null
          side: string
          vip_until: string | null
          wins: number
        }
        ComputedFields: never
        Insert: {
          about?: string
          anti_crit?: number
          anti_dodge?: number
          auth_alias?: string | null
          birth_date?: string | null
          bonus_spent?: number
          brilliant?: number
          created_at?: string
          crit?: number
          damage_max?: number
          damage_min?: number
          defense?: number
          dodge?: number
          draws?: number
          energy?: number
          energy_at?: string
          exp?: number
          format_count?: number
          gender?: string
          gold?: number
          hp?: number
          id: string
          level?: number
          login: string
          losses?: number
          mob_confirmation_due?: boolean
          name?: string
          player_number?: number
          rank?: string
          rank_points?: number
          referrer?: string | null
          shield_until?: string | null
          side?: string
          vip_until?: string | null
          wins?: number
        }
        Update: {
          about?: string
          anti_crit?: number
          anti_dodge?: number
          auth_alias?: string | null
          birth_date?: string | null
          bonus_spent?: number
          brilliant?: number
          created_at?: string
          crit?: number
          damage_max?: number
          damage_min?: number
          defense?: number
          dodge?: number
          draws?: number
          energy?: number
          energy_at?: string
          exp?: number
          format_count?: number
          gender?: string
          gold?: number
          hp?: number
          id?: string
          level?: number
          login?: string
          losses?: number
          mob_confirmation_due?: boolean
          name?: string
          player_number?: number
          rank?: string
          rank_points?: number
          referrer?: string | null
          shield_until?: string | null
          side?: string
          vip_until?: string | null
          wins?: number
        }
        Relationships: []
      }
      pvp_battles: {
        Row: {
          attacker_id: string
          completed_at: string | null
          created_at: string
          deadline: string
          defender_id: string
          id: string
          is_duel: boolean
          is_group: boolean
          log: NonNullable<Json>
          rank_reward: number
          round: number
          status: string
          winner: number | null
        }
        ComputedFields: never
        Insert: {
          attacker_id: string
          completed_at?: string | null
          created_at?: string
          deadline?: string
          defender_id: string
          id?: string
          is_duel?: boolean
          is_group?: boolean
          log?: NonNullable<Json>
          rank_reward: number
          round?: number
          status?: string
          winner?: number | null
        }
        Update: {
          attacker_id?: string
          completed_at?: string | null
          created_at?: string
          deadline?: string
          defender_id?: string
          id?: string
          is_duel?: boolean
          is_group?: boolean
          log?: NonNullable<Json>
          rank_reward?: number
          round?: number
          status?: string
          winner?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pvp_battles_attacker_id_fkey"
            columns: ["attacker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pvp_battles_defender_id_fkey"
            columns: ["defender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pvp_chat_messages: {
        Row: {
          battle_id: string
          body: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          battle_id: string
          body: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          battle_id?: string
          body?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pvp_chat_messages_battle_id_fkey"
            columns: ["battle_id"]
            isOneToOne: false
            referencedRelation: "pvp_battles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pvp_chat_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pvp_invitations: {
        Row: {
          battle_id: string
          created_at: string
          id: string
          recipient_id: string
          sender_id: string
          status: string
          team: number
        }
        ComputedFields: never
        Insert: {
          battle_id: string
          created_at?: string
          id?: string
          recipient_id: string
          sender_id: string
          status?: string
          team: number
        }
        Update: {
          battle_id?: string
          created_at?: string
          id?: string
          recipient_id?: string
          sender_id?: string
          status?: string
          team?: number
        }
        Relationships: [
          {
            foreignKeyName: "pvp_invitations_battle_id_fkey"
            columns: ["battle_id"]
            isOneToOne: false
            referencedRelation: "pvp_battles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pvp_invitations_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pvp_invitations_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pvp_members: {
        Row: {
          active: boolean
          attack: number | null
          battle_id: string
          dead_hp: number | null
          defend: number | null
          fighting: boolean
          hp: number
          max_hp: number
          stats: NonNullable<Json>
          switched_at: string | null
          team: number
          timed_out_at: string | null
          timed_out_opponent_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          attack?: number | null
          battle_id: string
          dead_hp?: number | null
          defend?: number | null
          fighting?: boolean
          hp: number
          max_hp: number
          stats: NonNullable<Json>
          switched_at?: string | null
          team: number
          timed_out_at?: string | null
          timed_out_opponent_id?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          attack?: number | null
          battle_id?: string
          dead_hp?: number | null
          defend?: number | null
          fighting?: boolean
          hp?: number
          max_hp?: number
          stats?: NonNullable<Json>
          switched_at?: string | null
          team?: number
          timed_out_at?: string | null
          timed_out_opponent_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pvp_members_battle_id_fkey"
            columns: ["battle_id"]
            isOneToOne: false
            referencedRelation: "pvp_battles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pvp_members_timed_out_opponent_id_fkey"
            columns: ["timed_out_opponent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pvp_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      registration_attempts: {
        Row: {
          created_at: string
          device_id: string | null
          id: number
          ip: unknown
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id?: string | null
          id?: number
          ip?: unknown
        }
        Update: {
          created_at?: string
          device_id?: string | null
          id?: number
          ip?: unknown
        }
        Relationships: []
      }
      registration_codes: {
        Row: {
          challenge_id: string
          code: string
          consumed: boolean
          device_id: string
          expires_at: string
          failures: number
          ip: unknown
          registered_challenge_id: string | null
        }
        ComputedFields: never
        Insert: {
          challenge_id?: string
          code: string
          consumed?: boolean
          device_id: string
          expires_at: string
          failures?: number
          ip?: unknown
          registered_challenge_id?: string | null
        }
        Update: {
          challenge_id?: string
          code?: string
          consumed?: boolean
          device_id?: string
          expires_at?: string
          failures?: number
          ip?: unknown
          registered_challenge_id?: string | null
        }
        Relationships: []
      }
      registration_permits: {
        Row: {
          challenge_id: string
          completed_at: string | null
          device_id: string
          expires_at: string
          ip: unknown
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          completed_at?: string | null
          device_id: string
          expires_at: string
          ip?: unknown
        }
        Update: {
          challenge_id?: string
          completed_at?: string | null
          device_id?: string
          expires_at?: string
          ip?: unknown
        }
        Relationships: []
      }
      side_swap_requests: {
        Row: {
          created_at: string
          id: string
          target_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          target_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          target_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "side_swap_requests_target_id_fkey"
            columns: ["target_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "side_swap_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      system_messages: {
        Row: {
          body: string
          created_at: string
          event_kind: string
          friend_from: string | null
          id: string
          is_read: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          event_kind?: string
          friend_from?: string | null
          id?: string
          is_read?: boolean
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          event_kind?: string
          friend_from?: string | null
          id?: string
          is_read?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "system_messages_friend_from_fkey"
            columns: ["friend_from"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "system_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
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
      vip_castle_runs: {
        Row: {
          claimed_at: string | null
          finishes_at: string
          id: string
          item_count: number
          level: number
          next_entry_at: string
          reward_items: NonNullable<Json>
          started_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          finishes_at?: string
          id?: string
          item_count: number
          level: number
          next_entry_at?: string
          reward_items?: NonNullable<Json>
          started_at?: string
          user_id: string
        }
        Update: {
          claimed_at?: string | null
          finishes_at?: string
          id?: string
          item_count?: number
          level?: number
          next_entry_at?: string
          reward_items?: NonNullable<Json>
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vip_castle_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      yolka_players: {
        Row: {
          o1: number
          o2: number
          o3: number
          o4: number
          o5: number
          points: number
          points_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          o1?: number
          o2?: number
          o3?: number
          o4?: number
          o5?: number
          points?: number
          points_at?: string
          user_id: string
        }
        Update: {
          o1?: number
          o2?: number
          o3?: number
          o4?: number
          o5?: number
          points?: number
          points_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "yolka_players_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      yolka_rewards: {
        Row: {
          created_at: string
          exp_bonus: number
          place: number
          points: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exp_bonus: number
          place: number
          points: number
          user_id: string
        }
        Update: {
          created_at?: string
          exp_bonus?: number
          place?: number
          points?: number
          user_id?: string
        }
        Relationships: []
      }
      zombie_chat: {
        Row: {
          body: string
          created_at: string
          id: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          room_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "zombie_chat_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "zombie_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zombie_chat_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      zombie_invites: {
        Row: {
          created_at: string
          id: string
          recipient_id: string
          room_id: string
          sender_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          recipient_id: string
          room_id: string
          sender_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          recipient_id?: string
          room_id?: string
          sender_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "zombie_invites_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zombie_invites_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "zombie_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zombie_invites_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      zombie_members: {
        Row: {
          active: boolean
          deadline: string | null
          joined_at: string
          opened_boxes: number[]
          points: number
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          deadline?: string | null
          joined_at?: string
          opened_boxes?: number[]
          points?: number
          room_id: string
          user_id: string
        }
        Update: {
          active?: boolean
          deadline?: string | null
          joined_at?: string
          opened_boxes?: number[]
          points?: number
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "zombie_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "zombie_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "zombie_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      zombie_rooms: {
        Row: {
          capacity: number
          created_at: string
          difficulty: string
          id: string
          join_deadline: string
          leader_id: string
          name: string
          remaining: number
          stage: number
          status: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          created_at?: string
          difficulty: string
          id?: string
          join_deadline?: string
          leader_id: string
          name: string
          remaining?: number
          stage?: number
          status?: string
        }
        Update: {
          capacity?: number
          created_at?: string
          difficulty?: string
          id?: string
          join_deadline?: string
          leader_id?: string
          name?: string
          remaining?: number
          stage?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "zombie_rooms_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_side_swap: { Args: { _id: string }; Returns: undefined }
      admin_android_app_players: { Args: { _page?: number }; Returns: Json }
      admin_announcement_set: { Args: { _body: string }; Returns: string }
      admin_clear_general_chat: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      admin_communication_ban: {
        Args: {
          _player: string
          _reason: string
          _scope: string
          _seconds: number
        }
        Returns: string
      }
      admin_flood_unblock: { Args: { _player: string }; Returns: undefined }
      admin_game_ban: {
        Args: {
          _device: boolean
          _ip: boolean
          _player: string
          _reason: string
        }
        Returns: string
      }
      admin_game_unban: { Args: { _player: string }; Returns: undefined }
      admin_grant_gold: {
        Args: { _amount: number; _login: string }
        Returns: number
      }
      admin_labyrinth_log: { Args: { _page?: number }; Returns: Json }
      admin_moderation_action: {
        Args: { _action: string; _channel?: string; _id?: string }
        Returns: undefined
      }
      admin_player_access: { Args: { _player: string }; Returns: Json }
      admin_release_nickname: {
        Args: { _new: string; _player: string }
        Returns: undefined
      }
      admin_review_mail: { Args: { _player: string }; Returns: Json }
      admin_revoke_communication_ban: {
        Args: { _id: string }
        Returns: undefined
      }
      admin_revoke_sessions: { Args: { _player: string }; Returns: undefined }
      admin_set_player: {
        Args: {
          _brilliant: number
          _exp: number
          _gold: number
          _level: number
          _login: string
        }
        Returns: undefined
      }
      admin_set_position: { Args: { _side: string }; Returns: undefined }
      admin_set_room_moderator: {
        Args: { _grant: boolean; _login: string }
        Returns: undefined
      }
      allocate_bonus: {
        Args: { _n: number; _stat: string }
        Returns: undefined
      }
      announcement_current: { Args: Record<PropertyKey, never>; Returns: Json }
      announcement_mark_read: { Args: { _id: string }; Returns: undefined }
      answer_friend_request: {
        Args: { _accept: boolean; _msg: string }
        Returns: undefined
      }
      answer_mob_confirmation: {
        Args: { _challenge: string; _choice: number }
        Returns: Json
      }
      apply_level_up: { Args: { _uid: string }; Returns: number }
      are_friends: { Args: { _a: string; _b: string }; Returns: boolean }
      arena_assert_access: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      arena_chat_reminder: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      arena_deploy: {
        Args: {
          _card: string
          _lane: number
          _match: string
          _x?: number
          _y?: number
        }
        Returns: Json
      }
      arena_finish: {
        Args: { _match: string; _winner: number }
        Returns: undefined
      }
      arena_join: { Args: Record<PropertyKey, never>; Returns: string }
      arena_leave: { Args: { _match: string }; Returns: undefined }
      arena_level_allowed: { Args: { _level: number }; Returns: boolean }
      arena_mana_gain: { Args: { _a: number; _b: number }; Returns: number }
      arena_read: { Args: Record<PropertyKey, never>; Returns: Json }
      arena_settle: {
        Args: { _match: string; _winner: number }
        Returns: undefined
      }
      arena_state: { Args: { _after?: number; _match: string }; Returns: Json }
      arena_tour_advance: { Args: { _t: string }; Returns: undefined }
      arena_tour_box: { Args: { _box: number }; Returns: Json }
      arena_tour_join: { Args: Record<PropertyKey, never>; Returns: undefined }
      arena_tour_pair: {
        Args: { _round: number; _t: string }
        Returns: undefined
      }
      arena_tour_read: { Args: Record<PropertyKey, never>; Returns: Json }
      arena_tour_start: { Args: Record<PropertyKey, never>; Returns: string }
      assert_game_access: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      auction_bid: {
        Args: { _amount: number; _lot: string }
        Returns: undefined
      }
      auction_buyout: { Args: { _lot: string }; Returns: undefined }
      auction_list: {
        Args: {
          _hours: number
          _kind: string
          _max: number
          _min: number
          _owned: string
        }
        Returns: string
      }
      auction_settle_expired: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      auction_settle_lot: { Args: { _lot: string }; Returns: undefined }
      award_eligible_medals: { Args: { _user: string }; Returns: undefined }
      bag_item_count: { Args: { _uid: string }; Returns: number }
      bag_upgrade_read: { Args: Record<PropertyKey, never>; Returns: Json }
      bank_deposit: {
        Args: { _amount: number; _plan: string }
        Returns: undefined
      }
      bank_withdraw: { Args: { _id: string }; Returns: undefined }
      big_castle_tile: { Args: { _x: number; _y: number }; Returns: string }
      big_castle_tiles: { Args: { _x: number; _y: number }; Returns: Json }
      bot_flag: {
        Args: { _block: boolean; _note: string; _uid: string }
        Returns: undefined
      }
      bot_tick: { Args: { _kind: string; _uid: string }; Returns: undefined }
      browser_entry_leave: { Args: { _key: string }; Returns: undefined }
      browser_entry_touch: {
        Args: {
          _confirm: boolean
          _device: string
          _ip: unknown
          _key: string
          _user: string
        }
        Returns: Json
      }
      buy_avatar: { Args: { _avatar_id: string }; Returns: undefined }
      buy_bag_upgrade: { Args: { _capacity: number }; Returns: Json }
      buy_clan: { Args: { _about: string; _name: string }; Returns: string }
      buy_consumable: { Args: { _id: string }; Returns: string }
      buy_energy: { Args: { _amount: number }; Returns: undefined }
      buy_item: { Args: { _item: string }; Returns: undefined }
      buy_vip: { Args: { _days: number }; Returns: string }
      can_receive_mail: { Args: { _recipient: string }; Returns: boolean }
      castle_big_action: { Args: { _action: string }; Returns: Json }
      castle_light_action: { Args: { _action: string }; Returns: Json }
      chat_item_references: {
        Args: { _detail?: number; _messages: string[] }
        Returns: Json
      }
      chat_violation_reason: { Args: { _body: string }; Returns: string }
      clan_action: {
        Args: {
          _action: string
          _amount?: number
          _clan: string
          _target?: string
          _text?: string
        }
        Returns: undefined
      }
      clear_my_mail: { Args: Record<PropertyKey, never>; Returns: undefined }
      combat_invites_read: {
        Args: { _kind: string; _room?: string }
        Returns: Json
      }
      communication_ban_message: {
        Args: { _scope: string; _user: string }
        Returns: string
      }
      complete_registration: {
        Args: { _challenge: string; _device: string }
        Returns: undefined
      }
      confirmation_digit_svg: { Args: { _n: number }; Returns: string }
      daily_quest_coord_award: {
        Args: { _cur: number; _from: number; _uid: string }
        Returns: Json
      }
      daily_quests_read: { Args: Record<PropertyKey, never>; Returns: Json }
      daily_top_compute: { Args: { _day: string }; Returns: Json }
      daily_top_read: { Args: Record<PropertyKey, never>; Returns: Json }
      daily_top_settle: { Args: Record<PropertyKey, never>; Returns: undefined }
      delete_my_gift: { Args: { _id: string }; Returns: undefined }
      dragon_action: {
        Args: {
          _action: string
          _body?: string
          _box?: number
          _direction?: number
          _group?: string
          _name?: string
          _target?: string
          _version?: number
        }
        Returns: Json
      }
      dragon_box_cost: { Args: { _box: number }; Returns: number }
      dragon_direction_svg: { Args: { _d: number }; Returns: string }
      dragon_entry_open: { Args: { _at: string }; Returns: boolean }
      dragon_expire_caller: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      dragon_fight_open: {
        Args: { _at: string; _created: string; _hp: number }
        Returns: boolean
      }
      dragon_green_stone_wins: { Args: { _roll: number }; Returns: boolean }
      dragon_my_active_group: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      dragon_own_json: {
        Args: {
          m: Omit<
            Database["public"]["Tables"]["dragon_members"]["Row"],
            Database["public"]["Tables"]["dragon_members"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      dragon_pending_rewards: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      dragon_radar_flagged: {
        Args: { _at: string; _uid: string }
        Returns: boolean
      }
      dragon_read: { Args: { _group?: string }; Returns: Json }
      dragon_roll_50000_damage_16: { Args: { _it: Json }; Returns: Json }
      dragon_roll_50000_item_stats: { Args: { _it: Json }; Returns: Json }
      dragon_shot_snapshot: { Args: { _group: string }; Returns: Json }
      dragon_stone_claimed: {
        Args: { _at: string; _uid: string }
        Returns: boolean
      }
      dragon_strong_item_claimed: {
        Args: { _at: string; _uid: string }
        Returns: boolean
      }
      dragon_strong_item_wins: { Args: { _roll: number }; Returns: boolean }
      drink_potion: { Args: { _id: string }; Returns: undefined }
      duel_accepting: {
        Args: { _recipient: string; _sender: string }
        Returns: boolean
      }
      duel_action: {
        Args: { _action: string; _request?: string; _target?: string }
        Returns: Json
      }
      eligible_medal_rules: {
        Args: {
          _at: string
          _clean: boolean
          _created: string
          _exp: number
          _rank: number
        }
        Returns: string[]
      }
      enhanced_stat:
        | { Args: { _base: number; _pct: number }; Returns: number }
        | {
            Args: { _base: number; _pct: number; _steps: Json }
            Returns: number
          }
      equip_item: { Args: { _id: string }; Returns: undefined }
      experience_level: { Args: { _exp: number }; Returns: number }
      faction_ticket_sales_open: {
        Args: { _event: string; _now: string }
        Returns: boolean
      }
      faction_tour_buy: { Args: Record<PropertyKey, never>; Returns: undefined }
      faction_tour_enter: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      faction_tour_event: { Args: { _at?: string }; Returns: string }
      faction_tour_read: { Args: Record<PropertyKey, never>; Returns: Json }
      faction_tour_start: { Args: { _e: string }; Returns: undefined }
      forge_item: { Args: { _item: string; _stone: string }; Returns: Json }
      forge_success_chance: {
        Args: { _count: number; _name: string; _standard: number }
        Returns: number
      }
      forge_transfer_pct: { Args: { _pct: number }; Returns: number }
      forge_with_item: {
        Args: { _donor: string; _item: string }
        Returns: Json
      }
      format_bonuses: { Args: Record<PropertyKey, never>; Returns: undefined }
      game_account_blocked: { Args: { _user: string }; Returns: boolean }
      game_account_blocked_any: { Args: { _user: string }; Returns: boolean }
      game_entry_blocked: {
        Args: { _device: string; _ip: unknown; _user?: string }
        Returns: boolean
      }
      group_battle_action: {
        Args: {
          _action: string
          _capacity?: number
          _gold?: number
          _login?: string
          _max?: number
          _min?: number
          _mode?: string
          _name?: string
          _room?: string
          _team?: number
        }
        Returns: Json
      }
      group_battle_read: { Args: { _room?: string }; Returns: Json }
      group_cancel: { Args: { _room: string }; Returns: undefined }
      group_invite_answer: {
        Args: { _accept: boolean; _invite: string }
        Returns: Json
      }
      group_my_state: { Args: Record<PropertyKey, never>; Returns: Json }
      group_try_start: { Args: { _room: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      ignore_player: { Args: { _target: string }; Returns: undefined }
      is_chat_staff: { Args: { _uid: string }; Returns: boolean }
      is_vip: { Args: { _uid: string }; Returns: boolean }
      item_ref_view: { Args: { _msg: string; _no: number }; Returns: Json }
      item_transfer_action: {
        Args: {
          _action: string
          _id?: string
          _owned?: string
          _price?: number
          _target?: string
          _unbind?: boolean
        }
        Returns: undefined
      }
      item_transfer_close: {
        Args: {
          _status: string
          _t: Omit<
            Database["public"]["Tables"]["item_transfers"]["Row"],
            Database["public"]["Tables"]["item_transfers"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      labyrinth_action: {
        Args: {
          _action: string
          _dir?: number
          _idx?: number
          _kind?: number
          _pos?: number
        }
        Returns: Json
      }
      level_bonus_total: { Args: { _lvl: number }; Returns: number }
      login_available: { Args: { _login: string }; Returns: boolean }
      lottery_buy: {
        Args: { _quantity: number; _request: string; _round: string }
        Returns: undefined
      }
      lottery_fee: { Args: { _participants: number }; Returns: number }
      lottery_random_index: { Args: { _total: number }; Returns: number }
      lottery_read: { Args: { _page?: number }; Returns: Json }
      lottery_settle: { Args: Record<PropertyKey, never>; Returns: undefined }
      mail_block_reason: { Args: { _recipient: string }; Returns: string }
      mark_mail_read: { Args: { _from: string }; Returns: undefined }
      mark_system_read: { Args: Record<PropertyKey, never>; Returns: undefined }
      mob_battle_hit: {
        Args: { _attack: number; _defend: number; _id: string }
        Returns: undefined
      }
      player_activity_heartbeat: {
        Args: { _idle_ms?: number }
        Returns: undefined
      }
      player_bag_capacity: { Args: { _uid: string }; Returns: number }
      player_battle_stats: {
        Args: { _uid: string }
        Returns: Record<string, unknown>
      }
      player_clan_badges: {
        Args: Record<PropertyKey, never>
        Returns: {
          clan_id: string
          clan_name: string
          image_url: string
          user_id: string
        }[]
      }
      player_heartbeat: { Args: Record<PropertyKey, never>; Returns: undefined }
      player_leaderboard: {
        Args: { _kind: string }
        Returns: {
          id: string
          level: number
          login: string
          side: string
          value: number
        }[]
      }
      player_offline: { Args: Record<PropertyKey, never>; Returns: undefined }
      pvp_absent_attacker: { Args: { _uid: string }; Returns: Json }
      pvp_action: {
        Args: {
          _action: string
          _attack?: number
          _battle?: string
          _defend?: number
          _invitation?: string
          _round?: number
          _target?: string
        }
        Returns: Json
      }
      pvp_arena_read: { Args: Record<PropertyKey, never>; Returns: Json }
      pvp_assist_join: {
        Args: { _battle: string; _target: string }
        Returns: Json
      }
      pvp_battle_help_allowed: {
        Args: {
          _battle: string
          _helper_level: number
          _helper_side: string
          _side: string
        }
        Returns: boolean
      }
      pvp_chat_send: { Args: { _battle: string; _body: string }; Returns: Json }
      pvp_current: { Args: { _user: string }; Returns: string }
      pvp_finish: {
        Args: { _battle: string; _winner: number }
        Returns: undefined
      }
      pvp_help_allowed: {
        Args: {
          _helper_level: number
          _helper_side: string
          _level: number
          _side: string
        }
        Returns: boolean
      }
      pvp_pending_return: { Args: { _uid: string }; Returns: Json }
      pvp_rank_reward: { Args: { _a: string; _b: string }; Returns: number }
      pvp_read: { Args: { _battle?: string }; Returns: Json }
      pvp_resolve: { Args: { _battle: string }; Returns: undefined }
      pvp_target_online: { Args: { _uid: string }; Returns: boolean }
      pvp_watch_read: { Args: { _battle: string }; Returns: Json }
      read_mob_confirmation: { Args: Record<PropertyKey, never>; Returns: Json }
      record_player_access: {
        Args: {
          _agent: string
          _device: string
          _device_id: string
          _ip: unknown
          _user: string
        }
        Returns: undefined
      }
      regen_energy: { Args: { _uid: string }; Returns: undefined }
      registration_code_issue: {
        Args: { _device: string; _ip: unknown }
        Returns: Json
      }
      registration_code_reserve: {
        Args: {
          _challenge: string
          _code: string
          _device: string
          _ip: unknown
        }
        Returns: string
      }
      remove_avatar: { Args: Record<PropertyKey, never>; Returns: undefined }
      remove_friend: { Args: { _target: string }; Returns: undefined }
      rename_player: { Args: { _login: string }; Returns: undefined }
      report_chat_message: {
        Args: { _channel: string; _id: string }
        Returns: undefined
      }
      report_flood: { Args: Record<PropertyKey, never>; Returns: Json }
      report_script_click: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reserve_registration: {
        Args: { _device: string; _ip: unknown }
        Returns: boolean
      }
      resolve_login: { Args: { _login: string }; Returns: string }
      roll_item_stats: {
        Args: {
          _it: Omit<
            Database["public"]["Tables"]["game_items"]["Row"],
            Database["public"]["Tables"]["game_items"]["ComputedFields"]
          >
          _rarity: string
        }
        Returns: Json
      }
      rotate_mob_confirmation: { Args: { _user: string }; Returns: undefined }
      sell_consumable: { Args: { _id: string }; Returns: undefined }
      sell_item: { Args: { _id: string }; Returns: undefined }
      send_friend_request: { Args: { _target: string }; Returns: undefined }
      send_gift: {
        Args: { _gift_id: string; _note: string; _target_login: string }
        Returns: string
      }
      send_moderated_chat: {
        Args: { _body: string; _clan?: string; _color?: string }
        Returns: Json
      }
      session_stale: { Args: Record<PropertyKey, never>; Returns: boolean }
      set_player_equipment: {
        Args: { _equipped: boolean; _slot: string }
        Returns: undefined
      }
      shield_action: {
        Args: { _action: string; _value: number }
        Returns: Json
      }
      shield_status: { Args: { _target: string }; Returns: Json }
      staff_list: { Args: Record<PropertyKey, never>; Returns: Json }
      start_mob_battle: {
        Args: { _any_level?: boolean; _mob: string }
        Returns: string
      }
      stone_transfer_send: {
        Args: {
          _catalog: string
          _price?: number
          _quantity: number
          _target: string
        }
        Returns: undefined
      }
      system_notice_kind: {
        Args: { _body: string; _friend: string }
        Returns: string
      }
      unequip_item: { Args: { _id: string }; Returns: undefined }
      update_player_profile: {
        Args: { _about: string; _birth: string; _gender: string; _name: string }
        Returns: undefined
      }
      use_battle_potion: { Args: { _id: string }; Returns: undefined }
      vip_castle_action: { Args: { _action?: string }; Returns: Json }
      yolka_ends_at: { Args: Record<PropertyKey, never>; Returns: string }
      yolka_exp_bonus: { Args: { _level: number }; Returns: number }
      yolka_give: { Args: Record<PropertyKey, never>; Returns: Json }
      yolka_ranked: {
        Args: Record<PropertyKey, never>
        Returns: {
          place: number
          points: number
          user_id: string
        }[]
      }
      yolka_read: { Args: Record<PropertyKey, never>; Returns: Json }
      yolka_settle: { Args: Record<PropertyKey, never>; Returns: undefined }
      zombie_action: {
        Args: {
          _action: string
          _body?: string
          _box?: number
          _capacity?: number
          _difficulty?: string
          _name?: string
          _room?: string
          _target?: string
        }
        Returns: Json
      }
      zombie_expire: { Args: Record<PropertyKey, never>; Returns: undefined }
      zombie_strong_item_wins: { Args: { _roll: number }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "user" | "room_moderator"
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
      app_role: ["admin", "user", "room_moderator"],
    },
  },
} as const
