import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { LiveRoomsService } from './live-rooms.service';
import { SupabaseService } from './supabase.service';
import { LiveRoom } from '../models';

export interface DashboardDiscussion {
  roomId: string;
  roomTitle: string;
  category: string;
  messageCount: number;
  lastActivityLabel: string;
}

export interface DashboardActivityItem {
  id: string;
  icon: string;
  text: string;
  timeLabel: string;
}

export interface MembershipSummary {
  label: string;
  badgeText: string;
  badgeSeverity: 'success' | 'info' | 'warn' | 'secondary';
  detail: string;
  progressPercent: number;
}

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly supabase = inject(SupabaseService);
  private readonly auth = inject(AuthService);
  private readonly roomsService = inject(LiveRoomsService);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly activeRooms = signal<LiveRoom[]>([]);
  readonly upcomingEvents = signal<LiveRoom[]>([]);
  readonly onlineCount = signal(0);
  readonly discussions = signal<DashboardDiscussion[]>([]);
  readonly recentActivity = signal<DashboardActivityItem[]>([]);
  readonly membership = signal<MembershipSummary>({
    label: 'Free Preview',
    badgeText: 'Trial Ready',
    badgeSeverity: 'info',
    detail: 'Start your 30-minute trial or pick a plan',
    progressPercent: 100,
  });

  async loadDashboard(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const allRooms = await this.roomsService.fetchRooms(false);
      if (this.roomsService.error()) {
        this.error.set(this.roomsService.error());
      }

      const live = allRooms.filter((r) => r.status === 'live');
      const scheduled = allRooms.filter((r) => r.status === 'scheduled');
      this.activeRooms.set(live);
      this.upcomingEvents.set(scheduled);

      await Promise.all([
        this.loadOnlineMemberCount(),
        this.loadPopularDiscussions(live),
        this.loadRecentActivity(allRooms),
        this.loadMembershipSummary(),
      ]);
    } finally {
      this.loading.set(false);
    }
  }

  private async loadOnlineMemberCount(): Promise<void> {
    const { count } = await this.supabase.client
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('is_online', true);

    this.onlineCount.set(count ?? 0);
  }

  private async loadPopularDiscussions(liveRooms: LiveRoom[]): Promise<void> {
    if (liveRooms.length === 0) {
      this.discussions.set([]);
      return;
    }

    const roomIds = liveRooms.slice(0, 6).map((r) => r.id);
    const { data } = await this.supabase.client
      .from('chat_messages')
      .select('room_id, created_at')
      .eq('channel_type', 'room')
      .in('room_id', roomIds)
      .order('created_at', { ascending: false })
      .limit(100);

    const counts = new Map<string, { count: number; latest: string }>();
    for (const row of data ?? []) {
      if (!row.room_id) continue;
      const existing = counts.get(row.room_id);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(row.room_id, { count: 1, latest: row.created_at });
      }
    }

    const items: DashboardDiscussion[] = liveRooms
      .slice(0, 5)
      .map((room) => {
        const stats = counts.get(room.id);
        return {
          roomId: room.id,
          roomTitle: room.title,
          category: room.category,
          messageCount: stats?.count ?? 0,
          lastActivityLabel: stats
            ? new Date(stats.latest).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Open now',
        };
      })
      .sort((a, b) => b.messageCount - a.messageCount);

    this.discussions.set(items);
  }

  private async loadRecentActivity(rooms: LiveRoom[]): Promise<void> {
    const items: DashboardActivityItem[] = rooms.slice(0, 5).map((room) => ({
      id: room.id,
      icon: room.status === 'live' ? 'pi pi-video' : 'pi pi-calendar',
      text:
        room.status === 'live'
          ? `${room.hostName} is live in "${room.title}"`
          : `${room.hostName} scheduled "${room.title}"`,
      timeLabel: new Date(room.createdAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    }));
    this.recentActivity.set(items);
  }

  private async loadMembershipSummary(): Promise<void> {
    const user = this.auth.user();
    if (!user) return;

    const { data: activeSub } = await this.supabase.client
      .from('subscriptions')
      .select('plan_name, status, expires_at')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .gt('expires_at', new Date().toISOString())
      .order('expires_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (activeSub && activeSub.expires_at) {
      this.membership.set({
        label: activeSub.plan_name,
        badgeText: 'Active Plan',
        badgeSeverity: 'success',
        detail: `Renews / expires ${new Date(activeSub.expires_at).toLocaleDateString()}`,
        progressPercent: 100,
      });
      return;
    }

    const { data: trial } = await this.supabase.client
      .from('user_trials')
      .select('started_at, expires_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!trial) {
      this.membership.set({
        label: '30-Min Trial Available',
        badgeText: 'Not Started',
        badgeSeverity: 'info',
        detail: 'Visit Subscriptions to activate your 30-min trial',
        progressPercent: 100,
      });
      return;
    }

    const remainingMs = new Date(trial.expires_at).getTime() - Date.now();
    if (remainingMs <= 0) {
      this.membership.set({
        label: 'Trial Ended',
        badgeText: 'Expired',
        badgeSeverity: 'warn',
        detail: 'Subscribe to unlock subscriber-only live rooms',
        progressPercent: 0,
      });
      return;
    }

    const remainingMinutes = Math.ceil(remainingMs / 60000);
    const pct = Math.max(0, Math.min(100, Math.round((remainingMs / (30 * 60 * 1000)) * 100)));
    this.membership.set({
      label: `${remainingMinutes}m Remaining`,
      badgeText: 'Trial Active',
      badgeSeverity: 'info',
      detail: 'Server-verified 30-minute introductory access',
      progressPercent: pct,
    });
  }
}
