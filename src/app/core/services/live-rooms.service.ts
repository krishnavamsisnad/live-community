import { Injectable, inject, signal } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { Database, LiveRoom, ParticipantRole, RoomParticipant, RoomStatus } from '../models';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

type LiveRoomRow = Database['public']['Tables']['live_rooms']['Row'];
type ParticipantRow = Database['public']['Tables']['room_participants']['Row'];
type ProfileSummary = Pick<
  Database['public']['Tables']['profiles']['Row'],
  'id' | 'display_name' | 'username' | 'avatar_url'
>;

export interface CreateRoomPayload {
  title: string;
  category: string;
  description: string;
  maxParticipants: number;
  isSubscriberOnly: boolean;
  status?: 'live' | 'scheduled';
  scheduledFor?: string | null;
}

@Injectable({ providedIn: 'root' })
export class LiveRoomsService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);

  readonly rooms = signal<LiveRoom[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private roomsChannel: RealtimeChannel | null = null;
  private detailChannel: RealtimeChannel | null = null;
  private profileCache = new Map<string, ProfileSummary>();

  async fetchRooms(includeEnded = false): Promise<LiveRoom[]> {
    this.loading.set(true);
    this.error.set(null);

    try {
      let query = this.supabase.client
        .from('live_rooms')
        .select('*')
        .order('status', { ascending: true })
        .order('created_at', { ascending: false });

      if (!includeEnded) {
        query = query.in('status', ['live', 'scheduled']);
      }

      const { data: roomRows, error: roomErr } = await query;
      if (roomErr) {
        this.error.set(roomErr.message);
        return [];
      }

      const rows = roomRows ?? [];
      if (rows.length === 0) {
        this.rooms.set([]);
        return [];
      }

      const hostIds = Array.from(new Set(rows.map((r) => r.host_id)));
      const roomIds = rows.map((r) => r.id);

      const [profilesMap, participantCounts] = await Promise.all([
        this.loadProfilesByIds(hostIds),
        this.fetchActiveParticipantCounts(roomIds),
      ]);

      const mapped = rows.map((row) =>
        this.mapRoomRow(row, profilesMap.get(row.host_id), participantCounts.get(row.id) ?? 0),
      );
      this.rooms.set(mapped);
      return mapped;
    } finally {
      this.loading.set(false);
    }
  }

  async fetchRoomById(roomId: string): Promise<{ room: LiveRoom | null; error: string | null }> {
    const { data, error } = await this.supabase.client
      .from('live_rooms')
      .select('*')
      .eq('id', roomId)
      .maybeSingle();

    if (error) {
      return { room: null, error: error.message };
    }
    if (!data) {
      return { room: null, error: 'Live room was not found or is no longer available.' };
    }

    const [profilesMap, counts] = await Promise.all([
      this.loadProfilesByIds([data.host_id]),
      this.fetchActiveParticipantCounts([data.id]),
    ]);

    return {
      room: this.mapRoomRow(data, profilesMap.get(data.host_id), counts.get(data.id) ?? 0),
      error: null,
    };
  }

  async createRoom(payload: CreateRoomPayload): Promise<{ room: LiveRoom | null; error: string | null }> {
    const user = this.auth.user();
    if (!user) {
      return { room: null, error: 'Authentication required to create a room.' };
    }

    const cleanTitle = payload.title.trim();
    const slug = cleanTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const livekitRoomName = `lc-${slug || 'room'}-${crypto.randomUUID().slice(0, 8)}`;
    const status: RoomStatus = payload.status ?? 'live';

    const { data, error } = await this.supabase.client
      .from('live_rooms')
      .insert({
        title: cleanTitle,
        category: payload.category,
        description: payload.description.trim(),
        host_id: user.id,
        status,
        max_participants: payload.maxParticipants,
        is_subscriber_only: payload.isSubscriberOnly,
        livekit_room_name: livekitRoomName,
        scheduled_for: payload.scheduledFor ?? null,
        started_at: status === 'live' ? new Date().toISOString() : null,
      })
      .select('*')
      .single();

    if (error || !data) {
      return { room: null, error: error?.message ?? 'Failed to create room.' };
    }

    const profilesMap = await this.loadProfilesByIds([user.id]);
    const room = this.mapRoomRow(data, profilesMap.get(user.id), 1);
    this.rooms.update((list) => [room, ...list]);
    return { room, error: null };
  }

  async joinRoom(roomId: string, isHost: boolean): Promise<{ error: string | null }> {
    const user = this.auth.user();
    if (!user) {
      return { error: 'You must be signed in to join a room.' };
    }

    const { error } = await this.supabase.client.from('room_participants').upsert(
      {
        room_id: roomId,
        user_id: user.id,
        role: isHost ? 'host' : 'listener',
        is_muted: !isHost,
        is_camera_on: isHost,
        joined_at: new Date().toISOString(),
        left_at: null,
      },
      { onConflict: 'room_id,user_id' },
    );

    return { error: error ? error.message : null };
  }

  async leaveRoom(roomId: string): Promise<void> {
    const user = this.auth.user();
    if (!user) return;

    await this.supabase.client
      .from('room_participants')
      .update({
        left_at: new Date().toISOString(),
        is_muted: true,
        is_camera_on: false,
      })
      .eq('room_id', roomId)
      .eq('user_id', user.id);
  }

  async updateMyMediaState(
    roomId: string,
    state: { isMuted?: boolean; isCameraOn?: boolean },
  ): Promise<{ error: string | null }> {
    const user = this.auth.user();
    if (!user) return { error: 'Not authenticated' };

    const updatePayload: Database['public']['Tables']['room_participants']['Update'] = {};
    if (state.isMuted !== undefined) updatePayload.is_muted = state.isMuted;
    if (state.isCameraOn !== undefined) updatePayload.is_camera_on = state.isCameraOn;

    const { error } = await this.supabase.client
      .from('room_participants')
      .update(updatePayload)
      .eq('room_id', roomId)
      .eq('user_id', user.id);

    return { error: error ? error.message : null };
  }

  async updateParticipantRole(
    roomId: string,
    userId: string,
    role: ParticipantRole,
  ): Promise<{ error: string | null }> {
    const { error } = await this.supabase.client
      .from('room_participants')
      .update({ role })
      .eq('room_id', roomId)
      .eq('user_id', userId);

    return { error: error ? error.message : null };
  }

  async endRoom(roomId: string): Promise<{ error: string | null }> {
    const { error } = await this.supabase.client
      .from('live_rooms')
      .update({
        status: 'ended',
        ended_at: new Date().toISOString(),
      })
      .eq('id', roomId);

    return { error: error ? error.message : null };
  }

  async fetchRoomParticipants(roomId: string): Promise<RoomParticipant[]> {
    const { data, error } = await this.supabase.client
      .from('room_participants')
      .select('*')
      .eq('room_id', roomId)
      .is('left_at', null)
      .order('joined_at', { ascending: true });

    if (error || !data) return [];

    const profilesMap = await this.loadProfilesByIds(data.map((p) => p.user_id));
    return data.map((row) => this.mapParticipantRow(row, profilesMap.get(row.user_id)));
  }

  async submitReport(payload: {
    targetType: 'room' | 'user' | 'message';
    targetId: string;
    targetLabel: string;
    reason: string;
    details?: string;
  }): Promise<{ error: string | null }> {
    const user = this.auth.user();
    if (!user) return { error: 'Sign in required to submit a report.' };

    const { error } = await this.supabase.client.from('reports').insert({
      reporter_id: user.id,
      target_type: payload.targetType,
      target_id: payload.targetId,
      target_label: payload.targetLabel,
      reason: payload.reason,
      details: payload.details ?? '',
    });

    return { error: error ? error.message : null };
  }

  subscribeToRoomDirectory(): void {
    this.unsubscribeFromRoomDirectory();

    this.roomsChannel = this.supabase.client
      .channel('live-rooms-directory')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_rooms' },
        () => {
          void this.fetchRooms();
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'room_participants' },
        () => {
          void this.fetchRooms();
        },
      )
      .subscribe();
  }

  unsubscribeFromRoomDirectory(): void {
    if (this.roomsChannel) {
      void this.supabase.client.removeChannel(this.roomsChannel);
      this.roomsChannel = null;
    }
  }

  subscribeToRoomParticipants(roomId: string, onChange: () => void): void {
    this.unsubscribeFromRoomParticipants();

    this.detailChannel = this.supabase.client
      .channel(`room-participants-${roomId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'room_participants',
          filter: `room_id=eq.${roomId}`,
        },
        () => onChange(),
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'live_rooms',
          filter: `id=eq.${roomId}`,
        },
        () => onChange(),
      )
      .subscribe();
  }

  unsubscribeFromRoomParticipants(): void {
    if (this.detailChannel) {
      void this.supabase.client.removeChannel(this.detailChannel);
      this.detailChannel = null;
    }
  }

  async loadProfilesByIds(ids: string[]): Promise<Map<string, ProfileSummary>> {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    const missing = unique.filter((id) => !this.profileCache.has(id));

    if (missing.length > 0) {
      const { data } = await this.supabase.client
        .from('profiles')
        .select('id, display_name, username, avatar_url')
        .in('id', missing);

      for (const row of data ?? []) {
        this.profileCache.set(row.id, row);
      }
    }

    const result = new Map<string, ProfileSummary>();
    for (const id of unique) {
      const cached = this.profileCache.get(id);
      if (cached) result.set(id, cached);
    }
    return result;
  }

  private async fetchActiveParticipantCounts(roomIds: string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (roomIds.length === 0) return counts;

    const { data } = await this.supabase.client
      .from('room_participants')
      .select('room_id')
      .in('room_id', roomIds)
      .is('left_at', null);

    for (const row of data ?? []) {
      counts.set(row.room_id, (counts.get(row.room_id) ?? 0) + 1);
    }
    return counts;
  }

  private mapRoomRow(
    row: LiveRoomRow,
    host?: ProfileSummary,
    participantCount = 0,
  ): LiveRoom {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      category: row.category,
      hostId: row.host_id,
      hostName: host?.display_name || host?.username || 'Community Host',
      hostAvatar: host?.avatar_url ?? undefined,
      status: row.status,
      participantCount,
      maxParticipants: row.max_participants,
      isSubscriberOnly: row.is_subscriber_only,
      thumbnailUrl: row.thumbnail_url ?? undefined,
      scheduledFor: row.scheduled_for
        ? new Date(row.scheduled_for).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : undefined,
      startedAt: row.started_at ?? undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapParticipantRow(row: ParticipantRow, profile?: ProfileSummary): RoomParticipant {
    return {
      id: row.id,
      roomId: row.room_id,
      userId: row.user_id,
      displayName: profile?.display_name || profile?.username || 'Member',
      username: profile?.username || 'member',
      avatarUrl: profile?.avatar_url ?? undefined,
      role: row.role,
      isMuted: row.is_muted,
      isCameraOn: row.is_camera_on,
      joinedAt: row.joined_at,
    };
  }
}
