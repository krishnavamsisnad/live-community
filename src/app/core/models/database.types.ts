import { UserRole } from './auth.model';
import { ChatChannelType } from './chat.model';
import { ReportStatus, ReportTargetType } from './report.model';
import { ParticipantRole, RoomStatus } from './room.model';
import { SubscriptionPlanId } from './subscription.model';

export type DbSubscriptionStatus = 'pending' | 'active' | 'expired' | 'cancelled' | 'failed';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          username: string;
          display_name: string;
          avatar_url: string | null;
          bio: string;
          role: UserRole;
          is_verified: boolean;
          is_suspended: boolean;
          is_online: boolean;
          last_seen_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          username: string;
          display_name: string;
          avatar_url?: string | null;
          bio?: string;
          role?: UserRole;
          is_verified?: boolean;
          is_suspended?: boolean;
          is_online?: boolean;
          last_seen_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          username?: string;
          display_name?: string;
          avatar_url?: string | null;
          bio?: string;
          role?: UserRole;
          is_verified?: boolean;
          is_suspended?: boolean;
          is_online?: boolean;
          last_seen_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      live_rooms: {
        Row: {
          id: string;
          title: string;
          description: string;
          category: string;
          host_id: string;
          status: RoomStatus;
          max_participants: number;
          is_subscriber_only: boolean;
          livekit_room_name: string;
          thumbnail_url: string | null;
          scheduled_for: string | null;
          started_at: string | null;
          ended_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string;
          category: string;
          host_id: string;
          status?: RoomStatus;
          max_participants?: number;
          is_subscriber_only?: boolean;
          livekit_room_name: string;
          thumbnail_url?: string | null;
          scheduled_for?: string | null;
          started_at?: string | null;
          ended_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string;
          category?: string;
          host_id?: string;
          status?: RoomStatus;
          max_participants?: number;
          is_subscriber_only?: boolean;
          livekit_room_name?: string;
          thumbnail_url?: string | null;
          scheduled_for?: string | null;
          started_at?: string | null;
          ended_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'live_rooms_host_id_fkey';
            columns: ['host_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      room_participants: {
        Row: {
          id: string;
          room_id: string;
          user_id: string;
          role: ParticipantRole;
          is_muted: boolean;
          is_camera_on: boolean;
          joined_at: string;
          left_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          room_id: string;
          user_id: string;
          role?: ParticipantRole;
          is_muted?: boolean;
          is_camera_on?: boolean;
          joined_at?: string;
          left_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          room_id?: string;
          user_id?: string;
          role?: ParticipantRole;
          is_muted?: boolean;
          is_camera_on?: boolean;
          joined_at?: string;
          left_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'room_participants_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'live_rooms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'room_participants_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      chat_messages: {
        Row: {
          id: string;
          channel_type: ChatChannelType;
          room_id: string | null;
          sender_id: string;
          recipient_id: string | null;
          content: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          channel_type: ChatChannelType;
          room_id?: string | null;
          sender_id: string;
          recipient_id?: string | null;
          content: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          channel_type?: ChatChannelType;
          room_id?: string | null;
          sender_id?: string;
          recipient_id?: string | null;
          content?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'chat_messages_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'live_rooms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_messages_recipient_id_fkey';
            columns: ['recipient_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      subscriptions: {
        Row: {
          id: string;
          user_id: string;
          plan_id: SubscriptionPlanId;
          plan_name: string;
          amount_inr: number;
          status: DbSubscriptionStatus;
          razorpay_order_id: string | null;
          razorpay_payment_id: string | null;
          razorpay_signature: string | null;
          starts_at: string | null;
          expires_at: string | null;
          auto_renew: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          plan_id: SubscriptionPlanId;
          plan_name: string;
          amount_inr: number;
          status?: DbSubscriptionStatus;
          razorpay_order_id?: string | null;
          razorpay_payment_id?: string | null;
          razorpay_signature?: string | null;
          starts_at?: string | null;
          expires_at?: string | null;
          auto_renew?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          plan_id?: SubscriptionPlanId;
          plan_name?: string;
          amount_inr?: number;
          status?: DbSubscriptionStatus;
          razorpay_order_id?: string | null;
          razorpay_payment_id?: string | null;
          razorpay_signature?: string | null;
          starts_at?: string | null;
          expires_at?: string | null;
          auto_renew?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_trials: {
        Row: {
          id: string;
          user_id: string;
          started_at: string;
          expires_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          started_at?: string;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          started_at?: string;
          expires_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_trials_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      reports: {
        Row: {
          id: string;
          reporter_id: string;
          target_type: ReportTargetType;
          target_id: string;
          target_label: string;
          reason: string;
          details: string;
          status: ReportStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          target_type: ReportTargetType;
          target_id: string;
          target_label: string;
          reason: string;
          details?: string;
          status?: ReportStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          reporter_id?: string;
          target_type?: ReportTargetType;
          target_id?: string;
          target_label?: string;
          reason?: string;
          details?: string;
          status?: ReportStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      start_or_get_user_trial: {
        Args: Record<string, never>;
        Returns: Database['public']['Tables']['user_trials']['Row'];
      };
      has_active_access: {
        Args: { uid?: string };
        Returns: boolean;
      };
      is_admin: {
        Args: { uid?: string };
        Returns: boolean;
      };
      is_moderator_or_admin: {
        Args: { uid?: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
  };
}
