import { Component, OnInit, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { AvatarModule } from 'primeng/avatar';
import { ProgressBarModule } from 'primeng/progressbar';
import { DashboardService } from '../../core/services/dashboard.service';
import { LayoutService } from '../../core/services/layout.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { LiveBadgeComponent } from '../../shared/components/live-badge/live-badge.component';
import { SkeletonCardComponent } from '../../shared/components/skeleton-card/skeleton-card.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    ButtonModule,
    TagModule,
    AvatarModule,
    ProgressBarModule,
    PageHeaderComponent,
    LiveBadgeComponent,
    SkeletonCardComponent,
    EmptyStateComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  readonly dashboard = inject(DashboardService);
  private readonly layout = inject(LayoutService);

  readonly filteredRooms = computed(() => {
    const q = this.layout.searchQuery().trim().toLowerCase();
    const list = this.dashboard.activeRooms();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q),
    );
  });

  ngOnInit(): void {
    void this.dashboard.loadDashboard();
  }

  refresh(): void {
    void this.dashboard.loadDashboard();
  }
}
