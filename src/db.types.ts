// This file was auto-generated. Do not edit.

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
      admins: {
        Row: {
          user_id: string
        }
        Insert: {
          user_id: string
        }
        Update: {
          user_id?: string
        }
        Relationships: []
      }
      album_tracks: {
        Row: {
          album_mbid: string
          artist: string
          disc: number
          length_ms: number | null
          mbid: string
          position: number
          title: string
        }
        Insert: {
          album_mbid: string
          artist: string
          disc: number
          length_ms?: number | null
          mbid: string
          position: number
          title: string
        }
        Update: {
          album_mbid?: string
          artist?: string
          disc?: number
          length_ms?: number | null
          mbid?: string
          position?: number
          title?: string
        }
        Relationships: []
      }
      catalog_items: {
        Row: {
          album: string | null
          album_slug: string | null
          artist: string
          artist_slug: string
          cover_url: string | null
          expires_at: string | null
          id: number
          kind: string
          listen_count: number
          mbid: string
          search_text: string
          slug: string
          title: string
        }
        Insert: {
          album?: string | null
          album_slug?: string | null
          artist: string
          artist_slug?: string
          cover_url?: string | null
          expires_at?: string | null
          id?: never
          kind: string
          listen_count?: number
          mbid: string
          search_text?: string
          slug?: string
          title: string
        }
        Update: {
          album?: string | null
          album_slug?: string | null
          artist?: string
          artist_slug?: string
          cover_url?: string | null
          expires_at?: string | null
          id?: never
          kind?: string
          listen_count?: number
          mbid?: string
          search_text?: string
          slug?: string
          title?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          display_name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          user_id?: string
        }
        Relationships: []
      }
      reviews: {
        Row: {
          body: string
          created_at: string
          id: number
          rating: number
          updated_at: string
          user_id: string
          work_id: number
        }
        Insert: {
          body: string
          created_at?: string
          id?: never
          rating: number
          updated_at?: string
          user_id?: string
          work_id: number
        }
        Update: {
          body?: string
          created_at?: string
          id?: never
          rating?: number
          updated_at?: string
          user_id?: string
          work_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "reviews_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      works: {
        Row: {
          artist: string
          artist_slug: string
          cover_url: string | null
          created_at: string
          id: number
          isrc: string | null
          kind: string
          mbid: string
          search_text: string
          slug: string
          title: string
          upc: string | null
        }
        Insert: {
          artist: string
          artist_slug: string
          cover_url?: string | null
          created_at?: string
          id?: never
          isrc?: string | null
          kind: string
          mbid: string
          search_text?: string
          slug: string
          title: string
          upc?: string | null
        }
        Update: {
          artist?: string
          artist_slug?: string
          cover_url?: string | null
          created_at?: string
          id?: never
          isrc?: string | null
          kind?: string
          mbid?: string
          search_text?: string
          slug?: string
          title?: string
          upc?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      catalog_artists: {
        Args: { max_results?: number; only_slug?: string; skip?: number }
        Returns: {
          album_count: number
          cover_url: string
          listen_count: number
          name: string
          slug: string
          song_count: number
          total: number
        }[]
      }
      has_visible_text: { Args: { value: string }; Returns: boolean }
      main_artist: { Args: { value: string }; Returns: string }
      save_album_tracks: {
        Args: { album: string; tracks: Json }
        Returns: undefined
      }
      save_catalog_items: { Args: { items: Json }; Returns: undefined }
      search_catalog: {
        Args: { max_results?: number; q: string; search_kind: string }
        Returns: {
          album: string
          artist: string
          average_rating: number
          cover_url: string
          kind: string
          listen_count: number
          mbid: string
          review_count: number
          reviewed: boolean
          title: string
        }[]
      }
      search_normalize: { Args: { value: string }; Returns: string }
      slugify: { Args: { value: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalAmplify">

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
