import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { InputTextModule } from 'primeng/inputtext';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { AvatarModule } from 'primeng/avatar';
import { TooltipModule } from 'primeng/tooltip';
import { AuthService } from '../../core/services/auth.service';
import { LayoutService } from '../../core/services/layout.service';
import { NotificationService } from '../../core/services/notification.service';
import { TrialBannerComponent } from '../../shared/components/trial-banner/trial-banner.component';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  badge?: string;
}

@Component({
  selector: 'app-main-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    FormsModule,
    ButtonModule,
    DrawerModule,
    InputTextModule,
    IconFieldModule,
    InputIconModule,
    AvatarModule,
    TooltipModule,
    TrialBannerComponent,
  ],
  templateUrl: './main-shell.component.html',
  styleUrl: './main-shell.component.scss',
})
export class MainShellComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  readonly layout = inject(LayoutService);
  private readonly notify = inject(NotificationService);
  private readonly router = inject(Router);

  readonly trialRemainingSeconds = signal(24 * 60 + 18);
  private timerHandle?: ReturnType<typeof setInterval>;

  readonly primaryNav: NavItem[] = [
    { label: 'Dashboard', icon: 'pi pi-home', route: '/dashboard' },
    { label: 'Live Rooms', icon: 'pi pi-video', route: '/live-rooms', badge: 'LIVE' },
    { label: 'Realtime Chat', icon: 'pi pi-comments', route: '/chat' },
    { label: 'Subscriptions', icon: 'pi pi-crown', route: '/subscriptions' },
    { label: 'Profile', icon: 'pi pi-user', route: '/profile' },
  ];

  readonly adminNav: NavItem[] = [
    { label: 'Admin Console', icon: 'pi pi-shield', route: '/admin' },
  ];

  ngOnInit(): void {
    this.timerHandle = setInterval(() => {
      this.trialRemainingSeconds.update((sec) => (sec > 0 ? sec - 1 : 0));
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.timerHandle) {
      clearInterval(this.timerHandle);
    }
  }

  onSearchChange(value: string): void {
    this.layout.setSearchQuery(value);
  }

  onGoLive(): void {
    this.router.navigate(['/live-rooms'], { queryParams: { create: '1' } });
  }

  onShowNotificationPreview(): void {
    this.notify.info(
      'Authenticated Session',
      `Signed in as ${this.auth.displayName()}. Realtime room alerts connect in Phase 4.`,
    );
  }

  async onSignOut(): Promise<void> {
    this.layout.closeMobileSidebar();
    await this.auth.signOut();
  }
}
