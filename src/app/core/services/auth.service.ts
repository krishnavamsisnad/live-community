import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { Database, UserProfile } from '../models';
import { SupabaseService } from './supabase.service';

export interface SignUpPayload {
  email: string;
  password: string;
  displayName: string;
  username: string;
}

export interface ProfileUpdatePayload {
  displayName: string;
  username: string;
  bio: string;
}

type ProfileRow = Database['public']['Tables']['profiles']['Row'];

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);

  readonly session = signal<Session | null>(null);
  readonly user = signal<User | null>(null);
  readonly profile = signal<UserProfile | null>(null);
  readonly initialized = signal(false);
  readonly loading = signal(false);

  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly isEmailVerified = computed(() => Boolean(this.user()?.email_confirmed_at));
  readonly isAdmin = computed(() => this.profile()?.role === 'admin');

  readonly displayName = computed(
    () =>
      this.profile()?.displayName ||
      (this.user()?.user_metadata?.['display_name'] as string | undefined) ||
      this.user()?.email?.split('@')[0] ||
      'Member',
  );

  readonly initials = computed(() => {
    const name = this.displayName().trim();
    const parts = name.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  });

  private initPromise: Promise<void> | null = null;
  private authListenerRegistered = false;

  initialize(): Promise<void> {
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this.bootstrapSession();
    return this.initPromise;
  }

  private async bootstrapSession(): Promise<void> {
    try {
      const { data, error } = await this.supabase.auth.getSession();
      if (!error) {
        await this.applySession(data.session);
      }
    } finally {
      this.registerAuthListener();
      this.initialized.set(true);
    }
  }

  private registerAuthListener(): void {
    if (this.authListenerRegistered) return;
    this.authListenerRegistered = true;

    this.supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      void this.handleAuthEvent(event, session);
    });
  }

  private async handleAuthEvent(event: AuthChangeEvent, session: Session | null): Promise<void> {
    await this.applySession(session);

    if (event === 'PASSWORD_RECOVERY') {
      await this.router.navigate(['/reset-password']);
    } else if (event === 'SIGNED_OUT') {
      await this.router.navigate(['/login']);
    }
  }

  private async applySession(session: Session | null): Promise<void> {
    this.session.set(session);
    const authUser = session?.user ?? null;
    this.user.set(authUser);

    if (!authUser) {
      this.profile.set(null);
      return;
    }

    await this.loadProfile(authUser);
  }

  async loadProfile(authUser: User): Promise<UserProfile> {
    const fallback = this.mapAuthUserToProfile(authUser);

    const { data, error } = await this.supabase.client
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle<ProfileRow>();

    if (error || !data) {
      this.profile.set(fallback);
      return fallback;
    }

    const mapped: UserProfile = {
      id: data.id,
      email: data.email ?? authUser.email ?? '',
      username: data.username ?? fallback.username,
      displayName: data.display_name ?? fallback.displayName,
      avatarUrl: data.avatar_url ?? undefined,
      bio: data.bio ?? '',
      role: data.role ?? 'member',
      isVerified: data.is_verified ?? Boolean(authUser.email_confirmed_at),
      isSuspended: data.is_suspended ?? false,
      createdAt: data.created_at ?? authUser.created_at,
      updatedAt: data.updated_at ?? authUser.updated_at ?? authUser.created_at,
    };

    this.profile.set(mapped);
    return mapped;
  }

  private mapAuthUserToProfile(authUser: User): UserProfile {
    const meta = authUser.user_metadata ?? {};
    const emailPrefix = authUser.email?.split('@')[0] ?? 'member';

    return {
      id: authUser.id,
      email: authUser.email ?? '',
      username: (meta['username'] as string | undefined) || emailPrefix,
      displayName: (meta['display_name'] as string | undefined) || emailPrefix,
      avatarUrl: (meta['avatar_url'] as string | undefined) || undefined,
      bio: (meta['bio'] as string | undefined) || '',
      role: 'member',
      isVerified: Boolean(authUser.email_confirmed_at),
      isSuspended: false,
      createdAt: authUser.created_at,
      updatedAt: authUser.updated_at ?? authUser.created_at,
    };
  }

  async signIn(email: string, password: string): Promise<{ error: string | null }> {
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        return { error: error.message };
      }

      await this.applySession(data.session);
      return { error: null };
    } finally {
      this.loading.set(false);
    }
  }

  async signUp(
    payload: SignUpPayload,
  ): Promise<{ error: string | null; needsEmailVerification: boolean }> {
    this.loading.set(true);
    try {
      const redirectUrl = `${window.location.origin}/verify-email`;
      const { data, error } = await this.supabase.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
          emailRedirectTo: redirectUrl,
          data: {
            display_name: payload.displayName.trim(),
            username: payload.username.trim().toLowerCase(),
          },
        },
      });

      if (error) {
        return { error: error.message, needsEmailVerification: false };
      }

      if (data.session) {
        await this.applySession(data.session);
        return { error: null, needsEmailVerification: false };
      }

      return { error: null, needsEmailVerification: true };
    } finally {
      this.loading.set(false);
    }
  }

  async resendVerificationEmail(email: string): Promise<{ error: string | null }> {
    this.loading.set(true);
    try {
      const { error } = await this.supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/verify-email`,
        },
      });
      return { error: error ? error.message : null };
    } finally {
      this.loading.set(false);
    }
  }

  async sendPasswordReset(email: string): Promise<{ error: string | null }> {
    this.loading.set(true);
    try {
      const { error } = await this.supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      return { error: error ? error.message : null };
    } finally {
      this.loading.set(false);
    }
  }

  async updatePassword(newPassword: string): Promise<{ error: string | null }> {
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { error: error.message };
      }
      if (data.user) {
        this.user.set(data.user);
      }
      return { error: null };
    } finally {
      this.loading.set(false);
    }
  }

  async updateProfile(payload: ProfileUpdatePayload): Promise<{ error: string | null }> {
    const authUser = this.user();
    if (!authUser) {
      return { error: 'You must be signed in to update your profile.' };
    }

    this.loading.set(true);
    try {
      const cleanDisplayName = payload.displayName.trim();
      const cleanUsername = payload.username.trim().toLowerCase();
      const cleanBio = payload.bio.trim();

      const { data: updatedAuth, error: authError } = await this.supabase.auth.updateUser({
        data: {
          display_name: cleanDisplayName,
          username: cleanUsername,
          bio: cleanBio,
        },
      });

      if (authError) {
        return { error: authError.message };
      }

      if (updatedAuth.user) {
        this.user.set(updatedAuth.user);
      }

      const { error: dbError } = await this.supabase.client
        .from('profiles')
        .update({
          display_name: cleanDisplayName,
          username: cleanUsername,
          bio: cleanBio,
          updated_at: new Date().toISOString(),
        })
        .eq('id', authUser.id);

      // If the profiles table is not yet created (Phase 3), keep Auth metadata synced without blocking.
      if (dbError && !this.isMissingProfilesTableError(dbError.code, dbError.message)) {
        return { error: dbError.message };
      }

      if (updatedAuth.user) {
        await this.loadProfile(updatedAuth.user);
      }
      return { error: null };
    } finally {
      this.loading.set(false);
    }
  }

  async refreshUser(): Promise<void> {
    const { data } = await this.supabase.auth.getUser();
    if (data.user) {
      this.user.set(data.user);
      await this.loadProfile(data.user);
    }
  }

  async signOut(): Promise<void> {
    this.loading.set(true);
    try {
      await this.supabase.auth.signOut();
      this.session.set(null);
      this.user.set(null);
      this.profile.set(null);
      await this.router.navigate(['/login']);
    } finally {
      this.loading.set(false);
    }
  }

  private isMissingProfilesTableError(code?: string, message?: string): boolean {
    return (
      code === '42P01' ||
      code === 'PGRST205' ||
      Boolean(message && message.toLowerCase().includes('could not find the table'))
    );
  }
}
