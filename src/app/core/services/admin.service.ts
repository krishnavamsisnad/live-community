import { Injectable, inject, signal } from '@angular/core';
import { Database, LiveRoom, ModerationReport, ReportStatus, UserProfile } from '../models';
import { LiveRoomsService } from './live-rooms.service';
import { SupabaseService } from './supabase.service';

type SubscriptionRow = Database['public']['Tables']['subscriptions']['Row'];

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly supabase = inject(SupabaseService);
  private readonly roomsService = inject(LiveRoomsService);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly users = signal<UserProfile[]>([]);
  readonly rooms = signal<LiveRoom[]>([]);
  readonly reports = signal<ModerationReport[]>([]);
  readonly subscriptions = signal<SubscriptionRow[]>([]);

  async loadAll(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);

    try {
      const [usersRes, roomsList, reportsRes, subsRes] = await Promise.all([
        this.supabase.client
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        this.roomsService.fetchRooms(true),
        this.supabase.client
          .from('reports')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        this.supabase.client
          .from('subscriptions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
      ]);

      if (usersRes.error) this.error.set(usersRes.error.message);
      if (reportsRes.error) this.error.set(reportsRes.error.message);

      this.users.set(
        (usersRes.data ?? []).map((row) => ({
          id: row.id,
          email: row.email,
          username: row.username,
          displayName: row.display_name,
          avatarUrl: row.avatar_url ?? undefined,
          bio: row.bio,
          role: row.role,
          isVerified: row.is_verified,
          isSuspended: row.is_suspended,
          isOnline: row.is_online,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        })),
      );

      this.rooms.set(roomsList);

      const reporterProfiles = await this.roomsService.loadProfilesByIds(
        (reportsRes.data ?? []).map((r) => r.reporter_id),
      );
      this.reports.set(
        (reportsRes.data ?? []).map((r) => ({
          id: r.id,
          reporterId: r.reporter_id,
          reporterName: reporterProfiles.get(r.reporter_id)?.display_name || 'Member',
          targetType: r.target_type,
          targetId: r.target_id,
          targetLabel: r.target_label,
          reason: r.reason,
          details: r.details,
          status: r.status,
          createdAt: r.created_at,
        })),
      );

      this.subscriptions.set(subsRes.data ?? []);
    } finally {
      this.loading.set(false);
    }
  }

  async toggleSuspension(user: UserProfile): Promise<{ error: string | null }> {
    const nextState = !user.isSuspended;
    const { error } = await this.supabase.client
      .from('profiles')
      .update({ is_suspended: nextState })
      .eq('id', user.id);

    if (error) return { error: error.message };

    this.users.update((list) =>
      list.map((u) => (u.id === user.id ? { ...u, isSuspended: nextState } : u)),
    );
    return { error: null };
  }

  async updateReportStatus(
    reportId: string,
    status: ReportStatus,
  ): Promise<{ error: string | null }> {
    const { error } = await this.supabase.client
      .from('reports')
      .update({
        status,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', reportId);

    if (error) return { error: error.message };

    this.reports.update((list) =>
      list.map((r) => (r.id === reportId ? { ...r, status } : r)),
    );
    return { error: null };
  }

  async endLiveRoom(roomId: string): Promise<{ error: string | null }> {
    const { error } = await this.roomsService.endRoom(roomId);
    if (error) return { error };

    this.rooms.update((list) =>
      list.map((r) => (r.id === roomId ? { ...r, status: 'ended' } : r)),
    );
    return { error: null };
  }
}
