export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      activities: {
        Row: {
          actor_id: string;
          created_at: string;
          id: string;
          metadata: Json;
          owner_id: string;
          type: string;
        };
        Insert: {
          actor_id?: string;
          created_at?: string;
          id?: string;
          metadata?: Json;
          owner_id: string;
          type: string;
        };
        Update: Partial<Database['public']['Tables']['activities']['Insert']>;
      };
      canvas_items: {
        Row: {
          content: string;
          created_at: string;
          height: number;
          id: string;
          meta: Json;
          owner_id: string;
          position_x: number;
          position_y: number;
          title: string;
          type: string;
          updated_at: string;
          width: number;
          workspace_id: string;
        };
        Insert: {
          content?: string;
          created_at?: string;
          height?: number;
          id?: string;
          meta?: Json;
          owner_id: string;
          position_x?: number;
          position_y?: number;
          title?: string;
          type: string;
          updated_at?: string;
          width?: number;
          workspace_id: string;
        };
        Update: Partial<Database['public']['Tables']['canvas_items']['Insert']>;
      };
      canvas_connections: {
        Row: {
          created_at: string;
          id: string;
          label: string | null;
          owner_id: string;
          source_item_id: string;
          target_item_id: string;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          label?: string | null;
          owner_id: string;
          source_item_id: string;
          target_item_id: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: Partial<Database['public']['Tables']['canvas_connections']['Insert']>;
      };
      chat_context_pins: {
        Row: {
          created_at: string;
          entity_id: string;
          entity_type: string;
          id: string;
          owner_id: string;
          project_id: string;
          thread_id: string;
        };
        Insert: {
          created_at?: string;
          entity_id: string;
          entity_type: string;
          id?: string;
          owner_id: string;
          project_id: string;
          thread_id: string;
        };
        Update: Partial<Database['public']['Tables']['chat_context_pins']['Insert']>;
      };
      chat_messages: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          owner_id: string;
          project_id: string;
          role: 'assistant' | 'system' | 'tool' | 'user';
          thread_id: string;
          tool_calls: Json;
          tool_results: Json;
        };
        Insert: {
          content?: string;
          created_at?: string;
          id?: string;
          owner_id: string;
          project_id: string;
          role: 'assistant' | 'system' | 'tool' | 'user';
          thread_id: string;
          tool_calls?: Json;
          tool_results?: Json;
        };
        Update: Partial<Database['public']['Tables']['chat_messages']['Insert']>;
      };
      chat_threads: {
        Row: {
          archived_at: string | null;
          created_at: string;
          id: string;
          last_active_at: string;
          owner_id: string;
          project_id: string;
          summary: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          id?: string;
          last_active_at?: string;
          owner_id: string;
          project_id: string;
          summary?: string;
          title: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['chat_threads']['Insert']>;
      };
      folders: {
        Row: {
          color: string;
          created_at: string;
          id: string;
          owner_id: string;
          parent_id: string | null;
          project_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          color?: string;
          created_at?: string;
          id?: string;
          owner_id: string;
          parent_id?: string | null;
          project_id: string;
          title: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['folders']['Insert']>;
      };
      migration_warnings: {
        Row: {
          created_at: string;
          entity_id: string;
          entity_type: string;
          id: string;
          message: string;
          owner_id: string;
        };
        Insert: {
          created_at?: string;
          entity_id: string;
          entity_type: string;
          id?: string;
          message: string;
          owner_id: string;
        };
        Update: Partial<Database['public']['Tables']['migration_warnings']['Insert']>;
      };
      friendships: {
        Row: {
          created_at: string;
          id: string;
          receiver_id: string;
          requester_id: string;
          status: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          receiver_id: string;
          requester_id: string;
          status?: string;
        };
        Update: Partial<Database['public']['Tables']['friendships']['Insert']>;
      };
      notes: {
        Row: {
          content: string;
          created_at: string;
          folder_id: string;
          id: string;
          is_pinned: boolean;
          owner_id: string;
          project_id: string;
          tags: Json;
          title: string;
          updated_at: string;
        };
        Insert: {
          content?: string;
          created_at?: string;
          folder_id: string;
          id?: string;
          is_pinned?: boolean;
          owner_id: string;
          project_id: string;
          tags?: Json;
          title: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['notes']['Insert']>;
      };
      notifications: {
        Row: {
          created_at: string;
          id: string;
          is_read: boolean;
          owner_id: string;
          payload: Json;
          type: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_read?: boolean;
          owner_id: string;
          payload?: Json;
          type: string;
        };
        Update: Partial<Database['public']['Tables']['notifications']['Insert']>;
      };
      point_events: {
        Row: {
          created_at: string;
          id: string;
          points: number;
          source_id: string | null;
          source_type: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          points: number;
          source_id?: string | null;
          source_type: string;
          user_id: string;
        };
        Update: Partial<Database['public']['Tables']['point_events']['Insert']>;
      };
      prompts: {
        Row: {
          created_at: string;
          id: string;
          prompt_text: string;
          target_item_ids: Json;
          user_id: string;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          prompt_text: string;
          target_item_ids?: Json;
          user_id: string;
          workspace_id: string;
        };
        Update: Partial<Database['public']['Tables']['prompts']['Insert']>;
      };
      project_memories: {
        Row: {
          content: string;
          created_at: string;
          id: string;
          kind: string;
          metadata: Json;
          owner_id: string;
          project_id: string;
          scope: string;
          source_entity_id: string | null;
          source_entity_type: string | null;
          thread_id: string | null;
          updated_at: string;
        };
        Insert: {
          content: string;
          created_at?: string;
          id?: string;
          kind: string;
          metadata?: Json;
          owner_id: string;
          project_id: string;
          scope: string;
          source_entity_id?: string | null;
          source_entity_type?: string | null;
          thread_id?: string | null;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['project_memories']['Insert']>;
      };
      project_overviews: {
        Row: {
          active_tasks: string[];
          created_at: string;
          current_status: string;
          key_risks: string[];
          next_milestones: string[];
          open_questions: string[];
          owner_id: string;
          project_id: string;
          recent_decisions: string[];
          updated_at: string;
          vision: string;
        };
        Insert: {
          active_tasks?: string[];
          created_at?: string;
          current_status?: string;
          key_risks?: string[];
          next_milestones?: string[];
          open_questions?: string[];
          owner_id: string;
          project_id: string;
          recent_decisions?: string[];
          updated_at?: string;
          vision?: string;
        };
        Update: Partial<Database['public']['Tables']['project_overviews']['Insert']>;
      };
      profiles: {
        Row: {
          active_theme: string;
          avatar_seed: string | null;
          created_at: string;
          current_streak: number;
          display_name: string | null;
          email: string | null;
          id: string;
          longest_streak: number;
          points_balance: number;
          updated_at: string;
          username: string | null;
        };
        Insert: {
          active_theme?: string;
          avatar_seed?: string | null;
          created_at?: string;
          current_streak?: number;
          display_name?: string | null;
          email?: string | null;
          id: string;
          longest_streak?: number;
          points_balance?: number;
          updated_at?: string;
          username?: string | null;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
      };
      shared_items: {
        Row: {
          created_at: string;
          id: string;
          item_id: string | null;
          item_type: string;
          owner_id: string;
          recipient_id: string | null;
          status: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          item_id?: string | null;
          item_type: string;
          owner_id: string;
          recipient_id?: string | null;
          status?: string;
        };
        Update: Partial<Database['public']['Tables']['shared_items']['Insert']>;
      };
      tasks: {
        Row: {
          completed_at: string | null;
          created_at: string;
          description: string | null;
          due_date: string | null;
          folder_id: string;
          id: string;
          owner_id: string;
          points_awarded: boolean;
          priority: 'low' | 'medium' | 'high';
          project_id: string;
          status: 'open' | 'in_progress' | 'done';
          title: string;
          updated_at: string;
        };
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          description?: string | null;
          due_date?: string | null;
          folder_id: string;
          id?: string;
          owner_id: string;
          points_awarded?: boolean;
          priority?: 'low' | 'medium' | 'high';
          project_id: string;
          status?: 'open' | 'in_progress' | 'done';
          title: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['tasks']['Insert']>;
      };
      workspaces: {
        Row: {
          created_at: string;
          id: string;
          is_default: boolean;
          owner_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          is_default?: boolean;
          owner_id: string;
          title: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['workspaces']['Insert']>;
      };
    };
  };
}
