import { Injectable, inject, signal } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { ChatMessage, ChatThread, Database } from '../models';
import { AuthService } from './auth.service';
import { LiveRoomsService } from './live-rooms.service';
import { SupabaseService } from './supabase.service';

type MessageRow = Database['public']['Tables']['chat_messages']['Row'];

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);
  private readonly roomsService = inject(LiveRoomsService);

  readonly threads = signal<ChatThread[]>([]);
  readonly directMessages = signal<ChatMessage[]>([]);
  readonly roomMessages = signal<ChatMessage[]>([]);
  readonly onlineUserIds = signal<Set<string>>(new Set());
  readonly loadingThreads = signal(false);
  readonly loadingMessages = signal(false);
  readonly error = signal<string | null>(null);

  private presenceChannel: RealtimeChannel | null = null;
  private directChannel: RealtimeChannel | null = null;
  private roomChatChannel: RealtimeChannel | null = null;

  async loadDirectThreads(): Promise<void> {
    const me = this.auth.user();
    if (!me) return;

    this.loadingThreads.set(true);
    this.error.set(null);

    try {
      const { data: members, error: membersErr } = await this.supabase.client
        .from('profiles')
        .select('id, display_name, username, avatar_url, is_online, last_seen_at')
        .neq('id', me.id)
        .eq('is_suspended', false)
        .order('is_online', { ascending: false })
        .order('last_seen_at', { ascending: false })
        .limit(40);

      if (membersErr) {
        this.error.set(membersErr.message);
        return;
      }

      const { data: recentDirect } = await this.supabase.client
        .from('chat_messages')
        .select('*')
        .eq('channel_type', 'direct')
        .or(`sender_id.eq.${me.id},recipient_id.eq.${me.id}`)
        .order('created_at', { ascending: false })
        .limit(100);

      const latestByPeer = new Map<string, MessageRow>();
      for (const msg of recentDirect ?? []) {
        const peerId = msg.sender_id === me.id ? msg.recipient_id : msg.sender_id;
        if (peerId && !latestByPeer.has(peerId)) {
          latestByPeer.set(peerId, msg);
        }
      }

      const onlineSet = this.onlineUserIds();
      const threadList: ChatThread[] = (members ?? []).map((member) => {
        const last = latestByPeer.get(member.id);
        return {
          id: member.id,
          participantId: member.id,
          participantName: member.display_name || member.username,
          participantUsername: member.username,
          participantAvatar: member.avatar_url ?? undefined,
          isOnline: onlineSet.has(member.id) || member.is_online,
          lastMessage: last?.content ?? 'Start a direct conversation',
          lastMessageAt: last ? this.formatTime(last.created_at) : '',
          unreadCount: 0,
        };
      });

      this.threads.set(threadList);
    } finally {
      this.loadingThreads.set(false);
    }
  }

  async loadDirectMessages(peerId: string): Promise<void> {
    const me = this.auth.user();
    if (!me || !peerId) return;

    this.loadingMessages.set(true);
    try {
      const { data, error } = await this.supabase.client
        .from('chat_messages')
        .select('*')
        .eq('channel_type', 'direct')
        .or(
          `and(sender_id.eq.${me.id},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${me.id})`,
        )
        .order('created_at', { ascending: true })
        .limit(150);

      if (error) {
        this.error.set(error.message);
        return;
      }

      const rows = data ?? [];
      const profiles = await this.roomsService.loadProfilesByIds([me.id, peerId]);
      this.directMessages.set(
        rows.map((row) => this.mapMessageRow(row, profiles.get(row.sender_id)?.display_name)),
      );
    } finally {
      this.loadingMessages.set(false);
    }
  }

  async sendDirectMessage(recipientId: string, content: string): Promise<{ error: string | null }> {
    const me = this.auth.user();
    if (!me) return { error: 'You must be signed in.' };

    const clean = content.trim();
    if (!clean) return { error: null };

    const { data, error } = await this.supabase.client
      .from('chat_messages')
      .insert({
        channel_type: 'direct',
        sender_id: me.id,
        recipient_id: recipientId,
        content: clean,
      })
      .select('*')
      .single();

    if (error || !data) {
      return { error: error?.message ?? 'Message could not be sent.' };
    }

    this.appendDirectMessageIfMissing(data, this.auth.displayName());
    this.updateThreadPreview(recipientId, data);
    return { error: null };
  }

  async loadRoomMessages(roomId: string): Promise<void> {
    const { data, error } = await this.supabase.client
      .from('chat_messages')
      .select('*')
      .eq('channel_type', 'room')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true })
      .limit(150);

    if (error) {
      this.error.set(error.message);
      return;
    }

    const rows = data ?? [];
    const profiles = await this.roomsService.loadProfilesByIds(rows.map((r) => r.sender_id));
    this.roomMessages.set(
      rows.map((row) => this.mapMessageRow(row, profiles.get(row.sender_id)?.display_name)),
    );
  }

  async sendRoomMessage(roomId: string, content: string): Promise<{ error: string | null }> {
    const me = this.auth.user();
    if (!me) return { error: 'You must be signed in.' };

    const clean = content.trim();
    if (!clean) return { error: null };

    const { data, error } = await this.supabase.client
      .from('chat_messages')
      .insert({
        channel_type: 'room',
        room_id: roomId,
        sender_id: me.id,
        content: clean,
      })
      .select('*')
      .single();

    if (error || !data) {
      return { error: error?.message ?? 'Could not send message.' };
    }

    this.appendRoomMessageIfMissing(data, this.auth.displayName());
    return { error: null };
  }

  subscribeToRoomChat(roomId: string): void {
    this.unsubscribeFromRoomChat();

    this.roomChatChannel = this.supabase.client
      .channel(`room-chat-${roomId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          const row = payload.new as MessageRow;
          void this.handleIncomingRoomMessage(row);
        },
      )
      .subscribe();
  }

  unsubscribeFromRoomChat(): void {
    if (this.roomChatChannel) {
      void this.supabase.client.removeChannel(this.roomChatChannel);
      this.roomChatChannel = null;
    }
  }

  subscribeToDirectChat(getActivePeerId: () => string | null): void {
    this.unsubscribeFromDirectChat();
    const me = this.auth.user();
    if (!me) return;

    this.directChannel = this.supabase.client
      .channel(`direct-chat-${me.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
        },
        (payload) => {
          const row = payload.new as MessageRow;
          if (row.channel_type !== 'direct') return;
          if (row.sender_id !== me.id && row.recipient_id !== me.id) return;

          const peerId = row.sender_id === me.id ? row.recipient_id : row.sender_id;
          if (!peerId) return;

          this.updateThreadPreview(peerId, row, peerId !== getActivePeerId());
          if (peerId === getActivePeerId()) {
            void this.handleIncomingDirectMessage(row);
          }
        },
      )
      .subscribe();

    this.presenceChannel = this.supabase.client.channel('community-online-presence', {
      config: { presence: { key: me.id } },
    });

    this.presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = this.presenceChannel?.presenceState() ?? {};
        const online = new Set(Object.keys(state));
        this.onlineUserIds.set(online);
        this.threads.update((list) =>
          list.map((t) => ({ ...t, isOnline: online.has(t.participantId) })),
        );
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await this.presenceChannel?.track({ user_id: me.id, online_at: new Date().toISOString() });
          await this.supabase.client
            .from('profiles')
            .update({ is_online: true, last_seen_at: new Date().toISOString() })
            .eq('id', me.id);
        }
      });
  }

  unsubscribeFromDirectChat(): void {
    const me = this.auth.user();
    if (this.directChannel) {
      void this.supabase.client.removeChannel(this.directChannel);
      this.directChannel = null;
    }
    if (this.presenceChannel) {
      void this.supabase.client.removeChannel(this.presenceChannel);
      this.presenceChannel = null;
      if (me) {
        void this.supabase.client
          .from('profiles')
          .update({ is_online: false, last_seen_at: new Date().toISOString() })
          .eq('id', me.id);
      }
    }
  }

  private async handleIncomingRoomMessage(row: MessageRow): Promise<void> {
    const profiles = await this.roomsService.loadProfilesByIds([row.sender_id]);
    const name = profiles.get(row.sender_id)?.display_name || 'Member';
    this.appendRoomMessageIfMissing(row, name);
  }

  private async handleIncomingDirectMessage(row: MessageRow): Promise<void> {
    const profiles = await this.roomsService.loadProfilesByIds([row.sender_id]);
    const name = profiles.get(row.sender_id)?.display_name || 'Member';
    this.appendDirectMessageIfMissing(row, name);
  }

  private appendRoomMessageIfMissing(row: MessageRow, senderName: string): void {
    this.roomMessages.update((list) => {
      if (list.some((m) => m.id === row.id)) return list;
      return [...list, this.mapMessageRow(row, senderName)];
    });
  }

  private appendDirectMessageIfMissing(row: MessageRow, senderName: string): void {
    this.directMessages.update((list) => {
      if (list.some((m) => m.id === row.id)) return list;
      return [...list, this.mapMessageRow(row, senderName)];
    });
  }

  private updateThreadPreview(peerId: string, row: MessageRow, incrementUnread = false): void {
    this.threads.update((list) =>
      list.map((t) =>
        t.participantId === peerId
          ? {
              ...t,
              lastMessage: row.content,
              lastMessageAt: this.formatTime(row.created_at),
              unreadCount: incrementUnread ? t.unreadCount + 1 : t.unreadCount,
            }
          : t,
      ),
    );
  }

  private mapMessageRow(row: MessageRow, senderName?: string): ChatMessage {
    return {
      id: row.id,
      channelType: row.channel_type,
      roomId: row.room_id ?? undefined,
      senderId: row.sender_id,
      senderName: senderName || 'Member',
      recipientId: row.recipient_id ?? undefined,
      content: row.content,
      createdAt: this.formatTime(row.created_at),
    };
  }

  private formatTime(iso: string): string {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}
